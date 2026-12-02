// Browser check for Biro Fight's win streak when a second tab has touched it (the Two Tabs Rule).
//   1. npx next dev -p 5197        (see .claude/skills/browser-check/SKILL.md)
//   2. node checks/biro-two-tabs.mjs      (or CHECK_URL=http://localhost:5195 node checks/...)
// The other tab is played by writing what it would have saved: a streak marked open with nobody holding the lock
// is exactly what a tab closed mid-match leaves behind.
import { open, checklist, biro } from '../.claude/skills/browser-check/browser.mjs';

const KEY = 'biro-fight-streak';
const b = await open();
const game = biro(b, process.env.CHECK_URL ?? 'http://localhost:5197');
const { check, eventually, done } = checklist();
const fresh = async (streak) => {
  await game.load();
  await game.save(KEY, streak);
  await game.load();
};
try {
  await fresh({ now: 2, best: 2 });
  await game.press(3); // Start, desk, biro: now in play, with no match open yet
  await game.save(KEY, { now: 2, best: 2, open: true }); // another tab started a match and was closed
  await game.flick();
  await eventually('a match abandoned in another tab after this page loaded is a loss before this match starts', () => game.saved(KEY), { now: 0, best: 2, open: true });

  await fresh({ now: 2, best: 2 });
  await game.save(KEY, { now: 2, best: 2, open: true }); // another tab is mid-match; this tab has not played
  await game.tap('2 Players');
  check('a mode button in a tab with no match of its own leaves the open streak alone', await game.saved(KEY), { now: 2, best: 2, open: true });

  await fresh({ now: 2, best: 2 });
  await game.press(3);
  await game.flick();
  await eventually('this tab\'s own flick still marks the streak open', () => game.saved(KEY), { now: 2, best: 2, open: true });
  await game.tap('2 Players');
  check('and leaving this tab\'s own match by switching mode is still a loss', await game.saved(KEY), { now: 0, best: 2 });

  check('no console warnings or errors', b.warnings, []);
  done();
} catch (e) {
  done(e);
} finally {
  b.close();
}
