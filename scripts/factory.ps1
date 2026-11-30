# The factory's local trigger. Windows Task Scheduler runs this every 10 minutes (see -Install).
# It takes one of your own open issues labelled "ready-for-agent" and has Claude Code build it
# on its own branch and open a PR. It never merges. Logs are in .factory\logs.
#
#   scripts\factory.ps1            run once now
#   scripts\factory.ps1 -Install   register the scheduled task
#   scripts\factory.ps1 -Remove    remove it
param([switch]$Install, [switch]$Remove, [int]$MaxTurns = 80, [int]$TimeoutMinutes = 40)

$task = 'times.fun factory'
if ($Remove) { Unregister-ScheduledTask -TaskName $task -Confirm:$false; return }
if ($Install) {
  # conhost --headless keeps a console window from flashing up every 10 minutes
  $action = New-ScheduledTaskAction -Execute 'conhost.exe' -Argument "--headless powershell.exe -NoProfile -File `"$PSCommandPath`""
  $trigger = New-ScheduledTaskTrigger -Once -At (Get-Date) -RepetitionInterval (New-TimeSpan -Minutes 10)
  $settings = New-ScheduledTaskSettingsSet -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Hours 1) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
  Register-ScheduledTask -TaskName $task -Action $action -Trigger $trigger -Settings $settings -Force | Out-Null
  "Registered '$task': every 10 minutes while you are logged in."
  return
}

$root = Split-Path $PSScriptRoot -Parent
Set-Location $root
$state = Join-Path $root '.factory'
New-Item -ItemType Directory -Force (Join-Path $state 'logs') | Out-Null

git pull --ff-only --quiet   # keep this script current
git fetch origin --quiet

# Only issues you wrote: the ticket text becomes the agent's instructions, and the repo is public.
$n = gh issue list --label ready-for-agent --author '@me' --state open --limit 1 --json number --jq '.[0].number'
if (-not $n) { return }

$log = Join-Path $state "logs\issue-$n-$(Get-Date -Format yyyyMMdd-HHmmss).log"
function Stop-ForHelp($why) {
  gh issue comment $n --body "The factory stopped on this ticket and needs you. $why Log on the factory PC: ``$log``" | Out-Null
  gh issue edit $n --add-label needs-human --remove-label agent-working | Out-Null
}

# Take the ticket, so the next tick does not start it again.
gh issue edit $n --add-label agent-working --remove-label ready-for-agent | Out-Null

$branch = "factory/issue-$n"
$work = Join-Path $state "issue-$n"
if (Test-Path $work) { git worktree remove --force $work }
git worktree add --quiet -B $branch $work origin/main
if ($LASTEXITCODE) { Stop-ForHelp 'Could not create a working copy.'; return }
Set-Location $work
npm ci --silent
if ($LASTEXITCODE) { Stop-ForHelp '`npm ci` failed.'; return }

$prompt = Join-Path $state "prompt-$n.txt"
@"
You are the factory for this repository. Build ticket #$n and open a pull request. Never merge anything and never push to main. Work only inside the current directory.

1. Read AGENTS.md and follow its rules. Read the ticket with: gh issue view $n. The ticket says what to deliver; AGENTS.md says how to work.
2. If the ticket has no acceptance criteria, or you cannot tell what done means, do not guess: go to "Stop for help".
3. You are already on the branch $branch. Implement only what the ticket asks.
4. Run every command under "Verify before opening a PR" in AGENTS.md. Then check each acceptance criterion one by one, including one edge or failure case. You get 3 attempts to make the checks pass. After the third failure, go to "Stop for help".
5. Commit, push the branch, and open a PR with gh pr create. The description must start with "Closes #$n", then list every acceptance criterion as a checkbox, ticked only if you verified it, with how you verified it. Say plainly what you did not verify.
6. Wait for the Qodo review: check gh pr view --json comments every 60 seconds for up to 8 minutes for a comment titled "Code Review by Qodo". For each finding, read the code and decide whether it is real. Fix the real ones, rerun the checks from step 4, push, and reply on the PR saying what you fixed and what you declined and why. Do this once. If no review arrives, say so on the PR.
7. Comment on the ticket with: the PR link, the checks you ran and their results, the Qodo findings and what you did about each, how many attempts you needed, and anything that still needs a human. Then run: gh issue edit $n --remove-label agent-working

Stop for help: push whatever you have to the branch, comment on the ticket explaining exactly where you got stuck and what you tried, run: gh issue edit $n --add-label needs-human --remove-label agent-working, and end.
"@ | Set-Content -Encoding ascii $prompt

$tools = 'Read,Edit,Write,Glob,Grep,Bash(git:*),Bash(gh:*),Bash(npm:*),Bash(npx:*),Bash(node:*),Bash(sleep:*)'
$never = 'Bash(gh pr merge:*),Bash(gh repo:*),Bash(gh secret:*),Bash(gh auth:*),Bash(gh api:*),Bash(git push --force:*),Bash(git push -f:*)'
# npm installs claude as a .cmd shim, which Start-Process cannot run directly; go through cmd.exe.
try {
  $p = Start-Process cmd.exe -ArgumentList "/d /c claude -p --max-turns $MaxTurns --allowedTools `"$tools`" --disallowedTools `"$never`"" `
    -RedirectStandardInput $prompt -RedirectStandardOutput $log -RedirectStandardError "$log.err" -NoNewWindow -PassThru -ErrorAction Stop
} catch {
  Stop-ForHelp "Claude Code could not be started: $($_.Exception.Message)"
  return
}
if (-not $p.WaitForExit($TimeoutMinutes * 60000)) {
  taskkill /PID $p.Id /T /F | Out-Null
  Stop-ForHelp "It ran past $TimeoutMinutes minutes and was stopped."
  return
}
if (-not (gh pr list --head $branch --state all --json number --jq '.[0].number')) { Stop-ForHelp 'The agent finished without opening a PR.' }
