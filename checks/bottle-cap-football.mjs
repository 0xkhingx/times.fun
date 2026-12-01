// Browser check for Bottle Cap Football (issue #32): the acceptance criteria, played in headless Chrome at 360x640.
// It plays whole matches, including one it wins by planning flicks with the game's own rules.
//   1. npx next dev -p 5196        (see .claude/skills/browser-check/SKILL.md)
//   2. node checks/bottle-cap-football.mjs
// Exit code 0 means every line passed. Screenshots go to .factory/checks/ (ignored by git).
import { mkdirSync } from 'node:fs';
import { open, checklist, sleep } from '../.claude/skills/browser-check/browser.mjs';
// the game's own rules, so the script can plan a flick that scores (Node runs the TypeScript file directly)
import { MAX_PULL, MAX_SPEED, gapTo, kickoff, plans, reach } from '../app/bottle-cap-football/logic.ts';

const URL = 'http://localhost:5196/bottle-cap-football';
mkdirSync('.factory/checks', { recursive: true });
const b = await open(280000);
const { check, done } = checklist();
const GO = `document.querySelector('[data-game] [class*="overlay"] button')`;
const status = () => b.ev(`document.querySelector('[data-game] [aria-live]').textContent`);
const cardTitle = () => b.ev(`document.querySelector('[data-game] [class*="overlay"] h2')?.textContent ?? null`);
const cardText = () => b.ev(`document.querySelector('[data-game] [class*="overlay"]')?.innerText.split(/\\s+/).join(' ') ?? null`);
const scores = () => b.ev(`[...document.querySelectorAll('[data-game] [class*="side"] b')].map((x) => x.textContent).join('-')`);
const load = () => b.goto(URL, `(${GO}) && !(${GO}).disabled`);
const press = async () => { await b.ev(`(${GO}).click()`); await sleep(500); };
const tap = async (label) => { await b.ev(`[...document.querySelectorAll('[data-game] button')].find((x) => x.textContent.trim() === ${JSON.stringify(label)}).click()`); await sleep(400); };
// a drag in desk coordinates (680x400, drawn to fit the canvas): from a cap, pulling by (dx, dy)
async function pull(wx, wy, dx, dy) {
  const r = await b.ev(`(() => { const r = document.querySelector('[data-game] canvas').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; })()`);
  const k = Math.min(r.w / 680, r.h / 400);
  const at = (x, y) => ({ x: r.x + (r.w - 680 * k) / 2 + x * k, y: r.y + (r.h - 400 * k) / 2 + y * k });
  await b.drag(at(wx, wy), at(wx + dx, wy + dy));
}
const until = async (fn, seconds) => { for (let i = 0; i < seconds * 4; i++) { const v = await fn(); if (v) return v; await sleep(250); } return null; };

try {
  await load();
  check('the start card explains the game', await cardTitle(), 'Kick off?');
  check('nothing is in browser storage', await b.ev('Object.keys(localStorage).length + Object.keys(sessionStorage).length'), 0);

  await tap('How to play');
  const how = (await b.ev(`document.querySelector('[data-game] dialog[open] p').textContent`)).split(/\s+/).join(' ').trim();
  check('How to play is one tap away and gives the rule and the match length', how, 'Drag back from a cap and let go to flick it. It must pass between the other two caps without touching them. Keep going until you flick one into the goal. Miss the gap, touch a cap or leave the desk, and the other player takes over. First to 3 goals wins.');
  await b.ev(`document.querySelector('[data-game] dialog[open]').close()`);

  // vs Computer: a clean flick through the gap keeps possession
  await press();
  check('vs Computer: you kick off', await status(), 'Your turn. Flick a cap between the other two.');
  await pull(145, 200, -60, 0); // back cap, pulled left, flies right through the gap
  check('a flick through the gap keeps possession', await until(async () => ((await status()).startsWith('Through the gap.') ? await status() : null), 8), 'Through the gap. Your turn. Flick a cap between the other two.');
  await b.screenshot('.factory/checks/bcf-3-kept.png');

  // vs Computer: a flick that misses the gap hands over, and the caps are reset for the computer's kick-off
  await load();
  await press();
  await pull(145, 200, 30, 0); // a short flick backwards: it cannot pass between the other two
  check('a flick that misses the gap gives the computer possession', await until(async () => ((await status()).includes('Computer is aiming') ? await status() : null), 8), 'The cap did not pass between the other two. Computer is aiming…');

  // let the computer play a whole match: every time it is our turn, miss on purpose
  const seen = new Set();
  let goals = 0, misses = 0, ended = null;
  const t0 = Date.now();
  while (Date.now() - t0 < 200000) {
    const title = await cardTitle();
    if (title === 'The computer wins.' || title === 'You win!') { ended = await cardText(); break; }
    if (title) { goals++; seen.add(title); await press(); continue; }
    const s = await status();
    if (s.endsWith('Your turn. Flick a cap between the other two.')) { misses++; await pull(145, 200, 30, 0); await sleep(1500); continue; }
    await sleep(400);
  }
  console.log(`      (computer match: ${Math.round((Date.now() - t0) / 1000)}s, ${goals} goal cards, I missed on purpose ${misses} times, cards seen: ${[...seen].join(' | ')})`);
  check('the computer plays without input and the match ends at 3 goals', ended, 'The computer wins. Final score 0–3. Play again');
  await b.screenshot('.factory/checks/bcf-4-end.png');
  await press();
  check('Play again starts a new match at 0-0', await scores(), '0-0');
  check('and it is your kick-off again', await status(), 'Your turn. Flick a cap between the other two.');

  // 2 Players: turns alternate on loss of possession
  await tap('2 Players');
  check('2 Players: Blue kicks off', await status(), 'Blue’s turn. Flick a cap between the other two.');
  await pull(145, 200, 30, 0);
  check('2 Players: a miss by Blue gives Red the turn', await until(async () => ((await status()).includes('Red’s turn') ? await status() : null), 8), 'The cap did not pass between the other two. Red’s turn. Flick a cap between the other two.');
  await pull(535, 200, -30, 0); // Red's back cap is at the other end
  check('2 Players: a miss by Red gives it back to Blue', await until(async () => ((await status()).includes('Blue’s turn') ? await status() : null), 8), 'The cap did not pass between the other two. Blue’s turn. Flick a cap between the other two.');

  // vs Computer, and this time try to win: on each of my possessions, flick what a perfect planner would.
  // Every possession of mine starts from my own kick-off, so the cap positions are known.
  async function possession() {
    let caps = kickoff(0);
    for (let k = 0; k < 8; k++) {
      // of the flicks the rules allow, take the one with the most room to spare: a scripted thumb is not precise
      const room = (from, p) => Math.min(...from.filter((_, i) => i !== p.cap).map((c) => gapTo(from[p.cap], p.end, c)));
      const after = (p) => caps.map((c, i) => (i === p.cap ? p.end : c));
      const worth = (p) => {
        if (p.goal) return 1000 + room(caps, p);
        const next = after(p);
        const best = Math.max(0, ...plans(next, 0).filter((n) => n.goal).map((n) => room(next, n)));
        return Math.min(room(caps, p), best || 0) + (best ? 100 : 0) + (p.end.x - caps[p.cap].x) / 100;
      };
      const all = plans(caps, 0);
      if (!all.length) return 'no allowed flick';
      const { cap, v } = all.reduce((x, y) => (worth(y) > worth(x) ? y : x));
      const speed = Math.hypot(v.x, v.y), len = (speed / MAX_SPEED) * MAX_PULL;
      await pull(caps[cap].x, caps[cap].y, (-v.x / speed) * len, (-v.y / speed) * len);
      const out = await until(async () => {
        const t = await cardTitle();
        if (t) return t;
        const st = await status();
        if (st.startsWith('Through the gap.')) return 'keep';
        return st.startsWith('The cap') ? `lost: ${st}` : null;
      }, 12);
      if (out !== 'keep') return out;
      const d = reach(speed);
      caps = caps.map((c, i) => (i === cap ? { x: c.x + (v.x / speed) * d, y: c.y + (v.y / speed) * d } : c));
    }
    return 'no goal in 8 flicks';
  }
  await load();
  await press();
  const cards = [], mine = [];
  let won = null;
  const t1 = Date.now();
  while (Date.now() - t1 < 150000) {
    const title = await cardTitle();
    if (title === 'You win!' || title === 'The computer wins.') { won = await cardText(); break; }
    if (title) { cards.push(title); await press(); continue; }
    if ((await status()).endsWith('Your turn. Flick a cap between the other two.')) { mine.push(await possession()); continue; }
    await sleep(400);
  }
  console.log(`      (my possessions: ${mine.join(', ')}; cards along the way: ${cards.join(', ')})`);
  check('a goal by the player shows the Goal! card', cards.includes('Goal!'), true);
  check('the player can win the match', won?.startsWith('You win! Final score 3–'), true);
  await b.screenshot('.factory/checks/bcf-5-won.png');

  check('still nothing in browser storage', await b.ev('Object.keys(localStorage).length + Object.keys(sessionStorage).length'), 0);
  check('no console warnings or errors', b.warnings, []);
  done();
} catch (e) {
  done(e);
} finally {
  b.close();
}
