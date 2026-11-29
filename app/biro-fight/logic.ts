// Pure rules and tuning for Biro Fight. No DOM, no physics engine.

export const W = 400;
export const H = 640;
export const T = { x: 24, y: 30, w: 352, h: 580 }; // the desk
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
export type PenSpec = PenType & { speedK: number };
export type Choice = { type: PenTypeId; cap: boolean };
export type Mode = 'cpu' | '2p';

export const TYPES: Record<PenTypeId, PenType> = {
  hexy: { label: 'Hexy', desc: 'Clear six-sided barrel. The everyday all-rounder.', L: 150, w: 12, density: 0.002, grip: 0.06, rest: 0.5, style: 'clear' },
  tank: { label: 'Tank', desc: 'Fat rubber-grip pen. Heavy and hard to push, but slow.', L: 140, w: 15, density: 0.0032, grip: 0.068, rest: 0.35, style: 'solid' },
  jara: { label: 'Jara', desc: 'Slim and light. Flies far and fast, but falls easy.', L: 156, w: 10, density: 0.0013, grip: 0.05, rest: 0.6, style: 'slim' },
};

export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export function spec(c: Choice): PenSpec {
  const t = TYPES[c.type];
  const density = t.density * (c.cap ? CAP_MASS : 1);
  const grip = t.grip + (c.cap ? CAP_GRIP : 0);
  // heavy pens shoot slower
  return { ...t, density, grip, speedK: Math.sqrt(BASE_D / density) };
}

/** A pen has fallen once its centre leaves the desk. */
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

export const INITIAL_UI: Ui = {
  mode: 'cpu',
  names: ['You', 'Computer'],
  scores: [0, 0],
  active: null,
  status: '',
  overlay: { kind: 'card', title: 'Oya, biro fight!', text: HOW_TO, button: 'Start' },
};
