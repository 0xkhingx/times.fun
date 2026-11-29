import { expect, test } from 'vitest';
import { SLOTS } from './hand';
import { COUNT, WORDS, clock, makeBoard, pickTarget } from './logic';

test('board holds 1 to 100 exactly once, 50 on each hand, no two in the same spot', () => {
  const board = makeBoard(SLOTS);
  expect(board.map((c) => c.n).sort((a, b) => a - b)).toEqual(Array.from({ length: COUNT }, (_, i) => i + 1));
  expect(board.filter((c) => c.hand === 0)).toHaveLength(50);
  expect(new Set(board.map((c) => `${c.hand}:${c.x}:${c.y}`)).size).toBe(COUNT);
});
test('target is never a number already found; null when all are found', () => {
  const found = Array.from({ length: 99 }, (_, i) => i + 1);
  expect(pickTarget(found)).toBe(100);
  expect(pickTarget([...found, 100])).toBeNull();
});
test('words are plain A-Z so the letter keys can spell them', () => {
  for (const { word } of WORDS) expect(word).toMatch(/^[A-Z]+$/);
});
test('clock formats minutes and seconds', () => {
  expect(clock(0)).toBe('0:00');
  expect(clock(125_900)).toBe('2:05');
});
