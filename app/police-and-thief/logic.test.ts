import { expect, test } from 'vitest';
import { CATCH_POINTS, CITIZEN_POINTS, CRIMES, FRAME_POINTS, FREE_POINTS, HUNCH_POINTS, INITIAL, JUDGE_POINTS, PLAYERS, QUESTIONS, ROLES, ROUNDS, cleanNames, deal, score, standings, step, suspects, validDeal, verdict, winnerLine } from './logic';
import type { Action, Deal, Role, State } from './logic';

// seats: judge, police, thief, citizen
const ROLES_IN_ORDER: Role[] = ['judge', 'police', 'thief', 'citizen'];
const DEAL: Deal = { roles: ROLES_IN_ORDER, crime: 0, ask: 0 };
const NAMES = ['Ada', 'Bola', 'Chidi', 'Dayo'];

test('a deal gives each of the four roles exactly once, with a crime and a question, whatever the random numbers', () => {
  for (const r of [0, 0.25, 0.5, 0.75, 0.999]) expect(validDeal(deal(() => r))).toBe(true);
  let seed = 7;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
  const orders = new Set<string>(), crimes = new Set<number>(), asks = new Set<number>();
  for (let i = 0; i < 600; i++) {
    const d = deal(rnd);
    expect(validDeal(d)).toBe(true);
    orders.add(d.roles.join());
    crimes.add(d.crime);
    asks.add(d.ask);
  }
  expect(orders.size).toBe(24); // every one of the 24 possible orders turns up
  expect(crimes.size).toBe(CRIMES.length);
  expect(asks.size).toBe(QUESTIONS.length);
});

test('a deal with a role missing or repeated, or a crime or question that does not exist, is not valid', () => {
  expect(validDeal(DEAL)).toBe(true);
  expect(validDeal({ ...DEAL, roles: ['judge', 'police', 'thief'] })).toBe(false);
  expect(validDeal({ ...DEAL, roles: ['judge', 'police', 'thief', 'thief'] })).toBe(false);
  expect(validDeal({ ...DEAL, crime: CRIMES.length })).toBe(false);
  expect(validDeal({ ...DEAL, crime: -1 })).toBe(false);
  expect(validDeal({ ...DEAL, ask: QUESTIONS.length })).toBe(false);
  expect(validDeal({ ...DEAL, ask: 0.5 })).toBe(false);
});

test('every crime and question is a full sentence in plain words', () => {
  for (const c of CRIMES) expect(c).toMatch(/^Someone .+\.$/);
  for (const q of QUESTIONS) expect(q).toMatch(/^[A-Z].+[.?]$/);
});

test('the Police chooses between the two players who are neither Judge nor Police', () => {
  expect(suspects(ROLES_IN_ORDER)).toEqual([2, 3]);
  expect(suspects(['thief', 'judge', 'citizen', 'police'])).toEqual([0, 2]);
});

test('points for the four ways a trial can end', () => {
  // seats: judge, police, thief, citizen
  // the Thief is accused and convicted: the Police and the Judge got it right
  expect(score(ROLES_IN_ORDER, 2, true)).toEqual([JUDGE_POINTS, CATCH_POINTS, 0, CITIZEN_POINTS]);
  // the Thief is accused but talks their way out: the Police had the right hunch, the Judge got it wrong
  expect(score(ROLES_IN_ORDER, 2, false)).toEqual([0, HUNCH_POINTS, FREE_POINTS, CITIZEN_POINTS]);
  // the Citizen is accused and convicted: the worst outcome for everyone but the Thief
  expect(score(ROLES_IN_ORDER, 3, true)).toEqual([0, 0, FRAME_POINTS, 0]);
  // the Citizen is accused and the Judge sees through it
  expect(score(ROLES_IN_ORDER, 3, false)).toEqual([JUDGE_POINTS, 0, FREE_POINTS, CITIZEN_POINTS]);
});

test('the points give every role a reason to care', () => {
  // the Judge does better with a right verdict than a wrong one, whoever is accused
  expect(score(ROLES_IN_ORDER, 2, true)[0]).toBeGreaterThan(score(ROLES_IN_ORDER, 2, false)[0]);
  expect(score(ROLES_IN_ORDER, 3, false)[0]).toBeGreaterThan(score(ROLES_IN_ORDER, 3, true)[0]);
  // the Police does better accusing the Thief, and best of all when the Judge agrees
  expect(score(ROLES_IN_ORDER, 2, true)[1]).toBeGreaterThan(score(ROLES_IN_ORDER, 2, false)[1]);
  expect(score(ROLES_IN_ORDER, 2, false)[1]).toBeGreaterThan(score(ROLES_IN_ORDER, 3, false)[1]);
  // the Thief does best when the Citizen is convicted, and worst when convicted
  expect(score(ROLES_IN_ORDER, 3, true)[2]).toBeGreaterThan(score(ROLES_IN_ORDER, 2, false)[2]);
  expect(score(ROLES_IN_ORDER, 2, true)[2]).toBe(0);
  // the Citizen loses everything only by being convicted
  expect(score(ROLES_IN_ORDER, 3, true)[3]).toBe(0);
  expect(score(ROLES_IN_ORDER, 3, false)[3]).toBe(CITIZEN_POINTS);
  // each role card states its own stake in words
  for (const r of Object.values(ROLES)) expect(r.says.length).toBeGreaterThan(20);
});

test('names are tidied: blanks get a default, long ones are cut, repeats are told apart', () => {
  expect(cleanNames(['', '  ', 'Ada', '   Bola   '])).toEqual(['Player 1', 'Player 2', 'Ada', 'Bola']);
  expect(cleanNames(['Ada', 'ada', 'ADA', 'Ada'])).toEqual(['Ada', 'ada 2', 'ADA 3', 'Ada 4']);
  expect(cleanNames(['A very long name indeed', '', '', ''])[0]).toBe('A very long');
  expect(cleanNames(['Ada   Obi', '', '', ''])[0]).toBe('Ada Obi');
  expect(cleanNames([])).toEqual(['Player 1', 'Player 2', 'Player 3', 'Player 4']);
  // someone types the default name of another seat
  expect(cleanNames(['Player 2', '', '', ''])).toEqual(['Player 2', 'Player 2 2', 'Player 3', 'Player 4']);
});

const play = (s: State, ...actions: Action[]) => actions.reduce(step, s);
const started = () => step(INITIAL, { type: 'start', names: NAMES, deal: DEAL });
const lookAll = (s: State) => {
  for (let i = 0; i < PLAYERS; i++) s = play(s, { type: 'show' }, { type: 'hide' });
  return s;
};
const toTrial = (who: number) => step(lookAll(started()), { type: 'accuse', who });

test('a round goes: pass, look, hide, for each of the four players, then the accusation, then the trial', () => {
  let s = started();
  expect(s).toMatchObject({ screen: 'pass', round: 1, turn: 0, totals: [0, 0, 0, 0], names: NAMES, crime: 0, ask: 0 });
  for (let i = 0; i < PLAYERS; i++) {
    expect(s).toMatchObject({ screen: 'pass', turn: i });
    s = step(s, { type: 'show' });
    expect(s).toMatchObject({ screen: 'role', turn: i });
    s = step(s, { type: 'hide' });
  }
  expect(s.screen).toBe('accuse');
  s = step(s, { type: 'accuse', who: 3 });
  expect(s).toMatchObject({ screen: 'trial', accused: 3 });
  // nothing is scored until the Judge decides
  expect(s).toMatchObject({ totals: [0, 0, 0, 0] });
  s = step(s, { type: 'verdict', convicted: false });
  expect(s).toMatchObject({ screen: 'reveal', accused: 3, convicted: false });
});

test('a role is only ever shown on the role screen, and a pass screen always comes between two of them', () => {
  let s = started();
  const screens: string[] = [];
  for (let i = 0; i < PLAYERS; i++) {
    screens.push(s.screen);
    s = step(s, { type: 'show' });
    screens.push(s.screen);
    s = step(s, { type: 'hide' });
  }
  expect(screens).toEqual(['pass', 'role', 'pass', 'role', 'pass', 'role', 'pass', 'role']);
});

test('a tap that does not belong to the screen changes nothing', () => {
  const pass = started();
  expect(step(pass, { type: 'hide' })).toBe(pass); // cannot skip a player
  expect(step(pass, { type: 'accuse', who: 2 })).toBe(pass);
  expect(step(pass, { type: 'verdict', convicted: true })).toBe(pass);
  expect(step(pass, { type: 'next', deal: DEAL })).toBe(pass);
  expect(step(pass, { type: 'rename' })).toBe(pass); // only from the final screen
  const role = step(pass, { type: 'show' });
  expect(step(role, { type: 'show' })).toBe(role); // a double tap does not move on
  const accuse = lookAll(started());
  expect(step(accuse, { type: 'accuse', who: 0 })).toBe(accuse); // the Judge cannot be accused
  expect(step(accuse, { type: 'accuse', who: 1 })).toBe(accuse); // nor the Police
  expect(step(accuse, { type: 'accuse', who: 9 })).toBe(accuse);
  expect(step(accuse, { type: 'verdict', convicted: true })).toBe(accuse); // no verdict before an accusation
  const trial = step(accuse, { type: 'accuse', who: 2 });
  expect(step(trial, { type: 'accuse', who: 3 })).toBe(trial); // the Police cannot change their mind
  const reveal = step(trial, { type: 'verdict', convicted: true });
  expect(step(reveal, { type: 'verdict', convicted: false })).toBe(reveal); // a round is scored once
  expect(step(INITIAL, { type: 'start', names: NAMES, deal: { ...DEAL, roles: ['judge', 'judge', 'thief', 'citizen'] } })).toBe(INITIAL);
  expect(step(INITIAL, { type: 'again', deal: DEAL })).toBe(INITIAL);
});

test('the verdict scores the round and adds it to the totals', () => {
  expect(step(toTrial(2), { type: 'verdict', convicted: true })).toMatchObject({ screen: 'reveal', points: [100, 80, 0, 50], totals: [100, 80, 0, 50] });
  expect(step(toTrial(2), { type: 'verdict', convicted: false })).toMatchObject({ points: [0, 40, 80, 50], totals: [0, 40, 80, 50] });
  expect(step(toTrial(3), { type: 'verdict', convicted: true })).toMatchObject({ points: [0, 0, 120, 0], totals: [0, 0, 120, 0] });
  expect(step(toTrial(3), { type: 'verdict', convicted: false })).toMatchObject({ points: [100, 0, 80, 50], totals: [100, 0, 80, 50] });
});

test('a game is five rounds, then the final screen; Play again starts a new game with the same players', () => {
  let s = started();
  for (let round = 1; round <= ROUNDS; round++) {
    expect(s).toMatchObject({ screen: 'pass', round, turn: 0 });
    s = play(lookAll(s), { type: 'accuse', who: 2 }, { type: 'verdict', convicted: true });
    expect(s).toMatchObject({ screen: 'reveal', round });
    s = step(s, { type: 'next', deal: DEAL });
  }
  expect(s).toEqual({ screen: 'final', names: NAMES, totals: [500, 400, 0, 250] });
  const fresh: Deal = { roles: ['citizen', 'thief', 'police', 'judge'], crime: 3, ask: 2 };
  expect(step(s, { type: 'again', deal: fresh })).toEqual({ screen: 'pass', names: NAMES, round: 1, totals: [0, 0, 0, 0], turn: 0, ...fresh });
  expect(step(s, { type: 'again', deal: { ...fresh, crime: 999 } })).toBe(s);
  // or go back to the names to change who is playing
  expect(step(s, { type: 'rename' })).toEqual({ screen: 'names', names: NAMES });
});

test('the next round needs a proper deal, except after the last round', () => {
  const reveal = step(toTrial(2), { type: 'verdict', convicted: true });
  expect(step(reveal, { type: 'next', deal: { ...DEAL, roles: ['thief', 'thief', 'thief', 'thief'] } })).toBe(reveal);
  const next: Deal = { roles: ['citizen', 'thief', 'police', 'judge'], crime: 5, ask: 1 };
  expect(step(reveal, { type: 'next', deal: next })).toMatchObject({ screen: 'pass', round: 2, ...next });
});

test('standings rank by total, and equal totals share a place', () => {
  expect(standings(NAMES, [100, 300, 200, 50]).map((r) => `${r.place} ${r.name}`)).toEqual(['1 Bola', '2 Chidi', '3 Ada', '4 Dayo']);
  expect(standings(NAMES, [300, 300, 200, 200]).map((r) => r.place)).toEqual([1, 1, 3, 3]);
  expect(winnerLine(NAMES, [100, 300, 200, 50])).toBe('Bola wins!');
  expect(winnerLine(NAMES, [300, 300, 200, 50])).toBe('Ada and Bola share the win!');
  expect(winnerLine(NAMES, [300, 300, 300, 50])).toBe('Ada, Bola and Chidi share the win!');
});

test('the result says which of the four ways the trial ended', () => {
  expect(verdict(NAMES, ROLES_IN_ORDER, 2, true)).toBe('Guilty, and rightly. Chidi was the Thief.');
  expect(verdict(NAMES, ROLES_IN_ORDER, 2, false)).toBe('Chidi walks free, and Chidi was the Thief.');
  expect(verdict(NAMES, ROLES_IN_ORDER, 3, true)).toBe('Dayo was innocent. Chidi did it, and got away.');
  expect(verdict(NAMES, ROLES_IN_ORDER, 3, false)).toBe('Dayo was innocent, and the Judge saw it. Chidi did it.');
});
