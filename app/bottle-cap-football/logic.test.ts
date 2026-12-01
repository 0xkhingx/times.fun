import { expect, test } from 'vitest';
import { AI_AIM_ERROR, DECEL, GOAL, H, MAX_PULL, MAX_SPEED, R, T, WIN, WIN_LABEL, WIN_RULE, afterFlick, aiFlick, gapTo, goalCard, goalLine, kickoff, launch, left, passedBetween, plans, preview, reach, reason, result, segmentsCross, speedFor } from './logic';
import type { Flick } from './logic';

const a = { x: 300, y: 150 };
const b = { x: 300, y: 250 };

test('a path passes between two caps only if it crosses the line joining them', () => {
  expect(passedBetween([{ x: 200, y: 200 }, { x: 260, y: 200 }, { x: 340, y: 200 }], a, b)).toBe(true);
  // stops short of the gap
  expect(passedBetween([{ x: 200, y: 200 }, { x: 290, y: 200 }], a, b)).toBe(false);
  // goes round the outside
  expect(passedBetween([{ x: 200, y: 100 }, { x: 400, y: 100 }], a, b)).toBe(false);
  // runs along the line through both caps without crossing between them
  expect(passedBetween([{ x: 300, y: 50 }, { x: 300, y: 120 }], a, b)).toBe(false);
  expect(passedBetween([{ x: 200, y: 200 }], a, b)).toBe(false);
});

test('touching the end of a segment is not crossing it', () => {
  expect(segmentsCross({ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: -5 }, { x: 10, y: 5 })).toBe(false);
  expect(segmentsCross({ x: 0, y: 0 }, { x: 11, y: 0 }, { x: 10, y: -5 }, { x: 10, y: 5 })).toBe(true);
});

test('a cap leaves through a goal, or just goes out', () => {
  expect(left({ x: 300, y: 200 })).toBe(null);
  expect(left({ x: T.x + T.w + 1, y: H / 2 })).toBe(0); // the goal player 0 attacks
  expect(left({ x: T.x - 1, y: H / 2 })).toBe(1);
  expect(left({ x: T.x + T.w + 1, y: H / 2 - GOAL / 2 - 1 })).toBe('out'); // past the post
  expect(left({ x: 300, y: T.y - 1 })).toBe('out');
  expect(left({ x: 300, y: T.y + T.h + 1 })).toBe('out');
  expect(goalLine(0)).toBe(T.x + T.w);
  expect(goalLine(1)).toBe(T.x);
});

test('only a clean flick through the gap scores or keeps possession', () => {
  const clean: Flick = { shooter: 0, passed: true, touched: false, exit: null, othersOff: false };
  expect(result(clean)).toBe('keep');
  expect(result({ ...clean, exit: 0 })).toBe('goal');
  expect(result({ ...clean, shooter: 1, exit: 1 })).toBe('goal');
  // into your own goal, or off the side: no goal, and you lose it
  expect(result({ ...clean, exit: 1 })).toBe('lose');
  expect(result({ ...clean, exit: 'out' })).toBe('lose');
  // in the goal but not through the gap, or after touching a cap: no goal
  expect(result({ ...clean, exit: 0, passed: false })).toBe('lose');
  expect(result({ ...clean, exit: 0, touched: true })).toBe('lose');
  expect(result({ ...clean, passed: false })).toBe('lose');
  expect(result({ ...clean, othersOff: true })).toBe('lose');
});

test('the status line says why possession was lost', () => {
  const f: Flick = { shooter: 0, passed: true, touched: false, exit: 'out', othersOff: false };
  expect(reason(f)).toBe('The cap went off the desk.');
  expect(reason({ ...f, passed: false })).toBe('The cap did not pass between the other two.');
  expect(reason({ ...f, touched: true, passed: false })).toBe('The cap touched another cap.');
});

test('a flick flies the opposite way to the pull and tops out at a full pull', () => {
  expect(launch({ x: 0, y: 0 })).toEqual({ x: 0, y: 0 });
  const full = launch({ x: -MAX_PULL, y: 0 });
  expect(full.x).toBeCloseTo(MAX_SPEED);
  expect(full.y).toBeCloseTo(0);
  expect(launch({ x: -MAX_PULL * 3, y: 0 }).x).toBeCloseTo(MAX_SPEED);
  expect(launch({ x: -MAX_PULL / 2, y: 0 }).x).toBeCloseTo(MAX_SPEED / 2);
  expect(launch({ x: 0, y: 40 }).y).toBeLessThan(0);
});

test('reach and speedFor agree with the friction', () => {
  expect(reach(speedFor(120))).toBeCloseTo(120);
  expect(speedFor(1e6)).toBe(MAX_SPEED);
  expect(reach(MAX_SPEED)).toBeCloseTo((MAX_SPEED * MAX_SPEED) / (2 * DECEL));
});

test('kick-off puts three separate caps on the desk at the right end, with a gap a cap fits through', () => {
  for (const player of [0, 1]) {
    const caps = kickoff(player);
    expect(caps).toHaveLength(3);
    for (const c of caps) expect(left(c)).toBe(null);
    const [back, up, down] = caps;
    // the back cap is the furthest from the goal being attacked
    expect(Math.abs(back.x - goalLine(player))).toBeGreaterThan(Math.abs(up.x - goalLine(player)));
    expect(Math.hypot(up.x - down.x, up.y - down.y)).toBeGreaterThan(R * 4);
  }
});

test('gapTo is the nearest a straight run comes to a point', () => {
  expect(gapTo({ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 50, y: 30 })).toBeCloseTo(30);
  expect(gapTo({ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 130, y: 40 })).toBeCloseTo(50); // past the end
});

test('every plan obeys the rules: through the gap, touching nothing, ending on the desk or in the right goal', () => {
  for (const player of [0, 1]) {
    const caps = kickoff(player);
    const all = plans(caps, player);
    expect(all.length).toBeGreaterThan(0);
    for (const p of all) {
      const [a, b] = caps.filter((_, i) => i !== p.cap);
      expect(passedBetween([caps[p.cap], p.end], a, b)).toBe(true);
      expect(gapTo(caps[p.cap], p.end, a)).toBeGreaterThan(R * 2);
      expect(gapTo(caps[p.cap], p.end, b)).toBeGreaterThan(R * 2);
      expect(left(p.end)).toBe(p.goal ? player : null);
      expect(Math.hypot(p.v.x, p.v.y)).toBeLessThanOrEqual(MAX_SPEED + 1e-9);
    }
  }
});

test('with perfect aim the computer scores from kick-off in a few flicks, at either end', () => {
  for (const player of [0, 1]) {
    let caps = kickoff(player);
    let scored = false, flicks = 0;
    while (!scored && flicks < 8) {
      flicks++;
      const { cap, v } = aiFlick(caps, player, 0);
      const speed = Math.hypot(v.x, v.y);
      const d = reach(speed);
      const end = { x: caps[cap].x + (v.x / speed) * d, y: caps[cap].y + (v.y / speed) * d };
      const [a, b] = caps.filter((_, i) => i !== cap);
      const f: Flick = { shooter: player, passed: passedBetween([caps[cap], end], a, b), touched: gapTo(caps[cap], end, a) < R * 2 || gapTo(caps[cap], end, b) < R * 2, exit: left(end), othersOff: false };
      const r = result(f);
      expect(r).not.toBe('lose');
      scored = r === 'goal';
      caps = caps.map((c, i) => (i === cap ? end : c));
    }
    expect(scored).toBe(true);
  }
});

test('the wobble turns the aim of the computer without changing how hard it flicks', () => {
  const caps = kickoff(0);
  const straight = aiFlick(caps, 0, 0), off = aiFlick(caps, 0, 1);
  expect(off.cap).toBe(straight.cap);
  expect(Math.hypot(off.v.x, off.v.y)).toBeCloseTo(Math.hypot(straight.v.x, straight.v.y));
  expect(Math.atan2(off.v.y, off.v.x) - Math.atan2(straight.v.y, straight.v.x)).toBeCloseTo(AI_AIM_ERROR);
});

test('the texts that tell the player the match length say the number in WIN', () => {
  expect(WIN_RULE).toBe(`First to ${WIN} goals wins.`);
  expect(WIN_LABEL).toBe(`first to ${WIN}`);
});

test('a flick moves the score and the turn the way the rules say', () => {
  const clean: Flick = { shooter: 0, passed: true, touched: false, exit: null, othersOff: false };
  // keeps possession: same player again, score untouched
  expect(afterFlick([1, 2], clean)).toEqual({ result: 'keep', scores: [1, 2], next: 0, over: false });
  // loses it: the other player, score untouched
  expect(afterFlick([1, 2], { ...clean, passed: false })).toEqual({ result: 'lose', scores: [1, 2], next: 1, over: false });
  // scores: one more for the shooter, and the side that conceded kicks off
  expect(afterFlick([1, 2], { ...clean, exit: 0 })).toEqual({ result: 'goal', scores: [2, 2], next: 1, over: false });
  expect(afterFlick([0, 1], { ...clean, shooter: 1, exit: 1 })).toEqual({ result: 'goal', scores: [0, 2], next: 0, over: false });
  // the goal that reaches WIN ends the match, and not one before
  expect(afterFlick([WIN - 1, 0], { ...clean, exit: 0 }).over).toBe(true);
  expect(afterFlick([WIN - 2, 0], { ...clean, exit: 0 }).over).toBe(false);
  // the score passed in is not changed
  const before: [number, number] = [0, 0];
  afterFlick(before, { ...clean, exit: 0 });
  expect(before).toEqual([0, 0]);
});

test('the card after a goal says who scored and who kicks off, or who won', () => {
  expect(goalCard('cpu', 0, [1, 0], false)).toEqual({ title: 'Goal!', text: '1–0. The computer kicks off.', button: 'Kick off' });
  expect(goalCard('cpu', 1, [1, 1], false)).toEqual({ title: 'The computer scores.', text: '1–1. You kick off.', button: 'Kick off' });
  expect(goalCard('2p', 0, [2, 1], false)).toEqual({ title: 'Blue scores!', text: '2–1. Red kicks off.', button: 'Kick off' });
  expect(goalCard('cpu', 0, [3, 1], true)).toEqual({ title: 'You win!', text: 'Final score 3–1.', button: 'Play again' });
  expect(goalCard('cpu', 1, [0, 3], true)).toEqual({ title: 'The computer wins.', text: 'Final score 0–3.', button: 'Play again' });
  expect(goalCard('2p', 1, [2, 3], true)).toEqual({ title: 'Red wins!', text: 'Final score 2–3.', button: 'Play again' });
});

test('the aiming guide says where a flick stops and whether it would count', () => {
  const caps = kickoff(0); // back cap at the left, the other two ahead of it, above and below
  const through = preview(caps, 0, { x: 12, y: 0 }, 0);
  expect(through.clean).toBe(true);
  expect(through.goal).toBe(false);
  expect(through.end.x).toBeCloseTo(caps[0].x + reach(12));
  // too soft to reach the gap
  expect(preview(caps, 0, { x: 3, y: 0 }, 0).clean).toBe(false);
  // straight at one of the other caps
  const at = { x: caps[1].x - caps[0].x, y: caps[1].y - caps[0].y }, len = Math.hypot(at.x, at.y);
  expect(preview(caps, 0, { x: (at.x / len) * 12, y: (at.y / len) * 12 }, 0).clean).toBe(false);
  // backwards
  expect(preview(caps, 0, { x: -12, y: 0 }, 0).clean).toBe(false);
  // no flick at all
  expect(preview(caps, 0, { x: 0, y: 0 }, 0)).toEqual({ end: caps[0], clean: false, goal: false, off: false });
  // a clean flick that ends in the goal being attacked is a goal; the same flick is not one for the other side
  const near = [{ x: 500, y: 200 }, { x: 560, y: 150 }, { x: 560, y: 250 }];
  expect(preview(near, 0, { x: MAX_SPEED, y: 0 }, 0)).toMatchObject({ clean: true, goal: true });
  expect(preview(near, 0, { x: MAX_SPEED, y: 0 }, 1).goal).toBe(false);
  // and for the side that does not attack that goal it is just a cap going off the desk: not clean
  expect(preview(near, 0, { x: MAX_SPEED, y: 0 }, 1)).toMatchObject({ clean: false, off: true });
});

test('the aiming guide never calls a flick good when the cap would leave the desk outside the goal', () => {
  // through the gap, but angled so that it crosses the end line above the post
  const caps = [{ x: 500, y: 120 }, { x: 540, y: 70 }, { x: 540, y: 150 }];
  const p = preview(caps, 0, { x: MAX_SPEED, y: -4 }, 0);
  expect(p.off).toBe(true);
  expect(p.goal).toBe(false);
  expect(p.clean).toBe(false);
  // the guide stops at the edge of the desk, not somewhere beyond it
  expect(p.end.x).toBeLessThan(T.x + T.w + 3);
  // a flick the guide calls good is one the rules would not punish, for many angles and strengths
  const start = kickoff(0);
  for (let a = -1.2; a <= 1.2; a += 0.05)
    for (const sp of [6, 10, 14, 18, 22, MAX_SPEED]) {
      const v = { x: Math.cos(a) * sp, y: Math.sin(a) * sp };
      const g = preview(start, 0, v, 0);
      if (!g.clean) continue;
      const f: Flick = { shooter: 0, passed: true, touched: false, exit: g.off ? left({ x: g.end.x + v.x, y: g.end.y + v.y }) : null, othersOff: false };
      expect(result(f)).not.toBe('lose');
    }
});
