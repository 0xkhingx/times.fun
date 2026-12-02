# times.fun

A site of small Nigerian childhood games that run in the browser, built for phones on limited data. Live at https://timesfun.vercel.app. Next.js (App Router) + TypeScript, CSS modules, Matter.js for physics, Vitest for tests.

## Setup

```
npm ci
npm run dev        # http://localhost:5195
```

## Verify before opening a PR

All four must pass:

```
npm test           # Vitest
npm run typecheck  # tsc --noEmit
npm run lint       # eslint
npm run build      # next build
```

Then, if the change touches anything a player sees or does (including how the game responds to touch), or anything saved in the browser, check it in a real browser at 360x640 (a small Android phone) with the `browser-check` skill in `.claude/skills/browser-check/`. Unit tests do not replace this.

## Layout

- `app/<game>/logic.ts`: the game's rules as pure functions. `logic.test.ts` sits beside it.
- `app/<game>/engine.ts` and the `.tsx` component: canvas, input, browser APIs.
- `lib/site.ts`: site name, URLs and the list of games.
- `components/`: pieces shared by more than one game.

## Deploys

`main` deploys to the live site on every push. Do not set `ready: true` on a game in `lib/site.ts`, and do not change the site name anywhere but `lib/site.ts`, unless the task says so. A half-finished game on the homepage is worse than a short list.

## Commits and pull requests

Do not add AI or tool attribution lines (for example `Co-Authored-By` an AI, or "Generated with ...") to commits, PR descriptions or comments. The history should read as the project's own.

## Quality gate: when a task is done

A task is done only when all of this holds. If any of it does not, report the task as **not done** and say what you need.

1. **Checks.** Every command under "Verify before opening a PR" passes on the PR's last commit.
2. **Acceptance criteria.** Each one in the ticket is ticked only with how it was verified. One that was not verified is listed as not verified.
3. **Review findings.** Read every Qodo finding against the code and the ticket, requirement gaps first.
   - **High or Medium, and valid** (Bug, Rule violation or Requirement gap): fix it, rerun the checks, push.
   - **High or Medium, and you believe it is wrong:** do not change code. Reply on the PR with the evidence from the code. The task is not done until the owner agrees.
   - **Low:** leave the code unchanged and list each one for the owner, with one line on whether you think it is worth doing.
4. **The review covers the last commit.** The latest completed Qodo review must name the PR's head commit. A review that was skipped (Qodo says it judged the change trivial) or has not arrived is not a pass: say "not reviewed".
5. **Two rounds, then stop.** After two fix-and-review rounds, if a High or Medium finding is still open or new ones keep appearing, stop and ask for help.

Merging is always the owner's decision.

## Rules

### 1. The Plain English Rule
**Where:** every string a player can read: buttons, statuses, cards, game names, page titles, share text.
**Rule:** write plain English. No Pidgin and no slang. The only exception is the Word of the Day entries and their example sentences, because Nigerian words are that game's subject.
**Why:** the games are Nigerian; the instructions do not need to perform it. Slang in the UI reads as forced, and it shuts out players who never learned it.

### 2. The Real Photos Rule
**Where:** homepage cards and any other picture on the site.
**Rule:** use real, licensed photographs. Do not draw illustrations in code (SVG or canvas art standing in for a photo). Every photo records its author, licence and source in `lib/site.ts` and is credited on `/about`.
**Why:** code-drawn card art was tried and rejected; it looked generic. Recording the source next to the image is what keeps the licence terms met.

### 3. The Rules Are Pure Rule
**Where:** `app/<game>/logic.ts`.
**Rule:** game rules and tuning live in `logic.ts` with no DOM, no canvas, no `localStorage` and no physics engine. Any new rule gets a test in `logic.test.ts`. The engine and component only call into it.
**Why:** a physics game cannot be checked by reading the code. Pure rules are the part an agent and a reviewer can verify without playing a match.

### 4. The Phone Budget Rule
**Where:** dependencies, images, fonts, anything shipped to the browser.
**Rule:** do not add a runtime dependency for something a few lines or the platform can do. Homepage card images are 640x240 WebP. Load a game's engine only on that game's page.
**Why:** players are on phones with paid, metered data. Every extra kilobyte costs them money.

### 5. The No Silent Failure Rule
**Where:** every `catch`, every use of browser storage, and every check and script the factory runs.
**Rule:** a failure in something optional (saving a streak, sharing) must not stop the game, but it must leave a trace: `console.warn` with what failed. An empty `catch` needs a comment saying why nothing is worth logging. The same goes for the factory's own checks: one that fails must say what it saw and keep a picture of the screen. The browser-check helper does that in one place (`.factory/checks/failed.png`); a new check gets it by calling `close()`, and must not hand-write its own. A workflow that runs a check uploads that folder when the check fails.
**Why:** the first reviewed PR swallowed a storage error in an empty `catch`. The streak would have vanished for some players with nothing to explain it.

### 6. The Two Tabs Rule
**Where:** anything saved in the browser: `localStorage`, and any storage added later.
**Rule:** saved state must still be correct with the game open in two tabs at once. A change that reads saved state and then writes it must say, in the PR description, how it behaves when a second tab is open.
**Why:** PR #5 nearly shipped a bug: the saved win streak is shared by every tab, so opening the game in a second tab counted the first tab's match as abandoned. Nothing in this file would have warned the agent or the reviewer.

### 7. The Checked Commands Rule
**Where:** scripts and workflows in `scripts/` and `.github/` that run external commands (`git`, `gh`, `npm`, `claude`).
**Rule:** after any external command whose failure changes what should happen next, check that it succeeded before going on. Decide on purpose what a failure does: stop, skip this run, or ask for help. This does not mean a check after every command, only after the ones the next step depends on.
**Why:** the review of PR #9 (the factory script) found three bugs with one cause: the script ran a command and carried on without checking that it worked. A failed claim on a ticket still started work, a failed `git fetch` built on an old `main`, and a crashed agent left its ticket marked in progress.
