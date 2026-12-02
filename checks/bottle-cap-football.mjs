// Browser check for Bottle Cap Football (issue #32): the acceptance criteria, played in headless Chrome at 360x640.
// It plays whole matches, including one it wins by planning flicks with the game's own rules.
//   1. npx next dev -p 5196        (see .claude/skills/browser-check/SKILL.md)
//   2. node checks/bottle-cap-football.mjs      (or CHECK_URL=http://localhost:5195 node checks/...)
// Exit code 0 means every line passed. Screenshots go to .factory/checks/ (ignored by git).
import { mkdirSync } from 'node:fs';
import { open, checklist, sleep } from '../.claude/skills/browser-check/browser.mjs';
// the game's own rules, so the script can plan a flick that scores (Node runs the TypeScript file directly)
import { FLICKS, H, MAX_PULL, MAX_SPEED, R, gapTo, goalLine, keeper, plans, slideTime } from '../app/bottle-cap-football/logic.ts';

// CHECK_URL lets it use a dev server that is already running on another port
const URL = `${process.env.CHECK_URL ?? 'http://localhost:5196'}/bottle-cap-football`;
mkdirSync('.factory/checks', { recursive: true });
// A hosted CI runner draws the game several times slower than a laptop, and the game slows down with it rather
// than skipping ahead. Every wait and time limit is stretched there, so slowness is not mistaken for a broken game.
const SLOW = process.env.CI ? 4 : 1;
const b = await open(240000 * SLOW); // the skill's four minutes, stretched on a slow runner
const { check, done } = checklist();
const GO = `document.querySelector('[data-game] [class*="overlay"] button')`;
const status = () => b.ev(`document.querySelector('[data-game] [aria-live]').textContent`);
const cardTitle = () => b.ev(`document.querySelector('[data-game] [class*="overlay"] h2')?.textContent ?? null`);
const cardText = () => b.ev(`document.querySelector('[data-game] [class*="overlay"]')?.innerText.split(/\\s+/).join(' ') ?? null`);
const scores = () => b.ev(`[...document.querySelectorAll('[data-game] [class*="side"] b')].map((x) => x.textContent).join('-')`);
const load = () => b.goto(URL, `(${GO}) && !(${GO}).disabled`);
const press = async () => { await b.ev(`(${GO}).click()`); await sleep(500); };
const tap = async (label) => { await b.ev(`[...document.querySelectorAll('[data-game] button')].find((x) => x.textContent.trim() === ${JSON.stringify(label)}).click()`); await sleep(400); };
/** Start a match against the computer at a level. */
const startCpu = async (level) => { await press(); await tap(level); };
// what the game last wrote about itself: cap positions (null for one off the desk) and the goalkeepers' clock
const state = () => b.ev(`JSON.parse(document.querySelector('[data-game] canvas').dataset.state)`);
/** Where the goalkeeper guarding the goal player 0 attacks will be `ahead` ms from now. */
const keeperIn = async (ahead) => {
  const s = await b.ev(`(() => { const s = JSON.parse(document.querySelector('[data-game] canvas').dataset.state); return { clock: s.clock + (performance.now() - s.at), period: s.period }; })()`);
  return keeper(0, s.clock + ahead, s.period);
};
// a drag in desk coordinates (680x400, drawn to fit the canvas): from a cap, pulling by (dx, dy)
async function pull(wx, wy, dx, dy) {
  // A new status line can change the height of the canvas. Give the page two frames to lay out and the game to
  // pick up its new size before measuring, or a press lands beside the cap on a slow machine.
  await b.ev(`new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 120))))`);
  const r = await b.ev(`(() => { const r = document.querySelector('[data-game] canvas').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; })()`);
  const k = Math.min(r.w / 680, r.h / 400);
  const at = (x, y) => ({ x: r.x + (r.w - 680 * k) / 2 + x * k, y: r.y + (r.h - 400 * k) / 2 + y * k });
  await b.drag(at(wx, wy), at(wx + dx, wy + dy));
}
const until = async (fn, seconds) => { for (let i = 0; i < seconds * 5 * SLOW; i++) { const v = await fn(); if (v) return v; await sleep(200); } return null; };
const YOUR_TURN = 'Your turn. Flick a cap between the other two.';
/** A flick too soft to go anywhere: it cannot pass between the other two, so it loses possession on purpose. */
const missOnPurpose = async () => { const c = (await state()).caps.find((p) => p); await pull(c.x, c.y, 24, 0); };
const flickFor = (from, v) => { const sp = Math.hypot(v.x, v.y), len = (sp / MAX_SPEED) * MAX_PULL; return [from.x, from.y, (-v.x / sp) * len, (-v.y / sp) * len]; };
const room = (caps, p) => Math.min(...caps.filter((_, i) => i !== p.cap).map((c) => gapTo(caps[p.cap], p.end, c)));
const crossY = (caps, p) => caps[p.cap].y + (p.v.y / p.v.x) * (goalLine(0) - caps[p.cap].x);

try {
  await load();
  check('the start card explains the game', await cardTitle(), 'Kick off?');
  check('nothing is in browser storage', await b.ev('Object.keys(localStorage).length + Object.keys(sessionStorage).length'), 0);

  await tap('How to play');
  const how = (await b.ev(`document.querySelector('[data-game] dialog[open] p').textContent`)).split(/\s+/).join(' ').trim();
  check('How to play is one tap away and gives the rules and the match length', how, `Drag back from a cap and let go to flick it. It must pass between the other two caps without touching them. Keep going until you flick one into the goal, past the goalkeeper. You get ${FLICKS} flicks. Miss the gap, touch a cap or the goalkeeper, leave the desk or run out of flicks, and the other player takes over from where the caps stopped. First to 3 goals wins.`);
  await b.ev(`document.querySelector('[data-game] dialog[open]').close()`);

  // vs Computer asks how good the computer should be
  await press();
  check('vs Computer asks for a level', await cardText(), 'How good is the computer? Easy Its aim wanders and the goalkeepers are slow. Normal A fair match. Hard It rarely misses and the goalkeepers are quick.');
  await b.screenshot('.factory/checks/bcf-1-levels.png');
  await tap('Normal');
  check('then you kick off', await status(), YOUR_TURN);

  // a clean flick through the gap keeps possession and counts down the flicks
  {
    // the back cap, straight ahead through the gap
    const c = (await state()).caps[0];
    await pull(c.x, c.y, -60, 0);
  }
  check('a flick through the gap keeps possession and says how many flicks are left', await until(async () => ((await status()).startsWith('Through the gap.') ? await status() : null), 8), `Through the gap. ${FLICKS - 1} flicks left. ${YOUR_TURN}`);

  // a miss hands over, and the caps stay where they stopped
  await load();
  await startCpu('Normal');
  const before = (await state()).caps;
  await missOnPurpose(); // a short flick backwards: it cannot pass between the other two
  check('a flick that misses the gap gives the computer possession', await until(async () => ((await status()).includes('Computer is aiming') ? await status() : null), 8), 'The cap did not pass between the other two. Computer is aiming…');
  const after = (await state()).caps;
  check('the two caps I did not flick are exactly where they were, not reset to a kick-off', [after[1], after[2]], [before[1], before[2]]);
  check('and the one I flicked moved only a little', Math.hypot(after[0].x - before[0].x, after[0].y - before[0].y) < 30 && after[0].x < before[0].x, true);

  // let the computer play a whole match: every time it is our turn, miss on purpose.
  // On Hard, because that is the level at which it finishes a match quickly and all but surely.
  await load();
  await startCpu('Hard');
  let goals = 0, misses = 0, ended = null;
  const t0 = Date.now();
  while (Date.now() - t0 < 75000 * SLOW) {
    const title = await cardTitle();
    if (title === 'The computer wins.' || title === 'You win!') { ended = await cardText(); break; }
    if (title) { goals++; await press(); continue; }
    if ((await status()).endsWith(YOUR_TURN)) { misses++; await missOnPurpose(); await sleep(1300); continue; }
    await sleep(300);
  }
  console.log(`      (computer match at Hard: ${Math.round((Date.now() - t0) / 1000)}s, ${goals} goal cards, I missed on purpose ${misses} times)`);
  check('the computer plays without input, past the goalkeeper, and the match ends at 3 goals', ended, 'The computer wins. Final score 0–3. Play again');
  await b.screenshot('.factory/checks/bcf-4-end.png');
  if (ended) {
    await press();
    check('Play again starts a new match at 0-0', await scores(), '0-0');
    check('and it is your kick-off again', await status(), YOUR_TURN);
  }

  // 2 Players: no level card, turns alternate on loss of possession
  await tap('2 Players');
  check('2 Players: Blue kicks off, with no level to pick', await status(), 'Blue’s turn. Flick a cap between the other two.');
  await missOnPurpose();
  check('2 Players: a miss by Blue gives Red the turn', await until(async () => ((await status()).includes('Red’s turn') ? await status() : null), 8), 'The cap did not pass between the other two. Red’s turn. Flick a cap between the other two.');
  await missOnPurpose();
  check('2 Players: a miss by Red gives it back to Blue', await until(async () => ((await status()).includes('Blue’s turn') ? await status() : null), 8), 'The cap did not pass between the other two. Blue’s turn. Flick a cap between the other two.');

  // the flick limit: clean flicks that never shoot, until they run out
  await tap('2 Players'); // a fresh match
  let limit = null;
  for (let k = 1; k <= FLICKS; k++) {
    const caps = (await state()).caps;
    // the allowed flick with the most room to spare that is not a shot at goal and stays well short of it
    const safe = plans(caps, 0).filter((p) => !p.goal && p.end.x < 520).sort((x, y) => room(caps, y) - room(caps, x))[0];
    if (!safe) { limit = `no safe flick at flick ${k}`; break; }
    await pull(...flickFor(caps[safe.cap], safe.v));
    const said = await until(async () => { const st = await status(); return st.startsWith('Through the gap.') || st.includes('Red’s turn') ? st : null; }, 10);
    if (k < FLICKS && !said?.startsWith(`Through the gap. ${FLICKS - k} flick`)) { limit = `flick ${k}: got ${JSON.stringify(said)}, status is now ${JSON.stringify(await status())}`; break; }
    if (k === FLICKS) limit = said;
  }
  check(`the ${FLICKS}th clean flick without a goal hands over`, limit, `That was flick ${FLICKS} with no goal. Red’s turn. Flick a cap between the other two.`);

  // vs Computer on Easy, and this time try to win: plan with the game's own rules, and time the shot past the keeper
  async function possession() {
    for (let k = 0; k < FLICKS; k++) {
      const caps = (await state()).caps;
      if (caps.some((c) => !c)) return 'a cap is off the desk';
      const all = plans(caps, 0);
      if (!all.length) return 'no allowed flick';
      const shots = all.filter((p) => p.goal && room(caps, p) > R * 2 + 6).sort((x, y) => Math.abs(crossY(caps, y) - H / 2) - Math.abs(crossY(caps, x) - H / 2));
      let pick = shots[0];
      if (pick) {
        // wait until the goalkeeper will be well away from where the cap crosses the line when it gets there
        const sp = Math.hypot(pick.v.x, pick.v.y), y = crossY(caps, pick), fly = slideTime(sp, Math.abs(goalLine(0) - caps[pick.cap].x)) + 350;
        const clear = await until(async () => Math.abs((await keeperIn(fly)).y - y) > R * 2 + 26, 6);
        if (!clear) pick = null;
      }
      if (!pick) {
        // otherwise move up: the flick that leaves the best shot for next time, with room to spare now
        const next = (p) => caps.map((c, i) => (i === p.cap ? p.end : c));
        const worth = (p) => {
          const n = next(p), best = Math.max(0, ...plans(n, 0).filter((q) => q.goal).map((q) => room(n, q)));
          return Math.min(room(caps, p), best || 0) + (best ? 100 : 0) + (p.end.x - caps[p.cap].x) / 100;
        };
        pick = all.filter((p) => !p.goal).reduce((x, y) => (worth(y) > worth(x) ? y : x), all.find((p) => !p.goal));
        if (!pick) return 'only shots the keeper covers';
      }
      await pull(...flickFor(caps[pick.cap], pick.v));
      const out = await until(async () => {
        const t = await cardTitle();
        if (t) return t;
        const st = await status();
        if (st.startsWith('Through the gap.')) return 'keep';
        return st.includes('Computer is aiming') ? `lost: ${st.split(' Computer')[0]}` : null;
      }, 12);
      if (out !== 'keep') return out;
    }
    return 'out of flicks';
  }
  await load();
  await startCpu('Easy');
  const cards = [], mine = [];
  let won = null;
  const t1 = Date.now();
  // Stop at the first goal: scoring past the goalkeeper is what this proves. Winning a whole match with a scripted
  // thumb depends on luck, and the end-of-match path is already seen in the computer's match above.
  while (Date.now() - t1 < 80000 * SLOW && !cards.includes('Goal!')) {
    const title = await cardTitle();
    if (title === 'You win!' || title === 'The computer wins.') { won = await cardText(); break; }
    if (title) { cards.push(title); await press(); continue; }
    if ((await status()).endsWith(YOUR_TURN)) { mine.push(await possession()); continue; }
    await sleep(300);
  }
  console.log(`      (my possessions at Easy: ${mine.join(', ')}; cards along the way: ${cards.join(', ')})`);
  check('a goal by the player, past the goalkeeper, shows the Goal! card', cards.includes('Goal!') || won?.startsWith('You win!') === true, true);
  check('and the score shows it', (await scores()).startsWith('1-'), true);
  await b.screenshot('.factory/checks/bcf-5-won.png');

  check('still nothing in browser storage', await b.ev('Object.keys(localStorage).length + Object.keys(sessionStorage).length'), 0);
  check('no console warnings or errors', b.warnings, []);
  done();
} catch (e) {
  done(e);
} finally {
  // whatever the last screen was: on a failure this is the picture of it
  await b.screenshot('.factory/checks/bcf-last.png').catch(() => {});
  b.close();
}
