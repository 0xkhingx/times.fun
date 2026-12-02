---
name: browser-check
description: Check a change to a times.fun game in a real browser at phone size (360x640), one PASS or FAIL line per acceptance criterion with the value actually observed. Use after changing anything a player can see or do in a game, or anything saved in the browser, and before ticking an acceptance criterion that unit tests cannot prove. Not for docs-only or logic-only changes.
---

# Browser check

Unit tests prove the rules in `logic.ts`. They do not prove the game does the right thing when a real pointer flicks a real biro, a page reloads, or a second tab opens. This skill proves that, and leaves evidence.

## Inputs you need before starting

1. The acceptance criteria to check (from the ticket). Each one must be something you can observe from the page: text on screen, saved state, a console warning, what a button passes on.
2. The branch with the change checked out, with `npm ci` done.

If a criterion cannot be observed from the page (for example "feels smooth"), do not invent a check. List it as **not verified** and say why.

## What this cannot check

- **Winning a match.** A win depends on the physics and cannot be scripted reliably. Do not try: two earlier runs spent their whole time on it and never finished. To reach the end card, lose on purpose with `game.loseMatch()`. A criterion that needs a win is covered by the unit tests in `logic.test.ts`; report it as "unit tests only, not seen in the browser".
- **How something feels.** Speed, smoothness, whether a message reads well.

## Steps

0. **Check `AGENTS.md` is clean first:** `git diff --quiet AGENTS.md` must succeed. `next dev` appends a block to that file and step 6 restores it, which would also throw away any edit of yours. If it has uncommitted changes, commit them or stop and ask.

1. **Start a dev server on port 5196.** Not 5195: that is the normal dev port and may already be in use.

   ```
   npx next dev -p 5196
   ```

   Run it in the background and wait until `http://localhost:5196/biro-fight` answers 200.

2. **Write one check script** at `.factory/checks/<ticket-or-branch>.mjs` (the folder is ignored by git). Import the helpers from this skill:

   ```js
   import { open, checklist, biro } from '../../.claude/skills/browser-check/browser.mjs';

   const b = await open();
   const game = biro(b, 'http://localhost:5196');
   const { check, eventually, done } = checklist();
   try {
     await game.load();
     await game.save('biro-fight-streak', { now: 3, best: 5 });
     await game.load();
     check('reload without flicking keeps the streak', await game.saved('biro-fight-streak'), { now: 3, best: 5 });
     done();
   } catch (e) {
     done(e);
   } finally {
     b.close();
   }
   ```

   One `check(name, observed, expected)` per acceptance criterion, named in the ticket's words. For a value that changes just after a reload or after a tab closes (saved state is settled a moment after the page loads), use `await eventually(name, () => game.saved(key), expected)` instead: a single read straight after `load()` can be too early and report a failure that is not one. Read `browser.mjs` for the full list of helpers: `press`, `flick`, `loseMatch`, `tap`, `save`, `saved`, `status`, `secondTab`, `beforeLoad`, `warnings`, `screenshot`, `ev`.

3. **Cover the three cases that have already bitten this project,** whenever the change touches saved state:
   - a reload in the middle of the action
   - the game open in a second tab (`b.secondTab(url)`), AGENTS.md rule 6
   - browser storage blocked, AGENTS.md rule 5: call `b.beforeLoad("Storage.prototype.setItem = () => { throw new DOMException('blocked', 'SecurityError'); };")`, reload, then confirm the game still plays and `b.warnings` holds the warning

4. **Run it** and keep the output.

   ```
   node .factory/checks/<name>.mjs
   ```

   Run one check script at a time, in the foreground, and wait for it to end. It is stopped after 4 minutes; a script that needs longer is trying to do too much. Only the dev server runs in the background. Do not report, and do not end your turn, until you have read the script's full output: in an unattended run, ending your turn ends the session and the check is lost.

   Exit code 0 means every check passed. If it did not, the last screen is saved to `.factory/checks/failed.png` when the script calls `close()` or runs out of time: look at it before guessing. Take a screenshot with `b.screenshot('.factory/checks/<name>.png')` at the moment that best shows the change.

5. **Prove the check can fail.** For at least one criterion, confirm the check fails without the change (run it against `main`, or flip the expected value once and put it back). A check that cannot fail is not evidence.

6. **Clean up.** Stop the dev server. `next dev` appends a block to `AGENTS.md`; undo it with `git checkout AGENTS.md`. Leave no other uncommitted change behind.

7. **Report.** Paste the full PASS/FAIL output into the PR description under the acceptance criteria. Tick a criterion only if its line says PASS. List every criterion you did not check and why.

## Expected result

Every line PASS, exit code 0, and the output in the PR. Anything else means the task is not done.

## Stop and ask

- Chrome does not start (the error names the path; the fix is `CHROME_PATH`).
- The game never becomes ready, or a helper cannot find a button: the page structure changed and `browser.mjs` needs updating. Say which selector failed.
- A check fails and you believe the criterion, not the code, is wrong. Do not edit the expected value to get a pass.
- Port 5196 is already taken.
