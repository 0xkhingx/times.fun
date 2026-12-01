// Pure rules for Police and Thief. No DOM and no randomness of its own: the shuffle is handed its random numbers.

export type Role = 'judge' | 'police' | 'thief' | 'citizen';

export const PLAYERS = 4;
export const ROUNDS = 5;
export const JUDGE_POINTS = 100;
export const CITIZEN_POINTS = 50;
export const CATCH_POINTS = 80; // to the Police for a right guess, or to the Thief for getting away

export const ROLES: Record<Role, { label: string; says: string }> = {
  judge: { label: 'Judge', says: `You are safe. You score ${JUDGE_POINTS} this round, whatever happens.` },
  police: { label: 'Police', says: `Find the Thief. A right guess scores ${CATCH_POINTS}. A wrong one scores nothing.` },
  thief: { label: 'Thief', says: `Keep a straight face. If the Police picks the wrong person, you score ${CATCH_POINTS}.` },
  citizen: { label: 'Citizen', says: `You did nothing wrong. You score ${CITIZEN_POINTS} this round, whoever gets picked.` },
};

/** The four roles in a random order, one per seat. `rnd` gives numbers from 0 up to (not including) 1. */
export function deal(rnd: () => number): Role[] {
  const roles: Role[] = ['judge', 'police', 'thief', 'citizen'];
  for (let i = roles.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [roles[i], roles[j]] = [roles[j], roles[i]];
  }
  return roles;
}

/** Is this a proper deal: four seats, each role exactly once? */
export const validDeal = (roles: Role[]) => roles.length === PLAYERS && (Object.keys(ROLES) as Role[]).every((r) => roles.filter((x) => x === r).length === 1);

/** The two seats the Police chooses between: everyone who is neither the Judge nor the Police, in seat order. */
export const suspects = (roles: Role[]) => roles.map((r, i) => (r === 'thief' || r === 'citizen' ? i : -1)).filter((i) => i >= 0);

/** Each seat's points for a round in which the Police accused the player in seat `accused`. */
export function score(roles: Role[], accused: number): number[] {
  const caught = roles[accused] === 'thief';
  return roles.map((r) => (r === 'judge' ? JUDGE_POINTS : r === 'citizen' ? CITIZEN_POINTS : r === 'police' ? (caught ? CATCH_POINTS : 0) : caught ? 0 : CATCH_POINTS));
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

type Table = { names: string[]; round: number; roles: Role[]; totals: number[] };
export type State =
  | { screen: 'names'; names: string[] }
  // `pass`: the phone is changing hands, nothing secret is showing. `role`: seat `turn` is looking at their role.
  | ({ screen: 'pass' | 'role'; turn: number } & Table)
  | ({ screen: 'accuse' } & Table)
  // `totals` already include this round's `points`
  | ({ screen: 'reveal'; accused: number; points: number[] } & Table)
  | { screen: 'final'; names: string[]; totals: number[] };

export type Action =
  | { type: 'start'; names: string[]; roles: Role[] }
  | { type: 'show' } // the player holding the phone asks to see their role
  | { type: 'hide' } // and hides it again before passing the phone on
  | { type: 'accuse'; who: number }
  | { type: 'next'; roles: Role[] } // the deal for the next round, used only if there is one
  | { type: 'again'; roles: Role[] } // a new game with the same players
  | { type: 'rename' }; // back to the names, to change who is playing

export const INITIAL: State = { screen: 'names', names: ['', '', '', ''] };

/**
 * The whole game as one step function. An action that does not belong to the current screen changes nothing,
 * so a stray or repeated tap cannot skip a player, show a role early or score a round twice.
 */
export function step(s: State, a: Action): State {
  switch (a.type) {
    case 'start':
      if (s.screen !== 'names' || !validDeal(a.roles)) return s;
      return { screen: 'pass', names: cleanNames(a.names), round: 1, roles: a.roles, totals: [0, 0, 0, 0], turn: 0 };
    case 'show':
      return s.screen === 'pass' ? { ...s, screen: 'role' } : s;
    case 'hide': {
      if (s.screen !== 'role') return s;
      const { turn, ...table } = s;
      return turn + 1 < PLAYERS ? { ...table, screen: 'pass', turn: turn + 1 } : { ...table, screen: 'accuse' };
    }
    case 'accuse': {
      if (s.screen !== 'accuse' || !suspects(s.roles).includes(a.who)) return s;
      const points = score(s.roles, a.who);
      return { ...s, screen: 'reveal', accused: a.who, points, totals: s.totals.map((t, i) => t + points[i]) };
    }
    case 'next':
      if (s.screen !== 'reveal') return s;
      if (s.round >= ROUNDS) return { screen: 'final', names: s.names, totals: s.totals };
      if (!validDeal(a.roles)) return s;
      return { screen: 'pass', names: s.names, round: s.round + 1, roles: a.roles, totals: s.totals, turn: 0 };
    case 'again':
      if (s.screen !== 'final' || !validDeal(a.roles)) return s;
      return { screen: 'pass', names: s.names, round: 1, roles: a.roles, totals: [0, 0, 0, 0], turn: 0 };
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

/** What the round's result screen says first. */
export function verdict(names: string[], roles: Role[], accused: number): string {
  const thief = names[roles.indexOf('thief')], police = names[roles.indexOf('police')];
  return roles[accused] === 'thief' ? `Caught! ${thief} was the Thief.` : `Wrong. ${names[accused]} was the Citizen, and ${thief} got away from ${police}.`;
}

export const HOW_TO = `Four players, one phone. Pass it round: each player looks at their role in secret, then hides it. The Police gets one guess at who the Thief is. Judge scores ${JUDGE_POINTS}, Citizen ${CITIZEN_POINTS}, and ${CATCH_POINTS} goes to the Police for a right guess or to the Thief for getting away. Most points after ${ROUNDS} rounds wins.`;
