import { expect, test } from 'vitest';
import { DESCRIPTION, MAX_SPEED, SURFACES, T, WIN, WIN_LABEL, WIN_RULE, flick, friction, isNewBest, matchId, offTable, openMatch, powerFor, nextStreak, parseStreak, roundWinner, settleStreak, slow, spec, streakBrag, streakLine } from './logic';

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

test('sliding friction: a pen stops dead, spin included, and never reverses', () => {
  expect(slow(5, 2)).toBe(3);
  expect(slow(-5, 2)).toBe(-3);
  expect(slow(1.5, 2)).toBe(0);
  const fr = friction(spec({ type: 'hexy', cap: false }), 1);
  let v = MAX_SPEED, dist = 0, frames = 0;
  while (v > 0) { dist += v; v = slow(v, fr.decel); frames++; }
  expect(frames).toBeLessThan(60); // under a second, no endless creeping
  expect(dist).toBeGreaterThan(300); // a full flick still crosses most of the desk
  expect(friction(spec({ type: 'hexy', cap: false }), 1.75).decel).toBeGreaterThan(fr.decel);
});

test('powerFor gives the flick that slides a pen the asked distance', () => {
  const sp = spec({ type: 'tank', cap: true }), fr = friction(sp, 1);
  let v = powerFor(200, fr.decel, sp.speedK) * MAX_SPEED * sp.speedK, dist = 0;
  while (v > 0) { dist += v; v = slow(v, fr.decel); }
  expect(dist).toBeGreaterThan(190);
  expect(dist).toBeLessThan(215);
});

test('the cover moves the balance point toward the tip', () => {
  expect(spec({ type: 'hexy', cap: true }).com).toBeGreaterThan(spec({ type: 'hexy', cap: false }).com);
});

test('win streak grows on wins, resets on a loss, keeps the best', () => {
  let s = parseStreak(null);
  s = nextStreak(nextStreak(s, true), true);
  expect(s).toEqual({ now: 2, best: 2 });
  s = nextStreak(s, false);
  expect(s).toEqual({ now: 0, best: 2 });
  expect(nextStreak(s, true)).toEqual({ now: 1, best: 2 });
});

test('a bad saved streak counts as none', () => {
  const none = { now: 0, best: 0 };
  for (const raw of [null, '', 'null', 'x', '{"now":-1,"best":2}', '{"now":3,"best":1}', '{"now":"2","best":2}']) expect(parseStreak(raw)).toEqual(none);
  expect(parseStreak('{"now":1,"best":4}')).toEqual({ now: 1, best: 4 });
});

test('share text mentions the best streak only when there is one', () => {
  expect(streakBrag({ now: 0, best: 4 })).toBe('My best win streak in Biro Fight is 4. Can you beat it?');
  expect(streakBrag({ now: 1, best: 1 })).toBe('My best win streak in Biro Fight is 1. Can you beat it?');
  expect(streakBrag(parseStreak(null))).toBeUndefined();
});

test('a match left unfinished counts as a loss; one never started does not', () => {
  const saved = openMatch({ now: 3, best: 5 }, 'a');
  expect(saved).toEqual({ now: 3, best: 5, open: ['a'] });
  expect(settleStreak(saved)).toEqual({ now: 0, best: 5 });
  const idle = { now: 3, best: 5 };
  expect(settleStreak(idle)).toBe(idle);
  expect(parseStreak('{"now":3,"best":5,"open":"yes"}')).toEqual(idle);
  expect(parseStreak('{"now":3,"best":5,"open":[]}')).toEqual(idle);
});

test('a match another tab is still playing is not a loss, and stays open', () => {
  const two = openMatch(openMatch({ now: 3, best: 5 }, 'left'), 'playing');
  expect(settleStreak(two, ['playing'])).toEqual({ now: 0, best: 5, open: ['playing'] });
  const one = openMatch({ now: 3, best: 5 }, 'playing');
  expect(settleStreak(one, ['playing'])).toBe(one);
});

test('a match that began after the look-up of who is playing is too new to count as left', () => {
  const fresh = openMatch({ now: 3, best: 5 }, matchId(2000, 'x'));
  expect(settleStreak(fresh, [], 2000)).toBe(fresh);
  expect(settleStreak(fresh, [], 2001)).toEqual({ now: 0, best: 5 });
});

test('a streak saved by an earlier version as open is one match nobody is playing', () => {
  const old = parseStreak('{"now":3,"best":5,"open":true}');
  expect(old.open).toHaveLength(1);
  expect(settleStreak(old, [], Date.now())).toEqual({ now: 0, best: 5 });
});

test("finishing a match closes it and leaves other tabs' matches open", () => {
  const two = openMatch(openMatch({ now: 1, best: 1 }, 'mine'), 'theirs');
  expect(nextStreak(two, true, 'mine')).toEqual({ now: 2, best: 2, open: ['theirs'] });
  expect(nextStreak(two, false, 'mine')).toEqual({ now: 0, best: 1, open: ['theirs'] });
  expect(nextStreak(openMatch({ now: 1, best: 1 }, 'mine'), true, 'mine')).toEqual({ now: 2, best: 2 });
  expect(openMatch(two, 'mine').open).toEqual(['theirs', 'mine']);
});

test('a win that beats the record is a new best; anything else is not', () => {
  const win = (s: { now: number; best: number }) => isNewBest(s, nextStreak(s, true));
  expect(win({ now: 2, best: 2 })).toBe(true);
  expect(win({ now: 1, best: 5 })).toBe(false);
  expect(win({ now: 0, best: 0 })).toBe(false); // the very first win: no record to beat
  expect(win({ now: 1, best: 1 })).toBe(true);
  const losing = { now: 5, best: 5 };
  expect(isNewBest(losing, nextStreak(losing, false))).toBe(false);
});

test('the streak line is empty until the player has won once', () => {
  expect(streakLine(parseStreak(null))).toBe('');
  expect(streakLine({ now: 0, best: 0 })).toBe('');
  expect(streakLine({ now: 3, best: 5 })).toBe('Win streak: 3. Best: 5.');
  expect(streakLine({ now: 0, best: 5 })).toBe('Win streak: 0. Best: 5.');
});

test('the texts that tell the player the match length say the number in WIN', () => {
  // The only number in each text is WIN, and the words around it are fixed.
  expect(WIN_RULE.match(/\d+/g)).toEqual([String(WIN)]);
  expect(WIN_LABEL.match(/\d+/g)).toEqual([String(WIN)]);
  expect(WIN_RULE.replace(/\d+/, 'N')).toBe('First to N rounds wins.');
  expect(WIN_LABEL.replace(/\d+/, 'N')).toBe('first to N');
});

test('the page description says the match length from WIN too', () => {
  expect(DESCRIPTION.match(/\d+/g)).toEqual([String(WIN)]);
  expect(DESCRIPTION.replace(/\d+/, 'N')).toBe('The classroom pen-flicking game. Drag back, let go, and knock the other biro off the desk. First to N.');
});
