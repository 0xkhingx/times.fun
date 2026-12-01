// Pure rules for Police and Thief. No DOM and no randomness of its own: the deal is handed its random numbers.

export type Role = 'judge' | 'police' | 'thief' | 'citizen';

export const PLAYERS = 4;
export const ROUNDS = 5;

// Points. Everybody has something to win or lose in the trial:
// the Police for accusing the right player, the Judge for the right verdict, and the two suspects for walking free.
export const JUDGE_POINTS = 100; // a right verdict: convicting the Thief or letting the Citizen go
export const CATCH_POINTS = 80; // to the Police when the Thief is accused and convicted
export const HUNCH_POINTS = 40; // to the Police when the Thief is accused but the Judge lets them go
export const FREE_POINTS = 80; // to the Thief for not being convicted
export const FRAME_POINTS = 120; // to the Thief when the Citizen is convicted instead
export const CITIZEN_POINTS = 50; // to the Citizen for not being convicted

export const ROLES: Record<Role, { label: string; says: string }> = {
  judge: { label: 'Judge', says: `You will hear the case and decide. A right verdict scores ${JUDGE_POINTS}. A wrong one scores nothing.` },
  police: { label: 'Police', says: `Question the two suspects, then accuse one. Catch the Thief and you score ${CATCH_POINTS}.` },
  thief: { label: 'Thief', says: `You did it. Lie well. Walk free and you score ${FREE_POINTS}; get the Citizen convicted instead and it is ${FRAME_POINTS}.` },
  citizen: { label: 'Citizen', says: `You did nothing. Make them believe you: you score ${CITIZEN_POINTS} unless you are convicted.` },
};

// What was done, and what the Police must ask both suspects out loud. Plain English, things from home and school.
export const CRIMES = [
  'Someone ate the meat out of the pot before dinner.',
  'Someone took the class captain’s biro.',
  'Someone drank the last cold drink in the fridge.',
  'Someone finished the milk and put the empty tin back.',
  'Someone broke the neighbour’s window with a ball.',
  'Someone added an innocent name to the list of noise makers.',
  'Someone tore a page out of the borrowed textbook.',
  'Someone let the generator run out of fuel.',
  'Someone lost the remote control and said nothing.',
  'Someone used up all the data on the family phone.',
  'Someone took the last piece of fish.',
  'Someone left the tap running until the tank was empty.',
];
export const QUESTIONS = [
  'Where were you when it happened?',
  'What were you doing five minutes before?',
  'Who do you think did it, and why?',
  'Why should anyone believe you?',
  'Look at me and say you did not do it.',
  'If it was not you, who was near you at the time?',
  'What is the first thing you would have done, if it had been you?',
  'Tell us about your day, quickly, from the morning.',
];

/** One round's secrets: who is what, what was done, and what the Police asks. */
export type Deal = { roles: Role[]; crime: number; ask: number };

/** A random round. `rnd` gives numbers from 0 up to (not including) 1. */
export function deal(rnd: () => number): Deal {
  const roles: Role[] = ['judge', 'police', 'thief', 'citizen'];
  for (let i = roles.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [roles[i], roles[j]] = [roles[j], roles[i]];
  }
  return { roles, crime: Math.floor(rnd() * CRIMES.length), ask: Math.floor(rnd() * QUESTIONS.length) };
}

/** Is this a proper deal: four seats, each role exactly once, and a real crime and question? */
export const validDeal = (d: Deal) =>
  d.roles.length === PLAYERS &&
  (Object.keys(ROLES) as Role[]).every((r) => d.roles.filter((x) => x === r).length === 1) &&
  Number.isInteger(d.crime) && d.crime >= 0 && d.crime < CRIMES.length &&
  Number.isInteger(d.ask) && d.ask >= 0 && d.ask < QUESTIONS.length;

/** The two seats the Police chooses between: everyone who is neither the Judge nor the Police, in seat order. */
export const suspects = (roles: Role[]) => roles.map((r, i) => (r === 'thief' || r === 'citizen' ? i : -1)).filter((i) => i >= 0);

/**
 * Each seat's points for a round: the Police accused the player in seat `accused`, and the Judge either
 * convicted them or let them go.
 */
export function score(roles: Role[], accused: number, convicted: boolean): number[] {
  const thiefAccused = roles[accused] === 'thief';
  const thiefConvicted = thiefAccused && convicted, citizenConvicted = !thiefAccused && convicted;
  return roles.map((r) => {
    if (r === 'judge') return thiefConvicted || (!thiefAccused && !convicted) ? JUDGE_POINTS : 0;
    if (r === 'police') return thiefConvicted ? CATCH_POINTS : thiefAccused ? HUNCH_POINTS : 0;
    if (r === 'thief') return thiefConvicted ? 0 : citizenConvicted ? FRAME_POINTS : FREE_POINTS;
    return citizenConvicted ? 0 : CITIZEN_POINTS;
  });
}

/**
 * The names the game will use: trimmed, cut to 12 characters, "Player 1" to "Player 4" for blanks, and never two
 * the same (a repeat gets a number after it), so the Police's two choices can always be told apart.
 */
export function cleanNames(raw: string[]): string[] {
  const out: string[] = [];
  for (let i = 0; i < PLAYERS; i++) {
    const base = (raw[i] ?? '').trim().replace(/\s+/g, ' ').slice(0, 12).trim() || `Player ${i + 1}`;
    let name = base;
    for (let n = 2; out.some((o) => o.toLowerCase() === name.toLowerCase()); n++) name = `${base} ${n}`;
    out.push(name);
  }
  return out;
}

type Table = { names: string[]; round: number; totals: number[] } & Deal;
export type State =
  | { screen: 'names'; names: string[] }
  // `pass`: the phone is changing hands, nothing secret is showing. `role`: seat `turn` is looking at their role.
  | ({ screen: 'pass' | 'role'; turn: number } & Table)
  | ({ screen: 'accuse' } & Table) // the crime is read out, the Police questions the suspects and accuses one
  | ({ screen: 'trial'; accused: number } & Table) // the accused pleads, the Judge decides
  // `totals` already include this round's `points`
  | ({ screen: 'reveal'; accused: number; convicted: boolean; points: number[] } & Table)
  | { screen: 'final'; names: string[]; totals: number[] };

export type Action =
  | { type: 'start'; names: string[]; deal: Deal }
  | { type: 'show' } // the player holding the phone asks to see their role
  | { type: 'hide' } // and hides it again before passing the phone on
  | { type: 'accuse'; who: number }
  | { type: 'verdict'; convicted: boolean }
  | { type: 'next'; deal: Deal } // the deal for the next round, used only if there is one
  | { type: 'again'; deal: Deal } // a new game with the same players
  | { type: 'rename' }; // back to the names, to change who is playing

export const INITIAL: State = { screen: 'names', names: ['', '', '', ''] };

const firstRound = (names: string[], d: Deal, round: number, totals: number[]): State => ({ screen: 'pass', names, round, totals, turn: 0, roles: d.roles, crime: d.crime, ask: d.ask });

/**
 * The whole game as one step function. An action that does not belong to the current screen changes nothing,
 * so a stray or repeated tap cannot skip a player, show a role early or score a round twice.
 */
export function step(s: State, a: Action): State {
  switch (a.type) {
    case 'start':
      if (s.screen !== 'names' || !validDeal(a.deal)) return s;
      return firstRound(cleanNames(a.names), a.deal, 1, [0, 0, 0, 0]);
    case 'show':
      return s.screen === 'pass' ? { ...s, screen: 'role' } : s;
    case 'hide': {
      if (s.screen !== 'role') return s;
      const { turn, ...table } = s;
      return turn + 1 < PLAYERS ? { ...table, screen: 'pass', turn: turn + 1 } : { ...table, screen: 'accuse' };
    }
    case 'accuse':
      if (s.screen !== 'accuse' || !suspects(s.roles).includes(a.who)) return s;
      return { ...s, screen: 'trial', accused: a.who };
    case 'verdict': {
      if (s.screen !== 'trial') return s;
      const points = score(s.roles, s.accused, a.convicted);
      return { ...s, screen: 'reveal', convicted: a.convicted, points, totals: s.totals.map((t, i) => t + points[i]) };
    }
    case 'next':
      if (s.screen !== 'reveal') return s;
      if (s.round >= ROUNDS) return { screen: 'final', names: s.names, totals: s.totals };
      if (!validDeal(a.deal)) return s;
      return firstRound(s.names, a.deal, s.round + 1, s.totals);
    case 'again':
      if (s.screen !== 'final' || !validDeal(a.deal)) return s;
      return firstRound(s.names, a.deal, 1, [0, 0, 0, 0]);
    case 'rename':
      return s.screen === 'final' ? { screen: 'names', names: s.names } : s;
  }
}

/** The players from highest total to lowest. Equal totals share a place, and the next place skips. */
export function standings(names: string[], totals: number[]): { name: string; total: number; place: number }[] {
  const rows = names.map((name, i) => ({ name, total: totals[i] })).sort((x, y) => y.total - x.total);
  return rows.map((r) => ({ ...r, place: rows.findIndex((x) => x.total === r.total) + 1 }));
}

/** "Ada wins!" or, for a tie, "Ada and Tunde share the win!" */
export function winnerLine(names: string[], totals: number[]): string {
  const top = standings(names, totals).filter((r) => r.place === 1).map((r) => r.name);
  if (top.length === 1) return `${top[0]} wins!`;
  return `${top.slice(0, -1).join(', ')} and ${top[top.length - 1]} share the win!`;
}

/** What the round's result screen says first: one of the four ways a trial can end. */
export function verdict(names: string[], roles: Role[], accused: number, convicted: boolean): string {
  const thief = names[roles.indexOf('thief')], who = names[accused];
  if (roles[accused] === 'thief') return convicted ? `Guilty, and rightly. ${thief} was the Thief.` : `${thief} walks free, and ${thief} was the Thief.`;
  return convicted ? `${who} was innocent. ${thief} did it, and got away.` : `${who} was innocent, and the Judge saw it. ${thief} did it.`;
}

export const HOW_TO = `Four players, one phone. Pass it round: each player looks at their role in secret, then hides it. The Police questions the two suspects and accuses one. The accused pleads, and the Judge convicts or lets them go. The Police scores for catching the Thief, the Judge for a right verdict, and the suspects for walking free. Most points after ${ROUNDS} rounds wins.`;
