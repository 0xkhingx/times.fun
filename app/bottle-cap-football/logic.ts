// Pure rules and tuning for Bottle Cap Football. No DOM, no physics engine.

export type Vec = { x: number; y: number };

// The desk lies on its side, like Biro Fight's. Player 0 attacks the right-hand goal, player 1 the left.
export const W = 680;
export const H = 400;
export const T = { x: 50, y: 24, w: 580, h: 352 }; // the desk
export const R = 17; // a cap's radius
export const GOAL = 130; // how wide each goal mouth is
export const WIN = 3;
export const MAX_PULL = 110;
export const MAX_SPEED = 24; // px per frame at a full pull: enough to cross two thirds of the desk
export const DECEL = 0.9; // the desk's grip: a sliding cap loses this much speed every frame, then stops dead

export const FLICKS = 5; // flicks allowed in one possession

export type Mode = 'cpu' | '2p';

// How good the computer is. `aim` is how far off its aim can be, in radians either way; `keeper` is how long a
// goalkeeper takes to cross the goal and come back, in ms. 2 Players uses the normal goalkeepers.
export type Level = 'easy' | 'normal' | 'hard';
export const LEVELS: Record<Level, { label: string; desc: string; aim: number; keeper: number }> = {
  easy: { label: 'Easy', desc: 'Its aim wanders and the goalkeepers are slow.', aim: 0.2, keeper: 3400 },
  normal: { label: 'Normal', desc: 'A fair match.', aim: 0.11, keeper: 2600 },
  hard: { label: 'Hard', desc: 'It rarely misses and the goalkeepers are quick.', aim: 0.05, keeper: 1900 },
};

const goalTop = H / 2 - GOAL / 2;
const goalBottom = H / 2 + GOAL / 2;
/** The x of the goal line that `player` attacks. */
export const goalLine = (player: number) => (player === 0 ? T.x + T.w : T.x);

/** How far above and below the middle of the goal a goalkeeper's centre travels: post to post. */
export const KEEPER_REACH = GOAL / 2 - R;
/**
 * Where the goalkeeper guarding the goal that `player` attacks is at time `ms`. It slides from post to post and
 * back once every `period` ms, just inside the goal line. The two keepers move opposite ways.
 */
export function keeper(player: number, ms: number, period: number): Vec {
  const x = player === 0 ? T.x + T.w - R - 3 : T.x + R + 3;
  return { x, y: H / 2 + (player === 0 ? 1 : -1) * KEEPER_REACH * Math.sin((2 * Math.PI * ms) / period) };
}

/**
 * Where the three caps start when `player` kicks off: a triangle around the centre spot, pointing at the goal they
 * attack. It is in the middle because caps stay where they stop: a kick-off at your own end would hand the other
 * side a goal every time your first flick went wrong.
 */
export function kickoff(player: number): Vec[] {
  const dir = player === 0 ? 1 : -1;
  const back = W / 2 - dir * 45;
  return [
    { x: back, y: H / 2 },
    { x: back + dir * 75, y: H / 2 - 50 },
    { x: back + dir * 75, y: H / 2 + 50 },
  ];
}

const cross = (o: Vec, a: Vec, b: Vec) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);

/** Do the segments p1-p2 and a-b properly cross? Touching at an end does not count. */
export function segmentsCross(p1: Vec, p2: Vec, a: Vec, b: Vec) {
  const d1 = cross(a, b, p1), d2 = cross(a, b, p2), d3 = cross(p1, p2, a), d4 = cross(p1, p2, b);
  return d1 * d2 < 0 && d3 * d4 < 0;
}

/** Did a cap that travelled along `path` pass between the caps at `a` and `b`? */
export function passedBetween(path: Vec[], a: Vec, b: Vec) {
  for (let i = 1; i < path.length; i++) if (segmentsCross(path[i - 1], path[i], a, b)) return true;
  return false;
}

/**
 * Where a cap at `p` has left the desk: 0 or 1 for the goal that player attacks, 'out' for anywhere else,
 * null if it is still on the desk. A cap is off once its centre is past the edge.
 */
export function left(p: Vec): 0 | 1 | 'out' | null {
  const inMouth = p.y > goalTop && p.y < goalBottom;
  if (p.x > T.x + T.w) return inMouth ? 0 : 'out';
  if (p.x < T.x) return inMouth ? 1 : 'out';
  if (p.y < T.y || p.y > T.y + T.h) return 'out';
  return null;
}

export type Flick = {
  shooter: number;
  passed: boolean; // went between the other two caps
  touched: boolean; // hit another cap
  exit: 0 | 1 | 'out' | null; // where the flicked cap left the desk, if it did
  othersOff: boolean; // another cap was knocked off the desk
};
export type Result = 'goal' | 'keep' | 'lose';

/** What a finished flick means for the shooter. Only a clean flick through the gap can score or keep possession. */
export function result(f: Flick): Result {
  if (f.touched || f.othersOff || !f.passed) return 'lose';
  if (f.exit === f.shooter) return 'goal';
  return f.exit === null ? 'keep' : 'lose';
}

/** Why possession was lost, for the status line. `spent` means the flick was fine but it was the last one allowed. */
export function reason(f: Flick, spent = false): string {
  if (f.touched || f.othersOff) return 'The cap touched another cap.';
  if (!f.passed) return 'The cap did not pass between the other two.';
  if (f.exit !== null) return 'The cap went off the desk.';
  return spent ? `That was flick ${FLICKS} with no goal.` : '';
}

export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** Velocity for a flick: the cap flies the opposite way to the pull, faster the further you pulled. */
export function launch(pull: Vec): Vec {
  const len = Math.hypot(pull.x, pull.y);
  if (len === 0) return { x: 0, y: 0 };
  const speed = (Math.min(len, MAX_PULL) / MAX_PULL) * MAX_SPEED;
  return { x: (-pull.x / len) * speed, y: (-pull.y / len) * speed };
}

/** How far a cap slides before friction stops it, from speed `v`: v² = 2·a·d. */
export const reach = (v: number) => (v * v) / (2 * DECEL);
/** The speed needed to slide `dist`. */
export const speedFor = (dist: number) => Math.min(MAX_SPEED, Math.sqrt(2 * DECEL * dist));

/** How close the straight run from `from` to `to` comes to the point `c`. */
export function gapTo(from: Vec, to: Vec, c: Vec) {
  const dx = to.x - from.x, dy = to.y - from.y, len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : clamp(((c.x - from.x) * dx + (c.y - from.y) * dy) / len2, 0, 1);
  return Math.hypot(c.x - (from.x + dx * t), c.y - (from.y + dy * t));
}

/**
 * Where a flick of `cap` at velocity `v` would end if nothing got in its way, and whether the rules would count it.
 * `end` is where the cap stops, or the point where it leaves the desk. `clean` means it passes between the other
 * two, touches neither, and then either stays on the desk or goes into the goal `player` attacks; `goal` is that
 * second case. Used to draw the aiming guide, so it must never promise more than `result` would give.
 */
export function preview(caps: Vec[], cap: number, v: Vec, player: number): { end: Vec; clean: boolean; goal: boolean; off: boolean } {
  const from = caps[cap], speed = Math.hypot(v.x, v.y);
  if (speed === 0) return { end: from, clean: false, goal: false, off: false };
  const d = reach(speed), ux = v.x / speed, uy = v.y / speed;
  // walk the run in small steps to find where, if anywhere, the cap leaves the desk
  let end = { x: from.x + ux * d, y: from.y + uy * d }, exit: ReturnType<typeof left> = null;
  for (let s = 2; s <= d; s += 2) {
    const p = { x: from.x + ux * s, y: from.y + uy * s };
    exit = left(p);
    if (exit !== null) { end = p; break; }
  }
  const [a, b] = caps.filter((_, i) => i !== cap);
  const through = passedBetween([from, end], a, b) && gapTo(from, end, a) >= R * 2 && gapTo(from, end, b) >= R * 2;
  const goal = through && exit === player;
  return { end, clean: through && (exit === null || goal), goal, off: exit !== null };
}

export type Plan = { cap: number; v: Vec; end: Vec; goal: boolean };

/**
 * Every flick `player` could make that the rules would allow, assuming caps slide in straight lines:
 * through the gap between the other two, touching neither, and ending on the desk or in the goal they attack.
 */
export type Keepers = { now: Vec[]; at: (msAhead: number) => Vec };

/** How long, in ms, a cap flicked at `speed` takes to slide `dist`. Speeds are per frame at 60 frames a second. */
export const slideTime = (speed: number, dist: number) => ((speed - Math.sqrt(Math.max(0, speed * speed - 2 * DECEL * dist))) / DECEL) * (1000 / 60);

/** Is `p` in the strip a goalkeeper slides along, or near enough to touch a keeper in it? */
const inKeeperStrip = (p: Vec, k: Vec) => Math.abs(p.x - k.x) < R * 2 + 3 && Math.abs(p.y - H / 2) < GOAL / 2 + R;

/**
 * `fine` searches many more directions and strengths. The computer does not need it; `stuck` does, so that a
 * position is only called unplayable after a thorough look.
 */
export function plans(caps: Vec[], player: number, keepers?: Keepers, fine = false): Plan[] {
  const gx = goalLine(player);
  const far = reach(MAX_SPEED);
  const out: Plan[] = [];
  caps.forEach((from, cap) => {
    const [a, b] = caps.filter((_, i) => i !== cap);
    for (let t = fine ? 0.1 : 0.2; t <= (fine ? 0.91 : 0.81); t += fine ? 0.04 : 0.1) {
      const gate = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
      const toGate = Math.hypot(gate.x - from.x, gate.y - from.y);
      if (toGate < 1) continue;
      const d = { x: (gate.x - from.x) / toGate, y: (gate.y - from.y) / toGate };
      for (const extra of fine ? [R * 2.2, 40, 55, 70, 100, 130, 165, 200, 250, far] : [R * 2.5, 70, 130, 200, far]) {
        const dist = Math.min(toGate + extra, far);
        if (dist <= toGate) continue; // cannot reach the gap
        const end = { x: from.x + d.x * dist, y: from.y + d.y * dist };
        if (gapTo(from, end, a) < R * 2 + 3 || gapTo(from, end, b) < R * 2 + 3) continue; // would touch
        const v = { x: d.x * speedFor(dist), y: d.y * speedFor(dist) };
        const where = left(end);
        if (where === null) {
          // a cap that stays on the desk must keep clear of the strips the goalkeepers slide along for its whole
          // run, not only where it stops: a keeper could be anywhere in its strip by the time the cap gets there
          if (keepers) {
            let near = false;
            for (let step = 0; step <= dist && !near; step += 6) near = keepers.now.some((k) => inKeeperStrip({ x: from.x + d.x * step, y: from.y + d.y * step }, k));
            if (near || keepers.now.some((k) => inKeeperStrip(end, k))) continue;
          }
          out.push({ cap, v, end, goal: false });
        } else if (where === player && d.x !== 0) {
          // only a goal if it crosses the goal line inside the posts, with room for the cap
          const y = from.y + (d.y / d.x) * (gx - from.x);
          if (Math.abs(y - H / 2) >= GOAL / 2 - R) continue;
          if (keepers) {
            // Where will the goalkeeper be when the cap reaches it? The keeper stands just inside the line, so
            // judge the meeting there, along the cap's real (slanted) path, and for as long as the two could overlap.
            const kx = keepers.now[player].x;
            const along = (x: number) => Math.abs(x - from.x) / Math.abs(d.x);
            const yAt = (x: number) => from.y + (d.y / d.x) * (x - from.x);
            const sp = speedFor(dist);
            const dir = Math.sign(d.x);
            let hit = false;
            for (const x of [kx - dir * R * 2, kx - dir * R, kx, kx + dir * R]) {
              const k = keepers.at(slideTime(sp, along(x)));
              if (Math.hypot(x - k.x, yAt(x) - k.y) < R * 2 + 5) hit = true;
            }
            if (hit) continue;
          }
          out.push({ cap, v, end, goal: true });
        }
      }
    }
  });
  return out;
}

/**
 * The computer's flick for `player`: score if it can; otherwise the allowed flick that gets the caps nearest
 * the goal, preferring one that sets up a goal next. `wobble` (-1..1) is how far off its aim is.
 * With no allowed flick it tries the middle of a gap anyway, and will probably lose possession.
 */
export function aiFlick(caps: Vec[], player: number, wobble: number, aim = LEVELS.normal.aim, keepers?: Keepers): { cap: number; v: Vec } {
  const gx = goalLine(player);
  const worth = (p: Plan) => {
    if (p.goal) return 1e6;
    const next = caps.map((c, i) => (i === p.cap ? p.end : c));
    // the goalkeeper will have moved by then, so only ask whether a goal would be on with no keeper in the way
    const setsUpGoal = plans(next, player).some((n) => n.goal);
    return Math.abs(caps[p.cap].x - gx) - Math.abs(p.end.x - gx) + (setsUpGoal ? 500 : 0);
  };
  let best: Plan | null = null, bestWorth = -Infinity;
  for (const p of plans(caps, player, keepers)) {
    const w = worth(p);
    if (w > bestWorth) { best = p; bestWorth = w; }
  }
  if (!best) {
    const [a, b] = [caps[1], caps[2]];
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const len = Math.hypot(mid.x - caps[0].x, mid.y - caps[0].y) || 1;
    const sp = speedFor(len + R * 4);
    best = { cap: 0, v: { x: ((mid.x - caps[0].x) / len) * sp, y: ((mid.y - caps[0].y) / len) * sp }, end: mid, goal: false };
  }
  const turn = wobble * aim;
  const cos = Math.cos(turn), sin = Math.sin(turn);
  return { cap: best.cap, v: { x: best.v.x * cos - best.v.y * sin, y: best.v.x * sin + best.v.y * cos } };
}

// A card has one button, except the one that asks how good the computer should be, which has a button per level.
export type Overlay = null | { title: string; text: string; button: string; levels?: boolean };
export type Ui = {
  mode: Mode;
  names: [string, string];
  scores: [number, number];
  active: number | null;
  status: string;
  overlay: Overlay;
};

/** The names shown for the two sides in each mode. */
export const names = (mode: Mode): [string, string] => (mode === 'cpu' ? ['You', 'Computer'] : ['Blue', 'Red']);

/**
 * What a finished flick does to the match: the score, who plays next, and whether the match is over.
 * `used` is how many flicks this possession has had, this one included. A flick that keeps possession leaves the
 * shooter in play unless it was the last one allowed; anything else hands over to the other side, and after a goal
 * that is the side that conceded. `spent` says possession was lost only because the flicks ran out.
 */
export function afterFlick(scores: [number, number], f: Flick, used = 1): { result: Result; scores: [number, number]; next: number; over: boolean; spent: boolean } {
  const r = result(f);
  if (r === 'keep' && used >= FLICKS) return { result: 'lose', scores, next: 1 - f.shooter, over: false, spent: true };
  if (r !== 'goal') return { result: r, scores, next: r === 'keep' ? f.shooter : 1 - f.shooter, over: false, spent: false };
  const now: [number, number] = [scores[0], scores[1]];
  now[f.shooter]++;
  return { result: r, scores: now, next: 1 - f.shooter, over: now[f.shooter] >= WIN, spent: false };
}

/**
 * Where the caps are for the next player after possession changes hands: they stay where they stopped.
 * A cap that left the desk (`null`) comes back on the centre spot, or the nearest free place above or below it.
 */
export function restack(caps: (Vec | null)[]): Vec[] {
  const placed: Vec[] = caps.filter((c): c is Vec => c !== null);
  const free = (p: Vec) => placed.every((o) => Math.hypot(o.x - p.x, o.y - p.y) > R * 2 + 4);
  return caps.map((c) => {
    if (c) return c;
    let spot = { x: W / 2, y: H / 2 };
    for (let k = 1; !free(spot) && k < 8; k++) spot = { x: W / 2, y: H / 2 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (R * 2 + 6) };
    placed.push(spot);
    return spot;
  });
}

/**
 * Is there no flick the rules would allow from here? Then the player kicks off afresh instead of being stuck.
 * It looks with the fine search, but it is still a search over sampled directions and strengths, not a proof:
 * a position with only a hair's-width flick left can be called stuck. A kick-off is a fair thing to get instead.
 */
export const stuck = (caps: Vec[], player: number) => plans(caps, player, undefined, true).length === 0;

/** The card shown after a goal: who scored and who kicks off, or who won the match. */
export function goalCard(mode: Mode, scorer: number, scores: [number, number], over: boolean): NonNullable<Overlay> {
  const n = names(mode), score = `${scores[0]}–${scores[1]}`, next = 1 - scorer;
  if (over) return { title: mode === 'cpu' ? (scorer === 0 ? 'You win!' : 'The computer wins.') : `${n[scorer]} wins!`, text: `Final score ${score}.`, button: 'Play again' };
  return {
    title: mode === 'cpu' ? (scorer === 0 ? 'Goal!' : 'The computer scores.') : `${n[scorer]} scores!`,
    text: `${score}. ${mode === 'cpu' && next === 0 ? 'You kick' : `${mode === 'cpu' ? 'The computer' : n[next]} kicks`} off.`,
    button: 'Kick off',
  };
}

export const HOW_TO =
  'Drag back from a cap and let go to flick it. It must pass between the other two caps without touching them. Keep going until you flick one into the goal, past the goalkeeper.';
// Shown only in the How to play dialog, so the start card stays short.
export const MORE_RULES = `You get ${FLICKS} flicks. Miss the gap, touch a cap or the goalkeeper, leave the desk or run out of flicks, and the other player takes over from where the caps stopped.`;
export const LEVEL_CARD: NonNullable<Overlay> = { title: 'How good is the computer?', text: '', button: '', levels: true };
export const WIN_RULE = `First to ${WIN} goals wins.`;
export const WIN_LABEL = `first to ${WIN}`;

export const INITIAL_UI: Ui = {
  mode: 'cpu',
  names: ['You', 'Computer'],
  scores: [0, 0],
  active: null,
  status: '',
  overlay: { title: 'Kick off?', text: HOW_TO, button: 'Start' },
};
