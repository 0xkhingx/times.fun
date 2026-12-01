// Browser check for Police and Thief (issue #35): a whole five-round game, played in headless Chrome at 360x640.
//   1. npx next dev -p 5196        (see .claude/skills/browser-check/SKILL.md)
//   2. node checks/police-and-thief.mjs      (or CHECK_URL=http://localhost:5195 node checks/...)
// Exit code 0 means every line passed. Screenshots go to .factory/checks/ (ignored by git).
import { mkdirSync } from 'node:fs';
import { open, checklist, sleep } from '../.claude/skills/browser-check/browser.mjs';
// the game's own rules, to work out what the scores and the winner should be
import { HOW_TO, ROLES, ROUNDS, score, winnerLine } from '../app/police-and-thief/logic.ts';

const URL = `${process.env.CHECK_URL ?? 'http://localhost:5196'}/police-and-thief`;
mkdirSync('.factory/checks', { recursive: true });
const b = await open();
const { check, done } = checklist();
const screen = () => b.ev(`document.querySelector('[data-game]').dataset.screen`);
const text = () => b.ev(`document.querySelector('[data-game] [class*="sheet"]').innerText.split(/\\s+/).join(' ')`);
const buttons = () => b.ev(`[...document.querySelectorAll('[data-game] [class*="sheet"] button')].map((x) => x.textContent.trim())`);
const tap = async (label) => { await b.ev(`[...document.querySelectorAll('[data-game] button')].find((x) => x.textContent.trim() === ${JSON.stringify(label)}).click()`); await sleep(250); };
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

  const totals = [0, 0, 0, 0];
  let leaks = 0, badDeals = 0, wrongScreens = 0, earlyTaps = 0, verdicts = [];
  for (let round = 1; round <= ROUNDS; round++) {
    const roles = [];
    for (let i = 0; i < 4; i++) {
      // the phone is changing hands: no role may be on the screen
      const pass = (await text()).replace(/^Police and Thief /, ''); // the heading itself names two roles
      if ((await screen()) !== 'pass' || (await b.ev(`document.querySelectorAll('[data-game] [data-role]').length`)) !== 0 || Object.values(ROLES).some((r) => pass.includes(r.label))) leaks++;
      if (!pass.includes(`Pass the phone to ${names[i]}`)) wrongScreens++;
      if (i > 0 && !(await b.ev(`[...document.querySelectorAll('[data-game] button')].find((x) => x.textContent.trim() === 'Show my role').disabled`))) earlyTaps++;
      // a double tap on "Hide it" must not show the next player's role: the button is dead for a moment
      await b.ev(`[...document.querySelectorAll('[data-game] button')].find((x) => x.textContent.trim() === 'Show my role').click()`);
      if ((await screen()) !== 'pass') earlyTaps++;
      for (let w = 0; w < 20 && (await b.ev(`[...document.querySelectorAll('[data-game] button')].find((x) => x.textContent.trim() === 'Show my role').disabled`)); w++) await sleep(100);
      await tap('Show my role');
      const label = await b.ev(`document.querySelector('[data-game] [data-role]')?.textContent.trim()`);
      roles.push(roleOf(label));
      if (!(await text()).includes(`${names[i]}, you are the ${label}`)) wrongScreens++;
      if (round === 1 && i === 0) await b.screenshot('.factory/checks/pat-1-role.png');
      await tap(i < 3 ? `Hide it and pass to ${names[i + 1]}` : 'Hide it');
    }
    if (new Set(roles).size !== 4 || roles.some((r) => !r)) badDeals++;

    // the accusation: the Judge and Police are named, and the Police picks between the other two
    const at = (r) => roles.indexOf(r);
    if (round === 1) {
      check('after the fourth player, the Judge and the Police are named', (await text()).startsWith(`Police and Thief The Judge is ${names[at('judge')]}. The Police is ${names[at('police')]}. Who is the Thief? ${names[at('police')]}, you get one guess.`), true);
      check('and the Police is offered exactly the other two players', (await buttons()).sort(), [names[at('thief')], names[at('citizen')]].sort());
      check('the accusation buttons wait a moment too (a double tap on Hide it cannot score)', await b.ev(`[...document.querySelectorAll('[data-game] [class*="sheet"] button')].every((x) => x.disabled)`), true);
      await b.screenshot('.factory/checks/pat-2-accuse.png');
    }
    // catch the Thief in odd rounds, accuse the Citizen in even ones
    const accused = round % 2 ? at('thief') : at('citizen');
    await tap(names[accused]);
    const points = score(roles, accused);
    points.forEach((p, i) => (totals[i] += p));
    const shown = await b.ev(`[...document.querySelectorAll('[data-game] tbody tr')].map((tr) => [...tr.children].map((c) => c.textContent.trim()).join('|'))`);
    const want = names.map((n, i) => `${n}|${ROLES[roles[i]].label}|+${points[i]}|${totals[i]}`);
    if (JSON.stringify(shown) !== JSON.stringify(want)) wrongScreens++;
    verdicts.push((await b.ev(`document.querySelector('[data-game] [class*="big"]').textContent`)).split(' ')[0]);
    if (round === 1) {
      check('a right guess: the round screen shows every role, the points and the totals', shown, want);
      await b.screenshot('.factory/checks/pat-3-reveal.png');
    }
    if (round === 2) check('a wrong guess: the Police scores 0 and the Thief 80', [points[at('police')], points[at('thief')]], [0, 80]);
    await tap(round < ROUNDS ? 'Next round' : 'See who won');
  }
  check('no role was ever on screen while the phone changed hands (20 hand-overs)', leaks, 0);
  check('a tap straight after a hand-over never shows the next role (the button waits a moment)', earlyTaps, 0);
  check('every round dealt each of the four roles exactly once', badDeals, 0);
  check('every screen named the right player and showed the right scores', wrongScreens, 0);
  check('right guesses say Caught! and wrong ones say Wrong.', verdicts, ['Caught!', 'Wrong.', 'Caught!', 'Wrong.', 'Caught!']);

  check('after five rounds the final screen names the winner', await b.ev(`document.querySelector('[data-game] [class*="big"]').textContent`), winnerLine(names, totals));
  check('and lists all four totals', (await b.ev(`[...document.querySelectorAll('[data-game] ol li')].map((l) => Number(l.lastElementChild.textContent))`)).sort((x, y) => y - x), [...totals].sort((x, y) => y - x));
  await b.screenshot('.factory/checks/pat-4-final.png');
  await tap('Play again');
  check('Play again goes back to the names, still filled in', await b.ev(`[...document.querySelectorAll('[data-game] input')].map((i) => i.value)`), names);

  check('still nothing in browser storage', await b.ev('Object.keys(localStorage).length + Object.keys(sessionStorage).length'), 0);
  check('no console warnings or errors', b.warnings, []);
  done();
} catch (e) {
  done(e);
} finally {
  b.close();
}
