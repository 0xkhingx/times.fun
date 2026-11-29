// Fill-in-the-gaps word logic shared by Find the Number and Word of the Day.
// Words are plain A–Z, one word, upper or lower case.

export const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

/** The word as slots: a letter once guessed, null while it is still a gap. */
export const mask = (word: string, guessed: string[]) =>
  [...word.toUpperCase()].map((c) => (guessed.includes(c) ? c : null));

export const hasLetter = (word: string, letter: string) => word.toUpperCase().includes(letter);

export const solved = (word: string, guessed: string[]) => mask(word, guessed).every(Boolean);

export const misses = (word: string, guessed: string[]) => guessed.filter((g) => !hasLetter(word, g)).length;
