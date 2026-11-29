// Find the Number: find the called number on the page, earn one letter guess, fill in the word.

export const COUNT = 100;
export const PENALTY_MS = 3000; // added to the clock for tapping the wrong number

export const HOW_TO =
  'Find the number we call among the 100 written on the two hands and tap it. Each number you find earns you one letter guess at the hidden word. Tap a wrong number and 3 seconds go on your clock.';

// Easy on purpose: the hunt is the hard part.
export const WORDS: { word: string; hint: string }[] = [
  ...['JOLLOF', 'SUYA', 'GARRI', 'EGUSI', 'AMALA', 'DODO', 'AKARA', 'BOLI', 'ZOBO', 'BREAD', 'BEANS', 'YAM', 'MANGO', 'PAWPAW'].map((word) => ({ word, hint: 'Food' })),
  ...['LAGOS', 'ABUJA', 'KANO', 'IBADAN', 'ENUGU', 'BENIN', 'CALABAR', 'JOS', 'KADUNA', 'WARRI'].map((word) => ({ word, hint: 'Nigerian city' })),
  ...['GOAT', 'LIZARD', 'CHICKEN', 'COW', 'SNAIL', 'MONKEY', 'PARROT'].map((word) => ({ word, hint: 'Animal' })),
  ...['BIRO', 'CHALK', 'DESK', 'RULER', 'BELL', 'ERASER', 'UNIFORM'].map((word) => ({ word, hint: 'In the classroom' })),
  ...['DANFO', 'OKADA', 'KEKE', 'FERRY', 'TRAIN'].map((word) => ({ word, hint: 'Transport' })),
];

export type Cell = { n: number; hand: 0 | 1; x: number; y: number; rot: number; size: number };

/**
 * 1..100 shuffled over the two hands, 50 each. Hand 1 is hand 0 mirrored (a left and a right hand).
 * x and y are % of the hand's box; rot and size make it look handwritten.
 */
export function makeBoard(slots: [number, number][], rnd: () => number = Math.random): Cell[] {
  const ns = Array.from({ length: COUNT }, (_, i) => i + 1);
  for (let i = ns.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [ns[i], ns[j]] = [ns[j], ns[i]];
  }
  return ns.map((n, i) => {
    const hand = i < COUNT / 2 ? 0 : 1;
    const [x, y] = slots[i % slots.length];
    return { n, hand, x: hand ? 100 - x : x, y, rot: (rnd() - 0.5) * 40, size: 0.9 + rnd() * 0.25 };
  });
}

/** Next number to call: one that has not been found yet. Null when none are left. */
export function pickTarget(found: number[], rnd: () => number = Math.random): number | null {
  const left = [];
  for (let n = 1; n <= COUNT; n++) if (!found.includes(n)) left.push(n);
  return left.length ? left[Math.floor(rnd() * left.length)] : null;
}

export const pickWord = (rnd: () => number = Math.random) => WORDS[Math.floor(rnd() * WORDS.length)];

export function clock(ms: number) {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
