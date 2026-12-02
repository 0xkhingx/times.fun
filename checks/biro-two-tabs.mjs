// Browser check for Biro Fight's win streak when a second tab is involved (the Two Tabs Rule).
//   1. npx next dev -p 5197        (see .claude/skills/browser-check/SKILL.md)
//   2. node checks/biro-two-tabs.mjs      (or CHECK_URL=http://localhost:5195 node checks/...)
// The other tab is played from inside this page: its match is listed in the saved streak, and while it "plays"
// the page holds that match's lock, exactly as a second tab mid-match would. Letting the lock go is that tab closing.
import { open, checklist, biro } from '../.claude/skills/browser-check/browser.mjs';

const KEY = 'biro-fight-streak';
const OTHER = `${Date.now() - 60000}.other`; // a match another tab began a minute ago
const b = await open();
const game = biro(b, process.env.CHECK_URL ?? 'http://localhost:5197');
const { check, eventually, done } = checklist();
const fresh = async (streak) => {
  await game.load();
  await game.save(KEY, streak);
  await game.load();
};
// the saved streak, with match ids turned into whose they are
const seen = async () => {
  const s = await game.saved(KEY);
  return { now: s.now, best: s.best, open: (s.open ?? []).map((id) => (id === OTHER ? 'other tab' : 'this tab')) };
};
// resolves only once the lock is held, so the next step cannot run ahead of it
const otherTabPlays = () => b.ev(`new Promise((held) => navigator.locks.request('biro-fight-match:${OTHER}', () => new Promise((end) => { window.otherTabCloses = end; held(true); })))`);
const withOther = { now: 2, best: 2, open: [OTHER] };
try {
  await fresh({ now: 2, best: 2 });
  await game.press(3); // Start, desk, biro: in play, no match open yet
  await game.save(KEY, withOther); // another tab started a match and was closed: listed, but nobody holds its lock
  await game.flick();
  await eventually('a match left in another tab after this page loaded is a loss by this tab\'s first flick', seen, { now: 0, best: 2, open: ['this tab'] });

  await fresh({ now: 2, best: 2 });
  await otherTabPlays();
  await game.save(KEY, withOther);
  await game.tap('2 Players');
  check('a mode button in a tab with no match of its own leaves the other tab\'s match alone', await seen(), { now: 2, best: 2, open: ['other tab'] });

  await fresh({ now: 2, best: 2 });
  await game.press(3);
  await game.flick();
  await eventually('this tab\'s own flick lists its match as open', seen, { now: 2, best: 2, open: ['this tab'] });
  await game.tap('2 Players');
  check('and leaving it by switching mode is a loss at once', await seen(), { now: 0, best: 2, open: [] });

  await fresh({ now: 2, best: 2 });
  await game.press(3);
  await otherTabPlays();
  await game.save(KEY, withOther);
  await game.flick();
  await eventually('two tabs can each have a match in play', seen, { now: 2, best: 2, open: ['other tab', 'this tab'] });
  await game.tap('2 Players');
  check('leaving this tab\'s match is a loss at once, and the other tab\'s match stays open', await seen(), { now: 0, best: 2, open: ['other tab'] });

  await fresh({ now: 2, best: 2 });
  await game.press(3);
  await game.flick();
  await eventually('(this tab\'s match is open)', seen, { now: 2, best: 2, open: ['this tab'] });
  await game.load();
  await eventually('reloading this tab mid-match is a loss', seen, { now: 0, best: 2, open: [] });

  await fresh({ now: 2, best: 2 });
  await otherTabPlays();
  await game.save(KEY, withOther);
  await game.load(); // the page reload drops the lock: the other tab closed mid-match
  await eventually('a match whose tab closed is a loss on the next page load', seen, { now: 0, best: 2, open: [] });

  await fresh({ now: 2, best: 2 });
  await game.save(KEY, { now: 2, best: 2, open: true }); // how the version before this one saved a match in play
  await game.load();
  await eventually('a streak saved as open by the earlier version is settled as one left match', seen, { now: 0, best: 2, open: [] });

  check('no console warnings or errors', b.warnings, []);
  done();
} catch (e) {
  done(e);
} finally {
  b.close();
}
