import { expect, test } from 'vitest';
import { SURFACES, T, flick, offTable, roundWinner, spec } from './logic';

test('cover adds grip and weight; heavy pens shoot slower', () => {
  const off = spec({ type: 'hexy', cap: false });
  const on = spec({ type: 'hexy', cap: true });
  expect(off.speedK).toBe(1);
  expect(on.density).toBeCloseTo(0.0024);
  expect(on.grip).toBeCloseTo(0.085);
  expect(on.speedK).toBeLessThan(1);
  expect(spec({ type: 'tank', cap: false }).speedK).toBeLessThan(1);
  expect(spec({ type: 'jara', cap: false }).speedK).toBeGreaterThan(1);
});

test('a pen falls when its centre leaves the desk', () => {
  expect(offTable({ x: T.x + 1, y: T.y + 1 })).toBe(false);
  expect(offTable({ x: T.x - 1, y: 300 })).toBe(true);
  expect(offTable({ x: 200, y: T.y + T.h + 1 })).toBe(true);
});

test('round winner: your own biro falling loses, even if theirs fell too', () => {
  expect(roundWinner([], 0)).toBeNull();
  expect(roundWinner([1], 0)).toBe(0);
  expect(roundWinner([0], 0)).toBe(1);
  expect(roundWinner([0, 1], 0)).toBe(1);
  expect(roundWinner([0, 1], 1)).toBe(0);
});

test('flick: centre grab gives no spin, off-centre grab spins, direction flips with side', () => {
  const sp = spec({ type: 'hexy', cap: false });
  const centre = flick(0, 0, 0, -1, 1, sp);
  expect(centre).toMatchObject({ vx: 0, vy: -24 });
  expect(centre.spin).toBeCloseTo(0);
  const a = flick(0, 40, 0, -1, 1, sp).spin;
  const b = flick(0, -40, 0, -1, 1, sp).spin;
  expect(a).not.toBe(0);
  expect(a).toBeCloseTo(-b);
});

test('desk surfaces run from slippery to rough, with the wooden desk as the baseline', () => {
  const { smooth, wood, rough, cement } = SURFACES;
  expect(wood.grip).toBe(1);
  expect(smooth.grip).toBeLessThan(wood.grip);
  expect(rough.grip).toBeGreaterThan(wood.grip);
  expect(cement.grip).toBeGreaterThan(rough.grip);
});
