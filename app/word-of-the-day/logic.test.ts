import { expect, test } from 'vitest';
import { WORDS, dayNumber, msToNextWord, wordFor } from './logic';

test('the word changes at Lagos midnight (23:00 UTC), not UTC midnight', () => {
  const before = Date.UTC(2026, 10, 29, 22, 59, 59);
  const after = Date.UTC(2026, 10, 29, 23, 0, 0);
  expect(dayNumber(after)).toBe(dayNumber(before) + 1);
  expect(dayNumber(Date.UTC(2026, 10, 30, 0, 0, 1))).toBe(dayNumber(after));
  expect(msToNextWord(before)).toBe(1000);
});
test('consecutive days give different words and the list wraps', () => {
  expect(wordFor(5)).not.toBe(wordFor(6));
  expect(wordFor(WORDS.length)).toBe(wordFor(0));
});
test('words are unique, plain A-Z, and never appear in their own meaning', () => {
  expect(new Set(WORDS.map((w) => w.word)).size).toBe(WORDS.length);
  for (const w of WORDS) {
    expect(w.word).toMatch(/^[A-Z]+$/);
    expect(w.meaning.toUpperCase()).not.toContain(w.word);
  }
});
