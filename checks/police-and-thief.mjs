// Browser check for Police and Thief (issue #35): a whole five-round game, played in headless Chrome at 360x640.
//   1. npx next dev -p 5196        (see .claude/skills/browser-check/SKILL.md)
//   2. node checks/police-and-thief.mjs      (or CHECK_URL=http://localhost:5195 node checks/...)
// Exit code 0 means every line passed. Screenshots go to .factory/checks/ (ignored by git).
import { mkdirSync } from 'node:fs';
import { open, checklist, sleep } from '../.claude/skills/browser-check/browser.mjs';
// the game's own rules, to work out what the scores, the result and the winner should be
import { CRIMES, HOW_TO, QUESTIONS, ROLES, ROUNDS, score, verdict, winnerLine } from '../app/police-and-thief/logic.ts';

const URL = `${process.env.CHECK_URL ?? 'http://localhost:5196'}/police-and-thief`;
mkdirSync('.factory/checks', { recursive: true });
const b = await open();
const { check, done } = checklist();
const screen = () => b.ev(`document.querySelector('[data-game]').dataset.screen`);
const text = () => b.ev(`document.querySelector('[data-game] [class*="sheet"]').innerText.split(/\\s+/).join(' ')`);
const buttons = () => b.ev(`[...document.querySelectorAll('[data-game] [class*="sheet"] button')].map((x) => x.textContent.trim())`);
const find = (label) => `[...document.querySelectorAll('[data-game] button')].find((x) => x.textContent.trim() === ${JSON.stringify(label)})`;
const live = async (label) => { for (let w = 0; w < 30 && (await b.ev(`(${find(label)})?.disabled !== false`)); w++) await sleep(100); };
// buttons on a new screen are dead for a moment (so a double tap cannot act twice): wait until this one is live
const tap = async (label) => { await live(label); await b.ev(`(${find(label)}).click()`); await sleep(200); };
/**
 * A double tap: tap the button, and 80 ms later tap whatever button is now in its place, all inside the page so
 * the timing does not depend on how busy this machine is. Returns the second button, and whether it was live.
 */
const doubleTap = async (label) => {
  await live(label);
  const second = await b.ev(`(async () => { (${find(label)}).click(); await new Promise((r) => setTimeout(r, 80)); const x = document.querySelector('[data-game] [class*="sheet"] button'); const info = x ? { label: x.textContent.trim(), live: !x.disabled } : null; x?.click(); return info; })()`);
  await sleep(200);
  return second;
};
const roleOf = (label) => Object.keys(ROLES).find((r) => ROLES[r].label === label);

try {
  await b.goto(URL, `document.querySelector('[data-game] form')`);
  check('it opens asking who is playing', (await text()).startsWith('Police and Thief Four players, one phone. Who is playing?'), true);
  check('with a box for each of the four players and a Start button', [await b.ev(`document.querySelectorAll('[data-game] input').length`), await buttons()], [4, ['Start']]);
  check('nothing is in browser storage', await b.ev('Object.keys(localStorage).length + Object.keys(sessionStorage).length'), 0);

  // the page is drawn before its script is live; a tap in between does nothing, so wait until one takes
  for (let i = 0; i < 20 && !(await b.ev(`!!document.querySelector('[data-game] dialog[open]')`)); i++) await tap('How to play');
  check('How to play is one tap away', (await b.ev(`document.querySelector('[data-game] dialog[open] p').textContent`)).trim(), HOW_TO);
  await b.ev(`document.querySelector('[data-game] dialog[open]').close()`);

  // two players type the same name, one leaves theirs blank
  await b.ev(`(() => { const i = document.querySelectorAll('[data-game] input'); i[0].value = 'Ada'; i[1].value = '  ada '; i[3].value = 'Chidi'; })()`);
  await tap('Start');
  const names = ['Ada', 'ada 2', 'Player 3', 'Chidi'];
  check('the first screen only says whose turn it is', await text(), 'Police and Thief Pass the phone to Ada Ada, tap when only you can see the screen. Show my role');

  // the four ways a trial can end, one per round, and the first again in round five
  const PLAN = [['thief', true], ['thief', false], ['citizen', true], ['citizen', false], ['thief', true]];
  const totals = [0, 0, 0, 0];
  let leaks = 0, badDeals = 0, wrongScreens = 0, doubles = 0;
  const crimes = new Set();
  for (let round = 1; round <= ROUNDS; round++) {
    const roles = [];
    for (let i = 0; i < 4; i++) {
      // the phone is changing hands: no role and no crime may be on the screen
      const pass = (await text()).replace(/^Police and Thief /, ''); // the heading itself names two roles
      if ((await screen()) !== 'pass' || (await b.ev(`document.querySelectorAll('[data-game] [data-role]').length`)) !== 0 || Object.values(ROLES).some((r) => pass.includes(r.label))) leaks++;
      if (!pass.includes(`Pass the phone to ${names[i]}`)) wrongScreens++;
      // double-tap "Show my role": the second tap lands on "Hide it" and must not hide the role unread
      if ((await doubleTap('Show my role'))?.live !== false || (await screen()) !== 'role') doubles++;
      const label = await b.ev(`document.querySelector('[data-game] [data-role]')?.textContent.trim()`);
      roles.push(roleOf(label));
      if (!(await text()).includes(`${names[i]}, you are the ${label}`)) wrongScreens++;
      if (round === 1 && i === 0) await b.screenshot('.factory/checks/pat-1-role.png');
      // double-tap "Hide it": the second tap lands on the next player's "Show my role", or on a suspect's name after
      // the fourth player. It must not show a role or accuse anybody.
      const hide = i < 3 ? `Hide it and pass to ${names[i + 1]}` : 'Hide it';
      if ((await doubleTap(hide))?.live !== false || (await screen()) !== (i < 3 ? 'pass' : 'accuse')) doubles++;
    }
    if (new Set(roles).size !== 4 || roles.some((r) => !r)) badDeals++;
    const at = (r) => roles.indexOf(r);

    // the accusation: the crime is read out, the Judge and Police are named, the Police gets a question to ask
    const said = await text();
    const crime = CRIMES.find((c) => said.includes(c)), ask = QUESTIONS.find((q) => said.includes(q));
    crimes.add(crime);
    if (!crime || !ask || !said.includes(`The Judge is ${names[at('judge')]}. The Police is ${names[at('police')]}.`) || !said.includes(`${names[at('police')]}, ask both suspects out loud: ${ask}`)) wrongScreens++;
    if (round === 1) {
      check('after the fourth player: a crime, the Judge and Police by name, and a question for the Police to ask', [!!crime, !!ask, said.includes(`The Judge is ${names[at('judge')]}. The Police is ${names[at('police')]}.`)], [true, true, true]);
      check('and the Police is offered exactly the other two players', (await buttons()).sort(), [names[at('thief')], names[at('citizen')]].sort());
      await b.screenshot('.factory/checks/pat-2-accuse.png');
    }

    // the trial: double-tapping a suspect must not also give a verdict
    const [whom, convicted] = PLAN[round - 1];
    const accused = at(whom);
    if ((await doubleTap(names[accused]))?.live !== false || (await screen()) !== 'trial') doubles++;
    const trial = await text();
    if (!trial.includes(`The Police accuses ${names[accused]}.`) || !trial.includes(`${names[accused]}, tell the Judge why it was not you.`) || !trial.includes(`${names[at('judge')]}, listen, then decide.`)) wrongScreens++;
    if (round === 1) {
      check('the trial names the accused and the Judge, and offers Guilty or Let them go', [trial.includes(`The Police accuses ${names[accused]}.`), await buttons()], [true, ['Guilty', 'Let them go']]);
      await b.screenshot('.factory/checks/pat-3-trial.png');
    }
    // and double-tapping the verdict must not skip the result
    if ((await doubleTap(convicted ? 'Guilty' : 'Let them go'))?.live !== false || (await screen()) !== 'reveal') doubles++;

    const points = score(roles, accused, convicted);
    points.forEach((p, i) => (totals[i] += p));
    const shown = await b.ev(`[...document.querySelectorAll('[data-game] tbody tr')].map((tr) => [...tr.children].map((c) => c.textContent.trim()).join('|'))`);
    const want = names.map((n, i) => `${n}|${ROLES[roles[i]].label}|+${points[i]}|${totals[i]}`);
    const headline = await b.ev(`document.querySelector('[data-game] [class*="big"]').textContent`);
    if (JSON.stringify(shown) !== JSON.stringify(want) || headline !== verdict(names, roles, accused, convicted)) wrongScreens++;
    const who = `${whom} accused, ${convicted ? 'convicted' : 'let go'}`;
    check(`round ${round} (${who}): the result, every role, the points and the totals`, [headline, shown], [verdict(names, roles, accused, convicted), want]);
    if (round === 3) await b.screenshot('.factory/checks/pat-4-reveal.png');
    await tap(round < ROUNDS ? 'Next round' : 'See who won');
  }
  check('no role was ever on screen while the phone changed hands (20 hand-overs)', leaks, 0);
  check('50 double taps: no role hidden unread, none shown to the wrong player, nobody accused or judged by accident', doubles, 0);
  check('every round dealt each of the four roles exactly once', badDeals, 0);
  check('every screen named the right players and showed the right scores', wrongScreens, 0);
  console.log(`      (crimes this game: ${crimes.size} different ones in ${ROUNDS} rounds)`);

  check('after five rounds the final screen names the winner', await b.ev(`document.querySelector('[data-game] [class*="big"]').textContent`), winnerLine(names, totals));
  check('and lists all four totals', (await b.ev(`[...document.querySelectorAll('[data-game] ol li')].map((l) => Number(l.lastElementChild.textContent))`)).sort((x, y) => y - x), [...totals].sort((x, y) => y - x));
  await b.screenshot('.factory/checks/pat-5-final.png');
  await tap('Play again');
  check('Play again starts a new game with the same players, at round 1', [await text(), await b.ev(`document.querySelector('[data-game] [aria-live]').textContent`)], ['Police and Thief Pass the phone to Ada Ada, tap when only you can see the screen. Show my role', `Round 1 of ${ROUNDS}`]);
  // play that game to the end quickly, to reach the other button
  for (let round = 1; round <= ROUNDS; round++) {
    for (let i = 0; i < 4; i++) { await tap('Show my role'); await tap(i < 3 ? `Hide it and pass to ${names[i + 1]}` : 'Hide it'); }
    await tap((await buttons())[0]);
    await tap('Let them go');
    await tap(round < ROUNDS ? 'Next round' : 'See who won');
  }
  await tap('Change players');
  check('Change players goes back to the names, still filled in', await b.ev(`[...document.querySelectorAll('[data-game] input')].map((i) => i.value)`), names);

  check('still nothing in browser storage', await b.ev('Object.keys(localStorage).length + Object.keys(sessionStorage).length'), 0);
  check('no console warnings or errors', b.warnings, []);
  done();
} catch (e) {
  done(e);
} finally {
  b.close();
}
