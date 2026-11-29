// Browser-only half of Biro Fight: Matter.js world, input, canvas drawing.
// Rules and tuning live in logic.ts. Loaded lazily so the page paints first.
import Matter from 'matter-js';
import { drawPen, rr } from './draw';
import { H, HOW_TO, MAX_PULL, T, TYPES, W, WIN, clamp, flick, offTable, roundWinner, spec } from './logic';
import type { Choice, Mode, Overlay, PenSpec, PenTypeId, Ui } from './logic';

const { Engine, Bodies, Body, Composite, Events } = Matter;

type Vec = { x: number; y: number };
type Pen = { i: number; body: Matter.Body; sp: PenSpec; cap: boolean; fallen: boolean; fall: number; fp: Vec; fa: number; fv: Vec; fav: number };
type Phase = 'intro' | 'pick' | 'aim' | 'ai' | 'moving' | 'roundover' | 'matchover';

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

  const grain = Array.from({ length: 34 }, () => ({ y: T.y + rnd(6, T.h - 6), amp: rnd(1, 5), f: rnd(0.008, 0.025), ph: rnd(0, 6), w: rnd(0.6, 1.6), a: rnd(0.08, 0.2) }));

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
  let status = '';
  let overlay: Overlay = { kind: 'card', title: 'Oya, biro fight!', text: HOW_TO, button: 'Start' };
  let cardAction: 'pick' | 'picked' | 'round' = 'pick';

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
    else if (phase === 'ai') status = 'Computer dey aim…';
    else status = '';
    emit();
  }

  function makePen(i: number, x: number, y: number, angle: number): Pen {
    const sp = spec(choices[i]);
    const body = Bodies.rectangle(x, y, sp.L, sp.w + 4, { angle, frictionAir: sp.grip, friction: 0.02, frictionStatic: 0, restitution: sp.rest, density: sp.density, chamfer: { radius: Math.min(6, (sp.w + 4) / 2 - 1) } });
    return { i, body, sp, cap: choices[i].cap, fallen: false, fall: 0, fp: { x: 0, y: 0 }, fa: 0, fv: { x: 0, y: 0 }, fav: 0 };
  }
  function newRound() {
    Composite.clear(engine.world, false);
    sparks = [];
    pens = [
      makePen(0, 200 + rnd(-50, 50), T.y + T.h * 0.78 + rnd(-15, 15), rnd(-0.5, 0.5)),
      makePen(1, 200 + rnd(-50, 50), T.y + T.h * 0.22 + rnd(-15, 15), Math.PI + rnd(-0.5, 0.5)),
    ];
    Composite.add(engine.world, pens.map((p) => p.body));
    turn = starter;
    phase = 'aim';
    drag = null;
    aiAim = null;
    ui();
    maybeAI();
  }

  const grabPoint = (b: Matter.Body, s: number) => ({ x: b.position.x + Math.cos(b.angle) * s, y: b.position.y + Math.sin(b.angle) * s });

  function shoot(i: number, s: number, dx: number, dy: number, power: number) {
    const p = pens[i];
    const f = flick(p.body.angle, s, dx, dy, power, p.sp);
    Body.setVelocity(p.body, { x: f.vx, y: f.vy });
    Body.setAngularVelocity(p.body, f.spin);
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
    const s = clamp((p.x - b.position.x) * Math.cos(b.angle) + (p.y - b.position.y) * Math.sin(b.angle), -L / 2, L / 2);
    const g = grabPoint(b, s);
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
    const g = grabPoint(pens[turn].body, drag.s);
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
    const want = ((0.5 + d / 750) / pens[1].sp.speedK) * 0.95;
    aiAim = { s: rnd(-0.25, 0.25) * pens[1].sp.L, dx, dy, power: clamp(want + rnd(-0.05, 0.12), 0.45, 1), t: 0 };
  }

  function checkFalls() {
    for (const p of pens) {
      if (p.fallen || !offTable(p.body.position)) continue;
      p.fallen = true;
      p.fp = { ...p.body.position };
      p.fa = p.body.angle;
      p.fv = { ...Body.getVelocity(p.body) };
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
      title = 'Two biros don fall!';
      text = `${name(shooter)} knocked both biros off, so the round goes to ${name(winner) === 'You' ? 'you' : name(winner)}.`;
    } else if (mode === 'cpu') {
      title = winner === 0 ? 'Gbam! E don fall.' : 'Ah! Your biro don fall.';
      text = winner === 0 ? 'The computer’s biro is on the floor. Round to you.' : 'The computer takes this round. Shake body.';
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
      title = mode === 'cpu' ? (winner === 0 ? 'Champion of the class!' : 'Computer don win.') : `${name(winner)} is the champion!`;
      text = `Final score ${scores[0]}–${scores[1]}.`;
    }
    ui();
    later(() => {
      overlay = { kind: 'card', title, text, button: over ? 'Play again' : 'Next round' };
      cardAction = over ? 'pick' : 'round';
      emit();
    }, 450);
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
    g.addColorStop(0, '#c58d55');
    g.addColorStop(1, '#a56e3c');
    ctx.fillStyle = g;
    rr(ctx, T.x, T.y, T.w, T.h, 10);
    ctx.fill();
    ctx.restore();
    ctx.save();
    rr(ctx, T.x, T.y, T.w, T.h, 10);
    ctx.clip();
    for (const l of grain) {
      ctx.strokeStyle = `rgba(80,42,14,${l.a})`;
      ctx.lineWidth = l.w;
      ctx.beginPath();
      for (let x = T.x; x <= T.x + T.w; x += 8) {
        const y = l.y + Math.sin(x * l.f + l.ph) * l.amp;
        if (x === T.x) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    // carved desk scribbles
    ctx.fillStyle = 'rgba(60,30,8,.22)';
    ctx.font = `22px ${css['font-chalk']}, cursive`;
    ctx.save(); ctx.translate(T.x + 40, T.y + T.h - 40); ctx.rotate(-0.08); ctx.fillText('JSS 2B', 0, 0); ctx.restore();
    ctx.save(); ctx.translate(T.x + T.w - 150, T.y + 48); ctx.rotate(0.06); ctx.fillText('Tunde was here', 0, 0); ctx.restore();
    ctx.restore();
    ctx.strokeStyle = 'rgba(60,30,8,.55)';
    ctx.lineWidth = 4;
    rr(ctx, T.x + 2, T.y + 2, T.w - 4, T.h - 4, 9);
    ctx.stroke();

    pulse += 0.06;
    for (const p of pens) {
      if (p.fallen) continue;
      const b = p.body;
      const glow = (phase === 'aim' || phase === 'ai') && turn === p.i ? (reduceMotion ? 0.5 : 0.35 + 0.25 * Math.sin(pulse)) : 0;
      drawPen(ctx, b.position.x, b.position.y, b.angle, ink(p.i), 1, 1, glow, p.sp, p.cap);
    }
    for (const p of pens) {
      if (!p.fallen || p.fall >= 1) continue;
      drawPen(ctx, p.fp.x, p.fp.y, p.fa, ink(p.i), 1 - p.fall, 1 - 0.4 * p.fall, 0, p.sp, p.cap);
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
      const g2 = grabPoint(pens[turn].body, drag.s);
      const vx = g2.x - drag.cur.x, vy = g2.y - drag.cur.y, len = Math.hypot(vx, vy);
      if (len > 4) aim = { g: g2, dx: vx / len, dy: vy / len, pull: Math.min(len, MAX_PULL), c: ink(turn) };
    } else if (aiAim && phase === 'ai') {
      const e = 1 - Math.pow(1 - Math.min(aiAim.t, 1), 3);
      aim = { g: grabPoint(pens[1].body, aiAim.s), dx: aiAim.dx, dy: aiAim.dy, pull: aiAim.power * MAX_PULL * e, c: ink(1) };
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
  const STEP = 1000 / 240; // 4 substeps per 60 Hz frame, so thin pens don't tunnel
  function frame(now: number) {
    const dt = Math.min(now - last, 50);
    last = now;
    acc += dt;
    while (acc >= STEP) {
      Engine.update(engine, STEP);
      checkFalls();
      acc -= STEP;
    }
    for (const p of pens) {
      if (p.fallen && p.fall < 1) {
        p.fall = Math.min(1, p.fall + dt / 550);
        const k = (dt / 16.67) * 0.6;
        p.fp.x += p.fv.x * k;
        p.fp.y += p.fv.y * k;
        p.fa += p.fav * k * 2;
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
  pens = [makePen(0, 200, T.y + T.h * 0.78, -0.2), makePen(1, 210, T.y + T.h * 0.22, Math.PI + 0.25)];
  Composite.add(engine.world, pens.map((p) => p.body));
  choices = [{ type: 'hexy', cap: true }, { type: 'hexy', cap: true }];
  ui();
  raf = requestAnimationFrame(frame);

  return {
    /** The big button on whatever card is showing. */
    press() {
      if (cardAction === 'pick') {
        scores = [0, 0];
        starter = 0;
        return startPick();
      }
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
      mode = m;
      scores = [0, 0];
      starter = 0;
      if (phase === 'intro') return ui();
      startPick();
    },
    setChoice(c: Partial<Choice>) {
      if (phase !== 'pick') return;
      Object.assign(choices[picking], c);
      showPick();
    },
    destroy() {
      dead = true;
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
