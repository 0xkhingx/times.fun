// Synthetic check of the deployed site: can a player still start a match and flick a biro, and is it saved?
// A 200 from the homepage would not tell us that. Run by .github/workflows/monitor.yml on a schedule.
//   MONITOR_URL    site to check (default: production)
//   MONITOR_BREAK  set to 1 for a controlled failure, to test that the alert arrives
import { open, checklist, biro } from '../.claude/skills/browser-check/browser.mjs';

const base = process.env.MONITOR_URL ?? 'https://timesfun.vercel.app';
const b = await open();
const game = biro(b, base);
const { check, done } = checklist();
try {
  await b.goto(base);
  check('homepage links to Biro Fight', await b.ev(`!!document.querySelector('a[href="/biro-fight"]')`), true);

  await game.load(); // throws if the game engine never becomes ready
  check('the game opens on its start card', await b.ev(`document.querySelector('[data-game] h2')?.textContent`), 'Ready to fight?');

  await game.press(3); // Start, pick the desk, pick the biro
  await game.flick(); // throws if the game did not react to the flick
  check('a flick is saved as a match in play', !!(await game.saved('biro-fight-streak'))?.open, true);

  if (process.env.MONITOR_BREAK === '1') check('controlled failure: this text is never on the page', await game.status(), 'this is not the status');
  await b.screenshot('monitor.png'); // kept by the workflow only when the run fails
  done();
} catch (e) {
  await b.screenshot('monitor.png').catch(() => {});
  done(e);
} finally {
  b.close();
}
