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

  // The other tab mid-match: this page takes the match lock itself, as a second tab playing would hold it.
  const otherTabPlays = () => b.ev(`void navigator.locks.request('biro-fight-match', () => new Promise((r) => (window.otherTabEnds = r)))`);
  const playing = { now: 2, best: 2, open: true };

  await fresh({ now: 2, best: 2 });
  await game.press(3);
  await otherTabPlays();
  await game.save(KEY, playing);
  await game.flick();
  await game.tap('2 Players');
  check("leaving a match here while another tab is mid-match does not end that tab's streak",await game.saved(KEY), playing);
  await game.save(KEY, { now: 3, best: 3 }); // the other tab wins
  await b.ev('otherTabEnds()');
  await eventually('and once that tab has won, the match left here counts as a loss', () => game.saved(KEY), { now: 0, best: 3 });

  await fresh({ now: 2, best: 2 });
  await game.press(3);
  await otherTabPlays();
  await game.save(KEY, playing);
  await game.flick();
  await game.save(KEY, { now: 3, best: 3 }); // the other tab wins while this match is still being played
  await b.ev('otherTabEnds()');
  await eventually('a match still in play here when the other tab wins is marked open again', () => game.saved(KEY), { now: 3, best: 3, open: true });
  await game.tap('2 Players');
  check('and leaving it then is a loss', await game.saved(KEY), { now: 0, best: 3 });

  await fresh({ now: 2, best: 2 });
  await game.press(3);
  await otherTabPlays();
  await game.save(KEY, playing);
  await game.flick();
  await b.ev('otherTabEnds()'); // the other tab is closed mid-match: the lock goes, the streak stays marked open
  await eventually('a match the other tab walked away from is a loss before this one carries on', () => game.saved(KEY), { now: 0, best: 2, open: true });

  check('no console warnings or errors', b.warnings, []);
  done();
} catch (e) {
  done(e);
} finally {
  b.close();
}
