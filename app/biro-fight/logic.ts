// Pure rules and tuning for Biro Fight. No DOM, no physics engine.

// The desk lies on its side: you start on the left, the other biro on the right.
export const W = 680;
export const H = 400;
export const T = { x: 50, y: 24, w: 580, h: 352 }; // the desk
export const MAX_PULL = 130;
export const MAX_SPEED = 24;
export const SPIN = 0.3;
export const WIN = 3;
export const BASE_D = 0.002;
export const CAP_GRIP = 0.025;
export const CAP_MASS = 1.2;

export type PenStyle = 'clear' | 'solid' | 'slim';
export type PenTypeId = 'hexy' | 'tank' | 'jara';
export type PenType = {
  label: string;
  desc: string;
  L: number; // length
  w: number; // width
  density: number;
  grip: number; // air friction, stands in for desk friction
  rest: number; // bounce
  style: PenStyle;
};
export type PenSpec = PenType & { speedK: number; com: number };
export type Choice = { type: PenTypeId; cap: boolean };
export type Mode = 'cpu' | '2p';

export const TYPES: Record<PenTypeId, PenType> = {
  hexy: { label: 'Hexy', desc: 'Clear six-sided barrel. The everyday all-rounder.', L: 150, w: 12, density: 0.002, grip: 0.06, rest: 0.5, style: 'clear' },
  tank: { label: 'Tank', desc: 'Fat rubber-grip pen. Heavy and hard to push, but slow.', L: 140, w: 15, density: 0.0032, grip: 0.068, rest: 0.35, style: 'solid' },
  jara: { label: 'Jara', desc: 'Slim and light. Flies far and fast, but falls easy.', L: 156, w: 10, density: 0.0013, grip: 0.05, rest: 0.6, style: 'slim' },
};

export type SurfaceId = 'smooth' | 'wood' | 'rough' | 'cement';
export type Surface = {
  label: string;
  desc: string;
  grip: number; // multiplies every pen's friction: below 1 slides further, above 1 stops sooner
  from: string; // desk colours, top-left to bottom-right
  to: string;
  edge: string;
  grain: number; // how strongly the wood grain shows, 0 for none
};

export const SURFACES: Record<SurfaceId, Surface> = {
  smooth: { label: 'Smooth', desc: 'New formica top. Biros slide far, so go easy.', grip: 0.65, from: '#ece5d2', to: '#d8ceb4', edge: 'rgba(90,80,60,.6)', grain: 0.2 },
  wood: { label: 'Wooden', desc: 'The normal classroom desk.', grip: 1, from: '#c58d55', to: '#a56e3c', edge: 'rgba(60,30,8,.55)', grain: 1 },
  rough: { label: 'Rough', desc: 'Old desk, scratched and carved. Biros stop fast, so flick hard.', grip: 1.45, from: '#9a6a3f', to: '#74481f', edge: 'rgba(40,20,5,.65)', grain: 1.9 },
  cement: { label: 'Cement', desc: 'The classroom floor. Biros barely slide. Give it everything.', grip: 1.75, from: '#bdbbb3', to: '#9d9b94', edge: 'rgba(60,60,60,.6)', grain: 0 },
};

export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export function spec(c: Choice): PenSpec {
  const t = TYPES[c.type];
  const density = t.density * (c.cap ? CAP_MASS : 1);
  const grip = t.grip + (c.cap ? CAP_GRIP : 0);
  // heavy pens shoot slower
  // the cover makes the tip end heavy, so the pen balances (and tips off the desk) nearer that end
  const com = t.L * (c.cap ? 0.07 : 0.02);
  return { ...t, density, grip, speedK: Math.sqrt(BASE_D / density), com };
}

export const SLIDE = 12; // turns a pen's grip into sliding deceleration, px per frame²

/**
 * Sliding friction. A pen on a desk loses the same speed every frame until it stops dead,
 * unlike air drag, which makes it glide and then creep. Spin slows the way a rod turning flat on a table does.
 */
export function friction(sp: PenSpec, surfaceGrip: number) {
  const decel = sp.grip * SLIDE * surfaceGrip;
  return { decel, spinDecel: (3 * decel) / sp.L };
}

/** Take `by` off a speed (either direction) without overshooting zero. */
export const slow = (v: number, by: number) => (Math.abs(v) <= by ? 0 : v - Math.sign(v) * by);

/** How hard (0..1+) to flick so the pen slides `dist` before friction stops it: v² = 2·a·d. */
export const powerFor = (dist: number, decel: number, speedK: number) => Math.sqrt(2 * decel * dist) / (MAX_SPEED * speedK);

/** A pen has fallen once its balance point leaves the desk. */
export const offTable = (p: { x: number; y: number }) =>
  p.x < T.x || p.x > T.x + T.w || p.y < T.y || p.y > T.y + T.h;

/** Velocity and spin for a flick. `s` is the grab point along the pen, from its centre. */
export function flick(angle: number, s: number, dx: number, dy: number, power: number, sp: PenSpec) {
  const speed = power * MAX_SPEED * sp.speedK;
  const cross = Math.cos(angle) * s * dy - Math.sin(angle) * s * dx;
  return { vx: dx * speed, vy: dy * speed, spin: ((12 * cross * speed) / (sp.L * sp.L)) * SPIN };
}

/** Who wins the round, or null if nobody fell. If both fell, the shooter loses. */
export function roundWinner(fell: number[], shooter: number): number | null {
  if (fell.length === 0) return null;
  return fell.length === 2 ? 1 - shooter : 1 - fell[0];
}

/** 0..1 bar lengths for the pen picker. */
export function statBars(sp: PenSpec) {
  return [
    ['Weight', clamp(sp.density / 0.0039, 0.08, 1)],
    ['Grip', clamp((sp.grip - 0.04) / 0.06, 0.08, 1)],
    ['Speed', clamp(sp.speedK / 1.3, 0.08, 1)],
  ] as const;
}

export type Overlay =
  | null
  | { kind: 'card'; title: string; text: string; button: string }
  | { kind: 'desk'; title: string; button: string; surface: SurfaceId }
  | { kind: 'pick'; title: string; button: string; picking: number; choice: Choice };

export type Ui = {
  mode: Mode;
  names: [string, string];
  scores: [number, number];
  active: number | null;
  status: string;
  overlay: Overlay;
};

export const HOW_TO =
  'Drag back from your biro and let go to flick it. Knock the other biro off the desk. If yours falls, you lose the round, even if theirs falls too.';

// Shown only in the How to play dialog. The start card stays short, so this is not part of HOW_TO.
export const STREAK_RULE = 'Against the computer, wins in a row build your streak, and leaving a match counts as a loss.';

// The two places a player reads the match length. Built from WIN so they cannot drift from the rule.
export const WIN_RULE = `First to ${WIN} rounds wins.`;
export const WIN_LABEL = `first to ${WIN}`;
// What search results and link previews say about the game. It ends with the match length, so it lives here too.
export const DESCRIPTION = `The classroom pen-flicking game. Drag back, let go, and knock the other biro off the desk. First to ${WIN}.`;

export const INITIAL_UI: Ui = {
  mode: 'cpu',
  names: ['You', 'Computer'],
  scores: [0, 0],
  active: null,
  status: '',
  overlay: { kind: 'card', title: 'Ready to fight?', text: HOW_TO, button: 'Start' },
};

// `open` lists the matches against the computer that have been started and not finished, one id per match,
// across every tab. An id starts with the time the match began (see matchId).
export type Streak = { now: number; best: number; open?: string[] };
export const STREAK_KEY = 'biro-fight-streak';

const withOpen = (now: number, best: number, open: string[]): Streak => ({ now, best, ...(open.length > 0 && { open }) });

/** A name for a new match: when it began, then a random part so two tabs never share one. */
export const matchId = (at: number, random: string) => `${at}.${random}`;

/** The player has flicked in a new match: remember it until it ends. */
export const openMatch = (s: Streak, id: string): Streak => withOpen(s.now, s.best, [...(s.open ?? []).filter((x) => x !== id), id]);

/**
 * Matches won in a row against the computer. A loss ends the run but keeps the best.
 * `id` is the match that just ended: it is closed, and matches still in play in other tabs stay open.
 */
export function nextStreak(s: Streak, won: boolean, id?: string): Streak {
  const now = won ? s.now + 1 : 0;
  return withOpen(now, Math.max(s.best, now), (s.open ?? []).filter((x) => x !== id));
}

/** Read a saved streak. Anything missing or malformed counts as no streak. */
export function parseStreak(raw: string | null): Streak {
  try {
    const v = JSON.parse(raw ?? '');
    if (Number.isInteger(v.now) && Number.isInteger(v.best) && v.now >= 0 && v.best >= v.now) {
      // `open: true` is how earlier versions saved a match in play: keep it as one match nobody is playing now
      const open = v.open === true ? ['0.old'] : Array.isArray(v.open) ? v.open.filter((x: unknown) => typeof x === 'string') : [];
      return withOpen(v.now, v.best, open);
    }
  } catch {
    // not JSON
  }
  return { now: 0, best: 0 };
}

/** What the Share button says for a player with a streak; nothing extra for one without. */
export const streakBrag = (s: Streak) => (s.best > 0 ? `My best win streak in Biro Fight is ${s.best}. Can you beat it?` : undefined);

/**
 * A match the player started and then left counts as a loss.
 * `playing` are the matches some tab is still playing: they stay open and cost nothing.
 * A match that began at or after `asOf` (when `playing` was looked up) is too new to judge, and stays open too.
 */
export function settleStreak(s: Streak, playing: string[] = [], asOf = Infinity): Streak {
  const stays = (id: string) => playing.includes(id) || parseFloat(id) >= asOf;
  const open = s.open ?? [];
  const kept = open.filter(stays);
  return kept.length === open.length ? s : withOpen(0, s.best, kept);
}

/** Did this match beat the player's record? A first win beats nothing, so it does not count. */
export const isNewBest = (before: Streak, after: Streak) => before.best > 0 && after.best > before.best;

/** The streak sentence shown on the start and end cards. Empty for a player who has never won. */
export const streakLine = (s: Streak) => (s.best > 0 ? `Win streak: ${s.now}. Best: ${s.best}.` : '');
