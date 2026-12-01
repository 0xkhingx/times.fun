# times.fun

Small Nigerian childhood games that run in the browser, built for phones on limited data. No accounts, no server: everything a player has is saved in their own browser.

Live: https://timesfun.vercel.app. The first game is **Biro Fight**: flick your pen across a desk and knock the other pen off.

This repository is also a small **software factory**: a ticket goes in, and an agent builds it, checks it, gets it reviewed and hands back a pull request for a person to merge. The second half of this file explains how that works and how to run it yourself.

## Run the site

You need [Node.js](https://nodejs.org) 22 or newer. Nothing else: no database, no API keys, no `.env` file.

```
git clone https://github.com/0xkhingx/times.fun.git
cd times.fun
npm ci
npm run dev
```

Open http://localhost:5195/biro-fight.

- **Port 5195 already in use?** Run `npx next dev -p 5196` (or any free port) instead and open that port.
- **`git status` shows `AGENTS.md` changed after `npm run dev`.** That is Next.js, not you: its dev server appends a block of its own to that file. Undo it with `git checkout AGENTS.md` before you commit.
- `.env.example` lists optional settings: the site's public address, a contact link, and Firebase keys for two multiplayer games that are not built yet. Nothing reads the Firebase keys today. The site runs with no `.env` file at all.

## Check your work

These four are what CI runs on every pull request, and all four must pass:

```
npm test           # unit tests (Vitest)
npm run typecheck  # tsc --noEmit
npm run lint       # eslint
npm run build      # next build
```

If you changed anything a player sees or does, or anything saved in the browser, also check it in a real browser at phone size. There is a skill for that in `.claude/skills/browser-check/`. Its `SKILL.md` has the full steps; in short, you start a dev server on port 5196, write a short check script that uses the helpers in `browser.mjs`, and run it with Node. It needs Google Chrome. On Windows it looks in `C:\Program Files\Google\Chrome\Application`; if your Chrome is anywhere else, or you are not on Windows, set `CHROME_PATH` (for example `CHROME_PATH=google-chrome` on Linux).

## Where things are

| Path | What it holds |
| --- | --- |
| `app/<game>/logic.ts` | The game's rules as pure functions, with `logic.test.ts` beside it |
| `app/<game>/engine.ts`, `*.tsx` | Canvas, input, browser APIs |
| `lib/site.ts` | Site name, addresses, the list of games and which are switched on |
| `AGENTS.md` | The project's rules and its quality gate. Agents and reviewers read this |
| `.pr_agent.toml` | What the Qodo reviewer is told about this project |
| `.claude/skills/browser-check/` | The real-browser check, as a reusable skill |
| `scripts/factory.ps1` | The factory's trigger (Windows) |
| `scripts/monitor.mjs`, `.github/workflows/monitor.yml` | A scheduled check of the live site |
| `.github/workflows/ci.yml` | The four checks above, on every pull request |

## How the factory works

```mermaid
flowchart LR
  T["Ticket<br/>(GitHub issue with<br/>acceptance criteria)"] --> L["Label:<br/>ready-for-agent"]
  L --> F["Scheduled task<br/>starts the agent"]
  F --> B["Build on<br/>factory/issue-N"]
  B --> C["Checks +<br/>browser check"]
  C --> P["Pull request"]
  P --> R["CI + Qodo review"]
  R --> G{"Quality gate<br/>(AGENTS.md)"}
  G -- "findings to fix" --> B
  G -- "met, or stuck" --> H["A person reads<br/>the report and merges"]
  H --> D["Deploy"] --> M["Monitor checks<br/>the live site"]
```

1. **A ticket.** A GitHub issue with acceptance criteria that can each be checked.
2. **A label.** You add `ready-for-agent`. Only issues written by the GitHub account that is logged in on the factory PC are ever built, because the ticket text becomes the agent's instructions and this repository is public.
3. **The trigger.** A scheduled task runs `scripts/factory.ps1` every 10 minutes. It takes one labelled ticket, swaps the label to `agent-working`, makes a fresh working copy on `factory/issue-N`, runs `npm ci`, and starts Claude Code without a person present.
4. **The build.** The agent reads the ticket and `AGENTS.md`, implements, and runs the checks. It gets three attempts.
5. **The pull request.** It lists every acceptance criterion with how it was verified, and what was not verified.
6. **Review.** CI runs the four checks on a clean machine. Qodo reviews the change against the ticket.
7. **The quality gate** (in `AGENTS.md`). Every valid High or Medium finding is fixed. A finding the agent disagrees with gets evidence and waits for the owner. Low findings are listed. The review must cover the last commit. Two rounds at most.
8. **A person decides.** The agent reports on the ticket and stops. It is never allowed to merge. If it got stuck it says where and labels the ticket `needs-human`.
9. **After the merge.** Vercel deploys `main`, and a scheduled workflow opens the live site in a real browser, starts a match and flicks a biro. If that fails it opens an issue labelled `monitor-alert`.

## Run the factory yourself

The site runs anywhere. The factory's trigger is a Windows PowerShell script, because that is the machine it was built on. What it needs:

| Needs | Why | How to check |
| --- | --- | --- |
| Windows 10 or 11 with PowerShell 5.1 | The trigger uses Task Scheduler | `$PSVersionTable.PSVersion` |
| PowerShell allowed to run local scripts | The trigger is a `.ps1` file | `Get-ExecutionPolicy` says `RemoteSigned`, `Unrestricted` or `Bypass`. If not: `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` |
| [Git](https://git-scm.com) and [Node.js](https://nodejs.org) 22+ | Working copies and the checks | `git --version`, `node --version` |
| [GitHub CLI](https://cli.github.com), logged in with write access to your copy of this repo | Reads tickets, opens pull requests | `gh auth status` |
| [Claude Code](https://claude.com/claude-code), logged in, with `claude` on your PATH | The agent that does the building | `claude --version` |
| The [Qodo](https://www.qodo.ai) GitHub app installed on your copy of the repo | The review step | It is listed at https://github.com/settings/installations with your repo selected. The real proof comes later: a "Code Review by Qodo" comment on a pull request |
| Google Chrome | The browser check | It is installed in `C:\Program Files\Google\Chrome\Application`, or `CHROME_PATH` points at it |

First you need your own copy of the repository: fork it on GitHub, and in the fork's Settings turn **Issues** on (forks have them off by default). Keep the default branch named `main`.

Then, in a **separate clone** of your fork kept only for the factory (it makes its working copies inside that folder, so do not use the folder you work in). Leave this clone on `main`; the script updates it before every run.

```
git clone https://github.com/<you>/times.fun.git times.fun-factory
cd times.fun-factory
gh label create ready-for-agent --description "The factory may build this ticket"
gh label create agent-working --description "The factory is building this ticket"
gh label create needs-human --description "The factory got stuck"
.\scripts\factory.ps1 -Install
```

That registers a scheduled task named `times.fun factory`. To use it: write an issue with acceptance criteria and add the label `ready-for-agent`. Within 10 minutes the label changes to `agent-working`. A small ticket takes 10 to 20 minutes to become a pull request and a report on the ticket; a run is stopped at 40 minutes.

- Run one pass by hand, without waiting for the schedule: `.\scripts\factory.ps1`
- Remove the scheduled task: `.\scripts\factory.ps1 -Remove`
- Logs: `.factory\logs\` inside the factory clone

### Things that only hold on the machine it was built on

- **It only runs while the PC is on and you are logged in.** A sleeping PC builds nothing; a missed run starts when it wakes.
- **It uses your own logins.** The agent runs as you, with your GitHub and Claude sessions. The script blocks the obvious dangerous commands (merging, force-pushing, changing repo settings), but that is not a hard wall. The real protection is that it only builds tickets you wrote yourself.
- **Memory and disk.** A run needs roughly 2 GB of free memory (the agent, a dev server and Chrome for the browser check; an estimate, not measured) and installs the project's dependencies afresh for each ticket, about 3 minutes and a few hundred megabytes, removed after a run that reported back.
- **Network.** If the PC is offline when the task fires, that run does nothing and says nothing; the next one tries again.
- **Not on Windows?** `.github/workflows/factory.yml` is the same idea as a GitHub Action triggered by the label. It needs an `ANTHROPIC_API_KEY` repository secret and is switched off in this repository, so it has never been run end to end.

## Optional: review before you commit

With the [Qodo CLI](https://docs.qodo.ai/agentic-toolbox/cli) installed and logged in, you can have uncommitted changes reviewed against their ticket:

```
qodo review --ticket https://github.com/<you>/times.fun/issues/<n>
```

## Credits

Photo credits and licences are on the site's About page and in `lib/site.ts`.
