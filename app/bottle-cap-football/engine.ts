// Browser-only half of Bottle Cap Football: Matter.js world, input, canvas drawing.
// Rules and tuning live in logic.ts. Loaded lazily so the page paints first.
import Matter from 'matter-js';
import { rr } from '../biro-fight/draw';
import { DECEL, FLICKS, GOAL, H, HOW_TO, LEVELS, LEVEL_CARD, MAX_PULL, R, T, W, afterFlick, aiFlick, goalCard, keeper, kickoff, launch, left, names, passedBetween, preview, reason, restack, stuck } from './logic';
import type { Flick, Level, Mode, Overlay, Ui, Vec } from './logic';

const { Engine, Bodies, Body, Composite, Events } = Matter;

type Cap = { body: Matter.Body; off: boolean };
type Phase = 'intro' | 'aim' | 'ai' | 'moving' | 'wait' | 'card';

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
    for (const k of ['floor', 'floor-line', 'blue', 'red', 'font-body']) css[k] = s.getPropertyValue('--' + k).trim();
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
    } catch {
      // no vibration on this device: nothing to do
    }
  };
  // A timer set in one match must not fire into the next: starting a match bumps `match`, and stale timers see that.
  let match = 0;
  const later = (fn: () => void, ms: number) => {
    const mine = match;
    setTimeout(() => !dead && mine === match && fn(), ms);
  };

  const engine = Engine.create();
  engine.gravity.x = 0;
  engine.gravity.y = 0;

  let caps: Cap[] = [];
  // the two goalkeepers: keeper k guards the goal player k attacks. They are felt, not solid: touching one loses
  // possession, but they never push a cap that is lying in their way.
  let keepers: Matter.Body[] = [];
  let clock = 0; // ms of game time, which is what moves the goalkeepers
  let level: Level = 'normal';
  let flicks = 0; // flicks used in this possession
  let mode: Mode = 'cpu';
  let scores: [number, number] = [0, 0];
  let turn = 0; // who has possession
  let phase: Phase = 'intro';
  let drag: { cap: number; cur: Vec } | null = null;
  let aiPlan: { cap: number; v: Vec; t: number } | null = null;
  // the flick in flight: what the rules need to know about it once everything has stopped
  let shot: (Flick & { cap: number; last: Vec }) | null = null;
  let settle = 0, moveTime = 0;
  let sparks: { x: number; y: number; vx: number; vy: number; life: number }[] = [];
  let flash: { player: number; t: number } | null = null; // the goal just scored in, lit up for a moment
  let status = '';
  let overlay: Overlay = { title: 'Kick off?', text: HOW_TO, button: 'Start' };
  let cardAction: 'start' | 'level' | 'next' | 'again' = 'start';

  const isCpu = (i: number) => mode === 'cpu' && i === 1;
  const name = (i: number) => names(mode)[i];
  const turnLine = () => (mode === 'cpu' ? (turn === 0 ? 'Your turn. Flick a cap between the other two.' : 'Computer is aiming…') : `${name(turn)}’s turn. Flick a cap between the other two.`);
  const pos = (i: number): Vec => ({ x: caps[i].body.position.x, y: caps[i].body.position.y });
  const period = () => LEVELS[mode === 'cpu' ? level : 'normal'].keeper;
  const keeperNow = (k: number) => keeper(k, clock, period());

  function emit() {
    // For the browser check (checks/bottle-cap-football.mjs): where the caps are and what the goalkeepers' clock
    // reads, written only when the status changes, never per frame. Nothing in the game reads it back.
    canvas.dataset.state = JSON.stringify({ caps: caps.map((c, i) => (c.off ? null : pos(i))), clock, at: performance.now(), period: period(), flicks });
    onUi({ mode, names: [name(0), name(1)], scores: [scores[0], scores[1]], active: phase === 'aim' || phase === 'ai' ? turn : null, status, overlay });
  }
  /** Show whose turn it is, after an optional note about what just happened. */
  function say(note = '') {
    status = phase === 'aim' || phase === 'ai' ? `${note} ${turnLine()}`.trim() : note;
    emit();
  }

  function place(at: Vec[]) {
    Composite.clear(engine.world, false);
    caps = at.map((p) => ({ body: Bodies.circle(p.x, p.y, R, { restitution: 0.6, friction: 0, frictionStatic: 0, frictionAir: 0 }), off: false }));
    Composite.add(engine.world, caps.map((c) => c.body));
    keepers = [0, 1].map((k) => Bodies.circle(keeperNow(k).x, keeperNow(k).y, R, { isStatic: true, isSensor: true }));
    Composite.add(engine.world, keepers);
    drag = null;
    aiPlan = null;
    shot = null;
  }

  function aim(note = '') {
    phase = 'aim';
    if (isCpu(turn)) {
      phase = 'ai';
      later(() => {
        if (phase !== 'ai') return;
        // the flick leaves 840 ms after it is planned, so the goalkeeper is judged from then
        const seen = { now: [keeperNow(0), keeperNow(1)], at: (ms: number) => keeper(turn, clock + 840 + ms, period()) };
        aiPlan = { ...aiFlick(caps.map((_, i) => pos(i)), turn, rnd(-1, 1), LEVELS[level].aim, seen), t: 0 };
      }, 500);
    }
    say(note);
  }

  function shoot(player: number, cap: number, v: Vec) {
    Body.setVelocity(caps[cap].body, v);
    flicks++;
    shot = { shooter: player, cap, last: pos(cap), passed: false, touched: false, exit: null, othersOff: false };
    phase = 'moving';
    settle = 0;
    moveTime = 0;
    vib(12);
    say();
  }

  function toWorld(e: PointerEvent): Vec {
    const r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left - offX) / scale, y: (e.clientY - r.top - offY) / scale };
  }
  function onDown(e: PointerEvent) {
    if (phase !== 'aim' || isCpu(turn)) return;
    const p = toWorld(e);
    // the nearest cap, with room for a thumb
    let best = -1, bestD = R + 24;
    caps.forEach((_, i) => {
      const c = pos(i), d = Math.hypot(p.x - c.x, p.y - c.y);
      if (d < bestD) { best = i; bestD = d; }
    });
    if (best < 0) return say('Touch a cap first.');
    drag = { cap: best, cur: p };
    canvas.setPointerCapture(e.pointerId);
  }
  function onMove(e: PointerEvent) {
    if (drag) drag.cur = toWorld(e);
  }
  function onUp() {
    if (!drag) return;
    const c = pos(drag.cap), pull = { x: drag.cur.x - c.x, y: drag.cur.y - c.y }, cap = drag.cap;
    drag = null;
    if (Math.hypot(pull.x, pull.y) < 14) return say(); // a tap, not a flick
    shoot(turn, cap, launch(pull));
  }
  function onCancel() {
    drag = null;
  }
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onCancel);

  Events.on(engine, 'collisionStart', (ev) => {
    for (const pr of ev.pairs) {
      // only the flicked cap can break the rule, by touching another cap or a goalkeeper. A goalkeeper sliding
      // over a cap that is lying still is not anybody's fault.
      if (shot && phase === 'moving' && (pr.bodyA === caps[shot.cap].body || pr.bodyB === caps[shot.cap].body)) shot.touched = true;
      const at = pr.collision?.supports?.[0];
      if (!at || reduceMotion) continue;
      for (let k = 0; k < 8; k++) {
        const a = rnd(0, 6.28), v = rnd(1, 3);
        sparks.push({ x: at.x, y: at.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1 });
      }
    }
    vib(10);
  });

  /** Everything has stopped: ask the rules what the flick meant. */
  function resolve() {
    const f = shot!;
    const now = afterFlick(scores, f, flicks);
    scores = now.scores;
    turn = now.next;
    if (now.result === 'keep') {
      const n = FLICKS - flicks;
      return aim(`Through the gap. ${n} flick${n === 1 ? '' : 's'} left.`);
    }
    if (now.result === 'lose') {
      const why = reason(f, now.spent);
      const where = caps.map((c, i) => (c.off ? null : pos(i)));
      phase = 'wait';
      say(why);
      // a moment to see what went wrong, then the other player carries on from where the caps stopped
      return later(() => {
        let next = restack(where), note = why;
        if (stuck(next, turn)) {
          next = kickoff(turn);
          note = `${why} No way through from there, so it is a kick-off.`;
        }
        place(next);
        flicks = 0;
        aim(note);
      }, 900);
    }
    phase = 'card';
    flash = { player: f.shooter, t: 1 };
    overlay = goalCard(mode, f.shooter, scores, now.over);
    cardAction = now.over ? 'again' : 'next';
    vib(40);
    say();
  }

  const capColors = ['#c9a227', '#b9bdc4', '#a8552f']; // gold, silver and copper crown corks
  function drawDisc(c: Vec, color: string) {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.fillStyle = 'rgba(40,22,5,.3)';
    ctx.beginPath(); ctx.arc(2, 4, R, 0, 6.28); ctx.fill();
    // the crimped edge of a crown cork
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let k = 0; k < 42; k++) {
      const a = (k / 42) * 6.283, rr = k % 2 ? R : R - 2.4;
      ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,.35)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.28)';
    ctx.beginPath(); ctx.arc(0, 0, R - 5.5, 0, 6.28); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,.2)';
    ctx.stroke();
    ctx.restore();
  }

  function drawGoal(player: number) {
    // the goal `player` attacks belongs to the other side, so it wears their colour
    const x = player === 0 ? T.x + T.w : T.x, dir = player === 0 ? 1 : -1;
    ctx.strokeStyle = player === 0 ? css.red : css.blue;
    const lit = flash && flash.player === player ? flash.t : 0;
    if (lit > 0) {
      ctx.fillStyle = 'rgba(255,255,255,' + 0.55 * lit + ')';
      ctx.fillRect(Math.min(x, x + dir * 16), H / 2 - GOAL / 2, 16, GOAL);
    }
    ctx.lineWidth = 5 + 4 * lit;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, H / 2 - GOAL / 2);
    ctx.lineTo(x + dir * 16, H / 2 - GOAL / 2);
    ctx.lineTo(x + dir * 16, H / 2 + GOAL / 2);
    ctx.lineTo(x, H / 2 + GOAL / 2);
    ctx.stroke();
  }

  /** The aiming guide: the gap to go through, the flick's direction, and where the cap would stop. */
  function drawAim(cap: number, v: Vec, ink: string) {
    const all = caps.map((_, i) => pos(i));
    const from = all[cap], [a, b] = all.filter((_, i) => i !== cap);
    const p = preview(all, cap, v, turn);
    // the gap: a firm line once the flick would count, a faint dashed one until then
    ctx.strokeStyle = p.clean ? 'rgba(255,255,255,.95)' : 'rgba(255,255,255,.5)';
    ctx.lineWidth = p.clean ? 3 : 2;
    if (!p.clean) ctx.setLineDash([6, 6]);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    ctx.setLineDash([]);
    const sp = Math.hypot(v.x, v.y);
    if (sp === 0) return;
    // the direction and strength of the flick. Where the cap will stop is for the player to judge.
    const len = 26 + sp * 4;
    const ex = from.x + (v.x / sp) * len, ey = from.y + (v.y / sp) * len;
    ctx.strokeStyle = ink;
    ctx.fillStyle = ink;
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(from.x, from.y); ctx.lineTo(ex, ey); ctx.stroke();
    ctx.beginPath(); ctx.arc(ex, ey, 5, 0, 6.28); ctx.fill();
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
    // the desk
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,.35)';
    ctx.shadowBlur = 26 * scale;
    ctx.shadowOffsetY = 12 * scale;
    const g = ctx.createLinearGradient(T.x, T.y, T.x + T.w, T.y + T.h);
    g.addColorStop(0, '#c58d55');
    g.addColorStop(1, '#a56e3c');
    ctx.fillStyle = g;
    rr(ctx, T.x, T.y, T.w, T.h, 10); // not ctx.roundRect: older Android browsers do not have it
    ctx.fill();
    ctx.restore();
    // chalk markings: halfway line and centre circle
    ctx.strokeStyle = 'rgba(255,255,255,.4)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(W / 2, T.y + 8); ctx.lineTo(W / 2, T.y + T.h - 8); ctx.stroke();
    ctx.beginPath(); ctx.arc(W / 2, H / 2, 44, 0, 6.28); ctx.stroke();
    drawGoal(0);
    drawGoal(1);

    const ink = turn === 0 ? css.blue : css.red;
    const allOn = caps.every((c) => !c.off);
    if (drag && allOn) {
      const c = pos(drag.cap);
      drawAim(drag.cap, launch({ x: drag.cur.x - c.x, y: drag.cur.y - c.y }), ink);
    } else if (phase === 'ai' && aiPlan && allOn) {
      const k = Math.min(1, aiPlan.t);
      drawAim(aiPlan.cap, { x: aiPlan.v.x * k, y: aiPlan.v.y * k }, ink);
    }
    // each goalkeeper wears the colour of the side whose goal it guards
    drawDisc(keeperNow(0), css.red);
    drawDisc(keeperNow(1), css.blue);
    caps.forEach((c, i) => !c.off && drawDisc(pos(i), capColors[i]));
    for (const sk of sparks) {
      ctx.fillStyle = 'rgba(255,240,200,' + Math.max(0, sk.life) + ')';
      ctx.beginPath(); ctx.arc(sk.x, sk.y, 2, 0, 6.28); ctx.fill();
    }
    if (drag) {
      // the thumb's pull, so the flick direction is easy to read
      const c = pos(drag.cap);
      const d = Math.min(Math.hypot(drag.cur.x - c.x, drag.cur.y - c.y), MAX_PULL), a = Math.atan2(drag.cur.y - c.y, drag.cur.x - c.x);
      ctx.strokeStyle = 'rgba(0,0,0,.35)';
      ctx.lineWidth = 2;
      ctx.setLineDash([3, 5]);
      ctx.beginPath(); ctx.moveTo(c.x, c.y); ctx.lineTo(c.x + Math.cos(a) * d, c.y + Math.sin(a) * d); ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  const slow = (v: number, by: number) => (v <= by ? 0 : v - by);
  let last = performance.now(), acc = 0, raf = 0;
  const FRAMES = 0.25; // one step is a quarter of a 60 Hz frame; speeds are in px per frame
  const STEP = 1000 / 240;
  function frame(now: number) {
    const dt = Math.min(now - last, 50);
    last = now;
    acc += dt;
    while (acc >= STEP) {
      clock += STEP;
      keepers.forEach((k, i) => Body.setPosition(k, keeperNow(i)));
      Engine.update(engine, STEP);
      caps.forEach((c, i) => {
        if (c.off) return;
        // sliding friction: a fixed loss of speed every step, then a dead stop
        const v = Body.getVelocity(c.body), sp = Math.hypot(v.x, v.y);
        if (sp > 0) {
          const k = slow(sp, DECEL * FRAMES) / sp;
          Body.setVelocity(c.body, { x: v.x * k, y: v.y * k });
        }
        const where = left(c.body.position);
        if (where === null) return;
        c.off = true;
        Composite.remove(engine.world, c.body);
        if (!shot) return;
        if (i === shot.cap) shot.exit = where;
        else shot.othersOff = true;
      });
      if (shot) {
        const now_ = pos(shot.cap);
        const o = caps.map((c, k) => (k !== shot!.cap && !c.off ? pos(k) : null)).filter((p): p is Vec => p !== null);
        if (o.length === 2 && passedBetween([shot.last, now_], o[0], o[1])) shot.passed = true;
        shot.last = now_;
      }
      acc -= STEP;
    }
    for (const sk of sparks) { sk.x += sk.vx; sk.y += sk.vy; sk.vx *= 0.9; sk.vy *= 0.9; sk.life -= dt / 380; }
    sparks = sparks.filter((sk) => sk.life > 0);
    if (flash && (flash.t -= dt / 900) <= 0) flash = null;
    if (phase === 'ai' && aiPlan) {
      aiPlan.t += dt / 700;
      if (aiPlan.t >= 1.2) {
        const a = aiPlan;
        aiPlan = null;
        shoot(turn, a.cap, a.v);
      }
    }
    if (phase === 'moving') {
      moveTime += dt;
      const still = caps.every((c) => c.off || c.body.speed < 0.05);
      settle = still ? settle + dt : 0;
      // the time limit is a backstop so a flick can never leave the game stuck
      if (settle > 220 || moveTime > 8000) resolve();
    }
    draw();
    raf = requestAnimationFrame(frame);
  }

  resize();
  place(kickoff(0));
  emit();
  raf = requestAnimationFrame(frame);

  function start() {
    match++;
    scores = [0, 0];
    turn = 0;
    flicks = 0;
    overlay = null;
    place(kickoff(0));
    aim();
  }
  /** Ask how good the computer should be before a match against it. */
  function askLevel() {
    match++;
    phase = 'card';
    overlay = LEVEL_CARD;
    cardAction = 'level';
    say();
  }

  return {
    /** The button on whatever card is showing. */
    press() {
      if (cardAction === 'level') return; // that card has its own buttons
      if (cardAction === 'start') return mode === 'cpu' ? askLevel() : start();
      if (cardAction === 'again') return start();
      overlay = null;
      flicks = 0;
      place(kickoff(turn));
      aim();
    },
    pickLevel(l: Level) {
      level = l;
      start();
    },
    setMode(m: Mode) {
      mode = m;
      if (phase === 'intro') return emit();
      if (m === 'cpu') askLevel();
      else start(); // switching mode mid-match starts a fresh one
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
