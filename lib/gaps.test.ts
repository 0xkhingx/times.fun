import { expect, test } from 'vitest';
import { mask, misses, solved } from './gaps';

test('mask shows guessed letters (every occurrence) and leaves gaps', () => {
  expect(mask('Jollof', ['L', 'O'])).toEqual([null, 'O', 'L', 'L', 'O', null]);
});
test('solved only when every letter is guessed; misses counts wrong letters', () => {
  expect(solved('DODO', ['D'])).toBe(false);
  expect(solved('DODO', ['D', 'X', 'O'])).toBe(true);
  expect(misses('DODO', ['D', 'X', 'O', 'Z'])).toBe(2);
});
