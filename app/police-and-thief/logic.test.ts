import { expect, test } from 'vitest';
import { CATCH_POINTS, CITIZEN_POINTS, INITIAL, JUDGE_POINTS, PLAYERS, ROUNDS, cleanNames, deal, score, standings, step, suspects, validDeal, verdict, winnerLine } from './logic';
import type { Action, Role, State } from './logic';

const DEAL: Role[] = ['judge', 'police', 'thief', 'citizen'];
const NAMES = ['Ada', 'Bola', 'Chidi', 'Dayo'];

test('a deal gives each of the four roles exactly once, whatever the random numbers', () => {
  for (const r of [0, 0.25, 0.5, 0.75, 0.999]) expect(validDeal(deal(() => r))).toBe(true);
  let seed = 7;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
  const seen = new Set<string>();
  for (let i = 0; i < 400; i++) {
    const d = deal(rnd);
    expect(validDeal(d)).toBe(true);
    seen.add(d.join());
  }
  expect(seen.size).toBe(24); // every one of the 24 possible orders turns up
});

test('a deal with a role missing or repeated is not valid', () => {
  expect(validDeal(DEAL)).toBe(true);
  expect(validDeal(['judge', 'police', 'thief'])).toBe(false);
  expect(validDeal(['judge', 'police', 'thief', 'thief'])).toBe(false);
});

test('the Police chooses between the two players who are neither Judge nor Police', () => {
  expect(suspects(DEAL)).toEqual([2, 3]);
  expect(suspects(['thief', 'judge', 'citizen', 'police'])).toEqual([0, 2]);
});

test('points: Judge and Citizen are fixed, and the catch points go to the Police or the Thief', () => {
  // seats: judge, police, thief, citizen. The Police accuses the Thief.
  expect(score(DEAL, 2)).toEqual([JUDGE_POINTS, CATCH_POINTS, 0, CITIZEN_POINTS]);
  // the Police accuses the Citizen
  expect(score(DEAL, 3)).toEqual([JUDGE_POINTS, 0, CATCH_POINTS, CITIZEN_POINTS]);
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
const started = () => step(INITIAL, { type: 'start', names: NAMES, roles: DEAL });
const lookAll = (s: State) => {
  for (let i = 0; i < PLAYERS; i++) s = play(s, { type: 'show' }, { type: 'hide' });
  return s;
};

test('a round goes: pass, look, hide, for each of the four players, then the accusation', () => {
  let s = started();
  expect(s).toMatchObject({ screen: 'pass', round: 1, turn: 0, totals: [0, 0, 0, 0], names: NAMES });
  for (let i = 0; i < PLAYERS; i++) {
    expect(s).toMatchObject({ screen: 'pass', turn: i });
    s = step(s, { type: 'show' });
    expect(s).toMatchObject({ screen: 'role', turn: i });
    s = step(s, { type: 'hide' });
  }
  expect(s.screen).toBe('accuse');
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
  expect(step(pass, { type: 'next', roles: DEAL })).toBe(pass);
  const role = step(pass, { type: 'show' });
  expect(step(role, { type: 'show' })).toBe(role); // a double tap does not move on
  const accuse = lookAll(started());
  expect(step(accuse, { type: 'accuse', who: 0 })).toBe(accuse); // the Judge cannot be accused
  expect(step(accuse, { type: 'accuse', who: 1 })).toBe(accuse); // nor the Police
  expect(step(accuse, { type: 'accuse', who: 9 })).toBe(accuse);
  const reveal = step(accuse, { type: 'accuse', who: 2 });
  expect(step(reveal, { type: 'accuse', who: 3 })).toBe(reveal); // a round is scored once
  expect(step(INITIAL, { type: 'start', names: NAMES, roles: ['judge', 'judge', 'thief', 'citizen'] })).toBe(INITIAL);
  expect(step(INITIAL, { type: 'again', roles: DEAL })).toBe(INITIAL);
  expect(step(pass, { type: 'rename' })).toBe(pass); // only from the final screen
});

test('the accusation scores the round and adds it to the totals', () => {
  const caught = step(lookAll(started()), { type: 'accuse', who: 2 });
  expect(caught).toMatchObject({ screen: 'reveal', accused: 2, points: [100, 80, 0, 50], totals: [100, 80, 0, 50] });
  const escaped = step(lookAll(started()), { type: 'accuse', who: 3 });
  expect(escaped).toMatchObject({ screen: 'reveal', accused: 3, points: [100, 0, 80, 50], totals: [100, 0, 80, 50] });
});

test('a game is five rounds, then the final screen; Play again starts a new game with the same players', () => {
  let s = started();
  for (let round = 1; round <= ROUNDS; round++) {
    expect(s).toMatchObject({ screen: 'pass', round, turn: 0 });
    s = step(lookAll(s), { type: 'accuse', who: 2 });
    expect(s).toMatchObject({ screen: 'reveal', round });
    s = step(s, { type: 'next', roles: DEAL });
  }
  expect(s).toEqual({ screen: 'final', names: NAMES, totals: [500, 400, 0, 250] });
  const fresh: Role[] = ['citizen', 'thief', 'police', 'judge'];
  expect(step(s, { type: 'again', roles: fresh })).toEqual({ screen: 'pass', names: NAMES, round: 1, roles: fresh, totals: [0, 0, 0, 0], turn: 0 });
  expect(step(s, { type: 'again', roles: ['judge', 'judge', 'thief', 'citizen'] })).toBe(s);
  // or go back to the names to change who is playing
  expect(step(s, { type: 'rename' })).toEqual({ screen: 'names', names: NAMES });
});

test('the next round needs a proper deal, except after the last round', () => {
  const reveal = step(lookAll(started()), { type: 'accuse', who: 2 });
  expect(step(reveal, { type: 'next', roles: ['thief', 'thief', 'thief', 'thief'] })).toBe(reveal);
  expect(step(reveal, { type: 'next', roles: ['citizen', 'thief', 'police', 'judge'] })).toMatchObject({ screen: 'pass', round: 2, roles: ['citizen', 'thief', 'police', 'judge'] });
});

test('standings rank by total, and equal totals share a place', () => {
  expect(standings(NAMES, [100, 300, 200, 50]).map((r) => `${r.place} ${r.name}`)).toEqual(['1 Bola', '2 Chidi', '3 Ada', '4 Dayo']);
  expect(standings(NAMES, [300, 300, 200, 200]).map((r) => r.place)).toEqual([1, 1, 3, 3]);
  expect(winnerLine(NAMES, [100, 300, 200, 50])).toBe('Bola wins!');
  expect(winnerLine(NAMES, [300, 300, 200, 50])).toBe('Ada and Bola share the win!');
  expect(winnerLine(NAMES, [300, 300, 300, 50])).toBe('Ada, Bola and Chidi share the win!');
});

test('the verdict names who was caught, or who got away from whom', () => {
  expect(verdict(NAMES, DEAL, 2)).toBe('Caught! Chidi was the Thief.');
  expect(verdict(NAMES, DEAL, 3)).toBe('Wrong. Dayo was the Citizen, and Chidi got away from Bola.');
});
