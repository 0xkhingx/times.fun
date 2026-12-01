// Browser-only half of Bottle Cap Football: Matter.js world, input, canvas drawing.
// Rules and tuning live in logic.ts. Loaded lazily so the page paints first.
import Matter from 'matter-js';
import { rr } from '../biro-fight/draw';
import { DECEL, GOAL, H, HOW_TO, MAX_PULL, R, T, W, afterFlick, aiFlick, goalCard, kickoff, launch, left, names, passedBetween, preview, reason } from './logic';
import type { Flick, Mode, Overlay, Ui, Vec } from './logic';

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
  let cardAction: 'start' | 'next' = 'start';

  const isCpu = (i: number) => mode === 'cpu' && i === 1;
  const name = (i: number) => names(mode)[i];
  const turnLine = () => (mode === 'cpu' ? (turn === 0 ? 'Your turn. Flick a cap between the other two.' : 'Computer is aiming…') : `${name(turn)}’s turn. Flick a cap between the other two.`);
  const pos = (i: number): Vec => ({ x: caps[i].body.position.x, y: caps[i].body.position.y });

  function emit() {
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
        aiPlan = { ...aiFlick(caps.map((_, i) => pos(i)), turn, rnd(-1, 1)), t: 0 };
      }, 500);
    }
    say(note);
  }

  function shoot(player: number, cap: number, v: Vec) {
    Body.setVelocity(caps[cap].body, v);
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
    // every body is a cap, so any contact is the flicked cap touching another
    if (shot) shot.touched = true;
    for (const pr of ev.pairs) {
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
    const now = afterFlick(scores, f);
    scores = now.scores;
    turn = now.next;
    if (now.result === 'keep') return aim('Through the gap.');
    if (now.result === 'lose') {
      phase = 'wait';
      say(reason(f));
      // a moment to see what went wrong, then the other player kicks off
      return later(() => {
        place(kickoff(turn));
        aim(reason(f));
      }, 900);
    }
    phase = 'card';
    flash = { player: f.shooter, t: 1 };
    overlay = goalCard(mode, f.shooter, scores, now.over);
    cardAction = now.over ? 'start' : 'next';
    vib(40);
    say();
  }

  const capColors = ['#c9a227', '#b9bdc4', '#a8552f']; // gold, silver and copper crown corks
  function drawCap(i: number) {
    const c = pos(i);
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.fillStyle = 'rgba(40,22,5,.3)';
    ctx.beginPath(); ctx.arc(2, 4, R, 0, 6.28); ctx.fill();
    // the crimped edge of a crown cork
    ctx.fillStyle = capColors[i];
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
    // the path, and a ghost of the cap where the desk's grip would stop it
    ctx.strokeStyle = ink;
    ctx.globalAlpha = p.clean ? 0.9 : 0.45;
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(from.x, from.y); ctx.lineTo(p.end.x, p.end.y); ctx.stroke();
    if (!p.off) {
      // only where it would really come to rest: a cap that leaves the desk has no resting place to show
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(p.end.x, p.end.y, R, 0, 6.28); ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.globalAlpha = 1;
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
    caps.forEach((c, i) => !c.off && drawCap(i));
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
    overlay = null;
    place(kickoff(0));
    aim();
  }

  return {
    /** The button on whatever card is showing. */
    press() {
      if (cardAction === 'start') return start();
      overlay = null;
      place(kickoff(turn));
      aim();
    },
    setMode(m: Mode) {
      mode = m;
      if (phase === 'intro') return emit();
      start(); // switching mode mid-match starts a fresh one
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
