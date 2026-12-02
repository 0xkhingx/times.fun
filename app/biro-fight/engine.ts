// Browser-only half of Biro Fight: Matter.js world, input, canvas drawing.
// Rules and tuning live in logic.ts. Loaded lazily so the page paints first.
import Matter from 'matter-js';
import { drawPen, rr } from './draw';
import { H, HOW_TO, MAX_PULL, SURFACES, T, TYPES, W, STREAK_KEY, WIN, clamp, flick, friction, isNewBest, nextStreak, offTable, powerFor, parseStreak, roundWinner, settleStreak, slow, spec, streakLine } from './logic';
import type { Streak } from './logic';
import type { Choice, Mode, Overlay, PenSpec, PenTypeId, SurfaceId, Ui } from './logic';

const { Engine, Bodies, Body, Composite, Events } = Matter;

type Vec = { x: number; y: number };
type Pen = { i: number; body: Matter.Body; sp: PenSpec; fr: { decel: number; spinDecel: number }; cap: boolean; fallen: boolean; fall: number; from: Vec; fp: Vec; fa: number; fv: Vec; fav: number };
type Phase = 'intro' | 'desk' | 'pick' | 'aim' | 'ai' | 'moving' | 'roundover' | 'matchover';

export type Game = ReturnType<typeof createGame>;

export function createGame(canvas: HTMLCanvasElement, onUi: (u: Ui) => void) {
  const ctx = canvas.getContext('2d')!;
  const stage = canvas.parentElement!;
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const dark = matchMedia('(prefers-color-scheme: dark)');
  let dead = false;

  let scale = 1, offX = 0, offY = 0, dpr = 1, cssW = 0, cssH = 0;
  const css: Record<string, string> = {};
  function readColors() {
    const s = getComputedStyle(stage);
    for (const k of ['floor', 'floor-line', 'blue', 'red', 'font-chalk', 'font-body']) css[k] = s.getPropertyValue('--' + k).trim();
  }
  readColors();
  dark.addEventListener('change', readColors);

  function resize() {
    const r = stage.getBoundingClientRect();
    cssW = r.width;
    cssH = r.height;
    dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    scale = Math.min(cssW / W, cssH / H);
    offX = (cssW - W * scale) / 2;
    offY = (cssH - H * scale) / 2;
  }
  const ro = new ResizeObserver(resize);
  ro.observe(stage);

  const rnd = (a: number, b: number) => a + Math.random() * (b - a);
  const vib = (ms: number) => {
    try {
      navigator.vibrate?.(ms);
    } catch {}
  };
  const later = (fn: () => void, ms: number) => setTimeout(() => !dead && fn(), ms);

  const grain = Array.from({ length: 22 }, () => ({ y: T.y + rnd(6, T.h - 6), amp: rnd(1, 5), f: rnd(0.008, 0.025), ph: rnd(0, 6), w: rnd(0.6, 1.6), a: rnd(0.08, 0.2) }));

  // marks for the rough desk and the cement floor, placed once
  const scratches = Array.from({ length: 26 }, () => ({ x: T.x + rnd(10, T.w - 10), y: T.y + rnd(10, T.h - 10), a: rnd(0, 3.14), l: rnd(8, 34) }));
  const specks = Array.from({ length: 220 }, () => ({ x: T.x + rnd(3, T.w - 3), y: T.y + rnd(3, T.h - 3), r: rnd(0.5, 1.6), dark: Math.random() < 0.6 }));

  const engine = Engine.create();
  engine.gravity.x = 0;
  engine.gravity.y = 0;

  let pens: Pen[] = [];
  let mode: Mode = 'cpu';
  let scores: [number, number] = [0, 0];
  let turn = 0, starter = 0, phase: Phase = 'intro';
  let drag: { s: number; cur: Vec } | null = null;
  let aiAim: { s: number; dx: number; dy: number; power: number; t: number } | null = null;
  let settle = 0, moveTime = 0, shooter = 0, pulse = 0;
  let sparks: { x: number; y: number; vx: number; vy: number; life: number }[] = [];
  let choices: [Choice, Choice] = [{ type: 'hexy', cap: true }, { type: 'hexy', cap: true }];
  let picking = 0;
  let surface: SurfaceId = 'wood';
  let status = '';
  let overlay: Overlay = { kind: 'card', title: 'Ready to fight?', text: HOW_TO, button: 'Start' };
  let cardAction: 'pick' | 'desk' | 'picked' | 'round' = 'pick';

  const isCpu = (i: number) => mode === 'cpu' && i === 1;
  const name = (i: number) => (mode === 'cpu' ? (i === 0 ? 'You' : 'Computer') : i === 0 ? 'Blue' : 'Red');
  const ink = (i: number) => (i === 0 ? css.blue : css.red);

  function emit() {
    onUi({ mode, names: [name(0), name(1)], scores: [scores[0], scores[1]], active: phase === 'aim' || phase === 'ai' ? turn : null, status, overlay });
  }
  function setStatus(t: string) {
    status = t;
    emit();
  }
  function ui() {
    if (phase === 'aim') status = mode === 'cpu' ? 'Your turn. Drag back from your biro, then let go.' : `${name(turn)}’s turn. Drag back from your biro, then let go.`;
    else if (phase === 'ai') status = 'Computer is aiming…';
    else status = '';
    emit();
  }

  function makePen(i: number, x: number, y: number, angle: number): Pen {
    const sp = spec(choices[i]);
    const body = Bodies.rectangle(x, y, sp.L, sp.w + 4, { angle, frictionAir: 0, friction: 0.25, frictionStatic: 0, restitution: sp.rest, density: sp.density, chamfer: { radius: Math.min(6, (sp.w + 4) / 2 - 1) } });
    // body.position is now the balance point, not the middle of the pen
    Body.setCentre(body, { x: Math.cos(angle) * sp.com, y: Math.sin(angle) * sp.com }, true);
    return { i, body, sp, fr: friction(sp, SURFACES[surface].grip), cap: choices[i].cap, fallen: false, fall: 0, from: { x: 0, y: 0 }, fp: { x: 0, y: 0 }, fa: 0, fv: { x: 0, y: 0 }, fav: 0 };
  }
  function newRound() {
    Composite.clear(engine.world, false);
    sparks = [];
    pens = [
      // pens stand across the desk, side-on to each other: blue on the left, red on the right
      makePen(0, T.x + T.w * 0.22 + rnd(-15, 15), H / 2 + rnd(-50, 50), -Math.PI / 2 + rnd(-0.5, 0.5)),
      makePen(1, T.x + T.w * 0.78 + rnd(-15, 15), H / 2 + rnd(-50, 50), Math.PI / 2 + rnd(-0.5, 0.5)),
    ];
    Composite.add(engine.world, pens.map((p) => p.body));
    turn = starter;
    phase = 'aim';
    drag = null;
    aiAim = null;
    ui();
    maybeAI();
  }

  /** A point on the pen, `s` along it from its middle. The body's position is the balance point, `com` further toward the tip. */
  const along = (pos: Vec, angle: number, d: number) => ({ x: pos.x + Math.cos(angle) * d, y: pos.y + Math.sin(angle) * d });
  const grabPoint = (p: Pen, s: number) => along(p.body.position, p.body.angle, s - p.sp.com);

  /** Change the saved streak. Storage can be blocked (private mode) or full: play on without a streak. */
  function streak(update: (s: Streak) => Streak): Streak | null {
    try {
      const st = update(parseStreak(localStorage.getItem(STREAK_KEY)));
      localStorage.setItem(STREAK_KEY, JSON.stringify(st));
      return st;
    } catch (err) {
      console.warn('biro-fight: streak not saved', err);
      return null;
    }
  }

  // While a match is open this tab holds a lock, so another tab can tell a match in play from one that was left.
  const LOCK = 'biro-fight-match';
  let release: (() => void) | null = null;
  let mine = false; // this tab has a match against the computer in play
  let owner = false; // ...and holds the lock, so the open streak is this tab's to end
  let quit: (() => void) | null = null; // tells a match still waiting for the lock that it was left, not finished
  /** Start this tab's match: mark the saved streak open and hold the lock until the match ends or is left. */
  function hold() {
    if (mine) return;
    mine = true;
    let wasOpen = false;
    // Saved at once, so closing or reloading the tab straight after the first flick still counts as leaving.
    streak((st) => ((wasOpen = st.open === true), { ...st, open: true }));
    if (!navigator.locks) {
      owner = true;
      return;
    }
    let free!: () => void;
    const done = new Promise<void>((r) => (free = r));
    release = free;
    const current = () => release === free; // false once this match has ended or been left
    let left = false;
    quit = () => (left = true);
    const lose = () => streak((st) => ({ ...nextStreak(st, false), ...(mine && { open: true }) }));
    navigator.locks.request(LOCK, { ifAvailable: true }, (lock) => {
      // Another tab is mid-match: its streak is not ours to end. Queue behind it.
      if (!lock)
        return navigator.locks.request(LOCK, () => {
          // Left while waiting: that is a loss too, counted now that the other tab's match is out of the way.
          if (!current()) return void (left && lose());
          // That tab has let go. Still marked open: it walked away, a loss. Either way this match is the open one now.
          streak((st) => ({ ...(st.open ? nextStreak(st, false) : st), open: true }));
          owner = true;
          return done;
        });
      // Nobody holds the lock. Left before it answered: leaving is a loss. Otherwise a streak that was already
      // marked open is a match another tab walked away from after this page loaded: a loss before this one starts.
      if (!current()) return void (left && lose());
      if (wasOpen) lose();
      owner = true;
      return done;
    });
  }
  function letGo() {
    mine = owner = false;
    quit = null;
    release?.();
    release = null;
  }

  function shoot(i: number, s: number, dx: number, dy: number, power: number) {
    const p = pens[i];
    const f = flick(p.body.angle, s - p.sp.com, dx, dy, power, p.sp);
    Body.setVelocity(p.body, { x: f.vx, y: f.vy });
    Body.setAngularVelocity(p.body, f.spin);
    if (mode === 'cpu' && i === 0) {
      hold();
    }
    shooter = i;
    phase = 'moving';
    settle = 0;
    moveTime = 0;
    vib(12);
    ui();
  }

  function toWorld(e: PointerEvent): Vec {
    const r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left - offX) / scale, y: (e.clientY - r.top - offY) / scale };
  }
  function onDown(e: PointerEvent) {
    if (phase !== 'aim' || isCpu(turn)) return;
    const p = toWorld(e), pen = pens[turn], b = pen.body, L = pen.sp.L;
    const s = clamp((p.x - b.position.x) * Math.cos(b.angle) + (p.y - b.position.y) * Math.sin(b.angle) + pen.sp.com, -L / 2, L / 2);
    const g = grabPoint(pen, s);
    if (Math.hypot(p.x - g.x, p.y - g.y) > 36) {
      setStatus(mode === 'cpu' ? 'Touch your own biro first, the blue one.' : `Touch ${name(turn)}’s biro first.`);
      return;
    }
    drag = { s, cur: p };
    canvas.setPointerCapture(e.pointerId);
  }
  function onMove(e: PointerEvent) {
    if (drag) drag.cur = toWorld(e);
  }
  function onUp() {
    if (!drag) return;
    const g = grabPoint(pens[turn], drag.s);
    const vx = g.x - drag.cur.x, vy = g.y - drag.cur.y, len = Math.hypot(vx, vy), s = drag.s;
    drag = null;
    if (len < 14) return ui();
    shoot(turn, s, vx / len, vy / len, Math.min(len, MAX_PULL) / MAX_PULL);
  }
  function onCancel() {
    drag = null;
  }
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onCancel);

  function maybeAI() {
    if (phase === 'aim' && isCpu(turn)) {
      phase = 'ai';
      ui();
      later(planAI, 600);
    }
  }
  function planAI() {
    if (phase !== 'ai') return;
    const me = pens[1].body, op = pens[0].body, oL = pens[0].sp.L;
    const off = rnd(-0.3, 0.3) * oL;
    const tx = op.position.x + Math.cos(op.angle) * off + rnd(-14, 14);
    const ty = op.position.y + Math.sin(op.angle) * off + rnd(-14, 14);
    let dx = tx - me.position.x, dy = ty - me.position.y;
    const d = Math.hypot(dx, dy) || 1;
    dx /= d;
    dy /= d;
    const want = powerFor(d + 120, pens[1].fr.decel, pens[1].sp.speedK);
    aiAim = { s: rnd(-0.25, 0.25) * pens[1].sp.L, dx, dy, power: clamp(want + rnd(-0.08, 0.12), 0.3, 1), t: 0 };
  }

  function checkFalls() {
    for (const p of pens) {
      if (p.fallen || !offTable(p.body.position)) continue;
      p.fallen = true;
      p.from = { ...p.body.position };
      p.fp = { ...p.from };
      p.fa = p.body.angle;
      // it keeps going the way it was moving (or straight out, if it only just tipped over) and lands clear of the desk
      let { x: vx, y: vy } = Body.getVelocity(p.body);
      if (Math.hypot(vx, vy) < 0.5) { vx = p.from.x - (T.x + T.w / 2); vy = p.from.y - (T.y + T.h / 2); }
      const reach = (p.sp.L * 0.5 + 24) / (Math.hypot(vx, vy) || 1);
      p.fv = { x: vx * reach, y: vy * reach }; // from the desk edge to where it lands
      p.fav = p.body.angularVelocity;
      Composite.remove(engine.world, p.body);
      vib(40);
    }
  }
  Events.on(engine, 'collisionStart', (ev) => {
    for (const pr of ev.pairs) {
      const sp = pr.collision?.supports?.[0];
      if (!sp) continue;
      if (!reduceMotion)
        for (let k = 0; k < 9; k++) {
          const a = rnd(0, 6.28), v = rnd(1, 3.5);
          sparks.push({ x: sp.x, y: sp.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1 });
        }
      vib(10);
    }
  });

  function resolve() {
    const fell = pens.filter((p) => p.fallen).map((p) => p.i);
    const winner = roundWinner(fell, shooter);
    if (winner === null) {
      turn = 1 - turn;
      phase = 'aim';
      ui();
      maybeAI();
      return;
    }
    let title: string, text: string;
    if (fell.length === 2) {
      title = 'Both biros fell!';
      text = `${name(shooter)} knocked both biros off, so the round goes to ${name(winner) === 'You' ? 'you' : name(winner)}.`;
    } else if (mode === 'cpu') {
      title = winner === 0 ? 'Knocked off!' : 'Your biro fell.';
      text = winner === 0 ? 'The computer’s biro is on the floor. Round to you.' : 'The computer takes this round.';
    } else {
      title = `${name(winner)} wins the round!`;
      text = `${name(fell[0])}’s biro is on the floor.`;
    }
    scores[winner]++;
    starter = 1 - winner;
    phase = 'roundover';
    const over = scores[winner] >= WIN;
    if (over) {
      phase = 'matchover';
      title = mode === 'cpu' ? (winner === 0 ? 'Champion of the class!' : 'The computer wins.') : `${name(winner)} is the champion!`;
      text = `Final score ${scores[0]}–${scores[1]}.`;
      if (mode === 'cpu') {
        let before: Streak = { now: 0, best: 0 };
        const st = streak((was) => nextStreak((before = was), winner === 0));
        letGo();
        const line = st ? streakLine(st) : '';
        if (st && line) text += ` ${line}${isNewBest(before, st) ? ' New best!' : ''}`;
      }
    }
    ui();
    later(() => {
      overlay = { kind: 'card', title, text, button: over ? 'Play again' : 'Next round' };
      cardAction = over ? 'pick' : 'round';
      emit();
    }, 450);
  }

  function showDesk() {
    phase = 'desk';
    overlay = { kind: 'desk', title: 'Pick the desk', button: 'Next', surface };
    cardAction = 'desk';
    ui();
  }

  function startPick() {
    phase = 'pick';
    picking = 0;
    if (mode === 'cpu') {
      const k = Object.keys(TYPES) as PenTypeId[];
      choices[1] = { type: k[Math.floor(Math.random() * k.length)], cap: Math.random() < 0.6 };
    }
    showPick();
  }
  function showPick() {
    overlay = {
      kind: 'pick',
      title: mode === 'cpu' ? 'Pick your biro' : `${name(picking)}, pick your biro`,
      button: mode === '2p' && picking === 0 ? 'Next player' : 'Start',
      picking,
      choice: { ...choices[picking] },
    };
    cardAction = 'picked';
    ui();
  }

  function draw() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = css.floor;
    ctx.fillRect(0, 0, cssW, cssH);
    ctx.strokeStyle = css['floor-line'];
    ctx.lineWidth = 1;
    const tile = 46 * Math.max(scale, 0.6);
    ctx.beginPath();
    for (let x = offX % tile; x < cssW; x += tile) { ctx.moveTo(x, 0); ctx.lineTo(x, cssH); }
    for (let y = offY % tile; y < cssH; y += tile) { ctx.moveTo(0, y); ctx.lineTo(cssW, y); }
    ctx.stroke();

    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * offX, dpr * offY);
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,.35)';
    ctx.shadowBlur = 26 * scale;
    ctx.shadowOffsetY = 12 * scale;
    const g = ctx.createLinearGradient(T.x, T.y, T.x + T.w, T.y + T.h);
    const sf = SURFACES[surface];
    g.addColorStop(0, sf.from);
    g.addColorStop(1, sf.to);
    ctx.fillStyle = g;
    rr(ctx, T.x, T.y, T.w, T.h, 10);
    ctx.fill();
    ctx.restore();
    ctx.save();
    rr(ctx, T.x, T.y, T.w, T.h, 10);
    ctx.clip();
    for (const l of sf.grain ? grain : []) {
      ctx.strokeStyle = `rgba(80,42,14,${Math.min(0.5, l.a * sf.grain)})`;
      ctx.lineWidth = l.w;
      ctx.beginPath();
      for (let x = T.x; x <= T.x + T.w; x += 8) {
        const y = l.y + Math.sin(x * l.f + l.ph) * l.amp;
        if (x === T.x) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    if (surface === 'rough') {
      ctx.strokeStyle = 'rgba(40,18,4,.4)';
      ctx.lineWidth = 1.2;
      for (const k of scratches) { ctx.beginPath(); ctx.moveTo(k.x, k.y); ctx.lineTo(k.x + Math.cos(k.a) * k.l, k.y + Math.sin(k.a) * k.l); ctx.stroke(); }
    } else if (surface === 'cement') {
      for (const k of specks) { ctx.fillStyle = k.dark ? 'rgba(40,40,40,.28)' : 'rgba(255,255,255,.35)'; ctx.beginPath(); ctx.arc(k.x, k.y, k.r, 0, 6.28); ctx.fill(); }
    } else if (surface === 'smooth') {
      ctx.fillStyle = 'rgba(255,255,255,.28)'; // a strip of shine
      ctx.beginPath(); ctx.moveTo(T.x + 40, T.y); ctx.lineTo(T.x + 110, T.y); ctx.lineTo(T.x + 20, T.y + T.h); ctx.lineTo(T.x - 50, T.y + T.h); ctx.fill();
    }
    // carved desk scribbles
    ctx.fillStyle = 'rgba(60,30,8,.22)';
    ctx.font = `22px ${css['font-chalk']}, cursive`;
    ctx.save(); ctx.translate(T.x + 40, T.y + T.h - 40); ctx.rotate(-0.08); ctx.fillText('JSS 2B', 0, 0); ctx.restore();
    ctx.save(); ctx.translate(T.x + T.w - 150, T.y + 48); ctx.rotate(0.06); ctx.fillText('Tunde was here', 0, 0); ctx.restore();
    ctx.restore();
    ctx.strokeStyle = sf.edge;
    ctx.lineWidth = 4;
    rr(ctx, T.x + 2, T.y + 2, T.w - 4, T.h - 4, 9);
    ctx.stroke();

    pulse += 0.06;
    for (const p of pens) {
      if (p.fallen) continue;
      const b = p.body;
      const glow = (phase === 'aim' || phase === 'ai') && turn === p.i ? (reduceMotion ? 0.5 : 0.35 + 0.25 * Math.sin(pulse)) : 0;
      const m = along(b.position, b.angle, -p.sp.com);
      drawPen(ctx, m.x, m.y, b.angle, ink(p.i), 1, 1, glow, p.sp, p.cap);
    }
    for (const p of pens) {
      if (!p.fallen) continue;
      // seen from above, dropping means getting smaller: it falls, bounces once, then lies on the floor
      const t = p.fall;
      const sc = t < 0.8 ? 1 - 0.3 * (t / 0.8) ** 2 : 0.7 + 0.04 * Math.sin(((t - 0.8) / 0.2) * Math.PI);
      const m = along(p.fp, p.fa, -p.sp.com * sc);
      drawPen(ctx, m.x, m.y, p.fa, ink(p.i), 1, sc, 0, p.sp, p.cap);
    }
    ctx.fillStyle = '#ffd34d';
    for (const s of sparks) {
      ctx.globalAlpha = s.life;
      ctx.beginPath();
      ctx.arc(s.x, s.y, 2.2, 0, 6.28);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    let aim: { g: Vec; dx: number; dy: number; pull: number; c: string } | null = null;
    if (drag && phase === 'aim') {
      const g2 = grabPoint(pens[turn], drag.s);
      const vx = g2.x - drag.cur.x, vy = g2.y - drag.cur.y, len = Math.hypot(vx, vy);
      if (len > 4) aim = { g: g2, dx: vx / len, dy: vy / len, pull: Math.min(len, MAX_PULL), c: ink(turn) };
    } else if (aiAim && phase === 'ai') {
      const e = 1 - Math.pow(1 - Math.min(aiAim.t, 1), 3);
      aim = { g: grabPoint(pens[1], aiAim.s), dx: aiAim.dx, dy: aiAim.dy, pull: aiAim.power * MAX_PULL * e, c: ink(1) };
    }
    if (aim) {
      const { g: gp, dx, dy, pull, c } = aim;
      ctx.setLineDash([5, 6]);
      ctx.strokeStyle = 'rgba(30,20,10,.5)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(gp.x, gp.y); ctx.lineTo(gp.x - dx * pull, gp.y - dy * pull); ctx.stroke();
      ctx.setLineDash([]);
      const fl = 20 + pull * 0.9, ex = gp.x + dx * fl, ey = gp.y + dy * fl;
      ctx.strokeStyle = c;
      ctx.fillStyle = c;
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(gp.x, gp.y); ctx.lineTo(ex, ey); ctx.stroke();
      const a = Math.atan2(dy, dx);
      ctx.beginPath();
      ctx.moveTo(ex + Math.cos(a) * 10, ey + Math.sin(a) * 10);
      ctx.lineTo(ex + Math.cos(a + 2.5) * 10, ey + Math.sin(a + 2.5) * 10);
      ctx.lineTo(ex + Math.cos(a - 2.5) * 10, ey + Math.sin(a - 2.5) * 10);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.strokeStyle = 'rgba(0,0,0,.4)';
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(gp.x, gp.y, 5, 0, 6.28); ctx.fill(); ctx.stroke();
      ctx.font = `700 13px ${css['font-body']}, system-ui, sans-serif`;
      ctx.fillStyle = 'rgba(40,20,5,.85)';
      ctx.fillText(Math.round((pull / MAX_PULL) * 100) + '%', ex + 12, ey - 8);
    }
  }

  let last = performance.now(), acc = 0, raf = 0;
  const FRAMES = 0.25; // one step is a quarter of a 60 Hz frame; pen speeds are in px per frame
  const STEP = 1000 / 240; // 4 substeps per 60 Hz frame, so thin pens don't tunnel
  function frame(now: number) {
    const dt = Math.min(now - last, 50);
    last = now;
    acc += dt;
    while (acc >= STEP) {
      Engine.update(engine, STEP);
      // sliding friction: every pen loses a fixed amount of speed and spin per step, then stops dead
      for (const p of pens) {
        if (p.fallen) continue;
        const v = Body.getVelocity(p.body), sp0 = Math.hypot(v.x, v.y), w = Body.getAngularVelocity(p.body);
        if (sp0 > 0) {
          const k = slow(sp0, p.fr.decel * FRAMES) / sp0;
          Body.setVelocity(p.body, { x: v.x * k, y: v.y * k });
        }
        if (w !== 0) Body.setAngularVelocity(p.body, slow(w, p.fr.spinDecel * FRAMES));
      }
      checkFalls();
      acc -= STEP;
    }
    for (const p of pens) {
      if (p.fallen && p.fall < 1) {
        p.fall = Math.min(1, p.fall + dt / 650);
        const e = 1 - (1 - p.fall) ** 2; // shoots off the edge, then slows as it lands
        p.fp.x = p.from.x + p.fv.x * e;
        p.fp.y = p.from.y + p.fv.y * e;
        p.fa += p.fav * (dt / 16.67) * 1.2 * (1 - p.fall);
      }
    }
    for (const s of sparks) { s.x += s.vx; s.y += s.vy; s.vx *= 0.9; s.vy *= 0.9; s.life -= dt / 380; }
    sparks = sparks.filter((s) => s.life > 0);
    if (phase === 'ai' && aiAim) {
      aiAim.t += dt / 750;
      if (aiAim.t >= 1.25) {
        const a = aiAim;
        aiAim = null;
        shoot(1, a.s, a.dx, a.dy, a.power);
      }
    }
    if (phase === 'moving') {
      moveTime += dt;
      const still = pens.every((p) => (p.fallen ? p.fall >= 1 : p.body.speed < 0.06 && Math.abs(p.body.angularVelocity) < 0.003));
      settle = still ? settle + dt : 0;
      if (settle > 250 || moveTime > 9000) resolve();
    }
    draw();
    raf = requestAnimationFrame(frame);
  }

  // two pens on the desk behind the intro card
  resize();
  choices = [{ type: 'hexy', cap: true }, { type: 'tank', cap: false }];
  pens = [makePen(0, T.x + T.w * 0.22, H / 2, -Math.PI / 2 - 0.2), makePen(1, T.x + T.w * 0.78, H / 2 + 10, Math.PI / 2 + 0.25)];
  Composite.add(engine.world, pens.map((p) => p.body));
  choices = [{ type: 'hexy', cap: true }, { type: 'hexy', cap: true }];
  // A match left open by a reload or a closed tab counts as a loss. Waiting for the lock means a match
  // still being played in another tab is left alone until it ends.
  // Once that is settled, the start card shows the streak, if the card is still up.
  // The streak is earned against the computer, so the card only shows it in that mode.
  let introLine = '';
  const introCard = (): Overlay => ({ kind: 'card', title: 'Ready to fight?', text: mode === 'cpu' && introLine ? `${HOW_TO} ${introLine}` : HOW_TO, button: 'Start' });
  function greet() {
    if (dead) return;
    const st = streak(settleStreak);
    introLine = st ? streakLine(st) : '';
    if (phase !== 'intro') return;
    overlay = introCard();
    emit();
  }
  if (navigator.locks) navigator.locks.request(LOCK, greet);
  else greet();
  ui();
  raf = requestAnimationFrame(frame);

  return {
    /** The big button on whatever card is showing. */
    press() {
      if (cardAction === 'pick') {
        scores = [0, 0];
        starter = 0;
        return showDesk();
      }
      if (cardAction === 'desk') return startPick();
      if (cardAction === 'picked' && mode === '2p' && picking === 0) {
        picking = 1;
        return showPick();
      }
      overlay = null;
      newRound();
      if (cardAction === 'picked' && mode === 'cpu') {
        const c = choices[1];
        setStatus(`Computer picked ${TYPES[c.type].label}, cover ${c.cap ? 'on' : 'off'}. Your turn.`);
      }
    },
    setMode(m: Mode) {
      // Switching away mid-match is leaving it. Without the lock, another tab's match is still open: ours is counted when the lock comes.
      if (owner) streak(settleStreak);
      else quit?.();
      letGo();
      mode = m;
      scores = [0, 0];
      starter = 0;
      if (phase === 'intro') {
        overlay = introCard();
        return ui();
      }
      showDesk();
    },
    /** The desk shows through behind the card, so the choice previews live. */
    setSurface(id: SurfaceId) {
      if (phase !== 'desk') return;
      surface = id;
      showDesk();
    },
    setChoice(c: Partial<Choice>) {
      if (phase !== 'pick') return;
      Object.assign(choices[picking], c);
      showPick();
    },
    destroy() {
      dead = true;
      quit?.(); // leaving the page while waiting for the lock is leaving the match
      letGo();
      cancelAnimationFrame(raf);
      ro.disconnect();
      dark.removeEventListener('change', readColors);
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onCancel);
      Engine.clear(engine);
    },
  };
}
