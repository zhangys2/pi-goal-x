<div align="center">
  <img src="pi-goal-x.png" alt="pi-goal-x logo" width="560">
</div>

<div align="center">
  <a href="https://pi.dev/packages?type=extension" target="_blank" rel="noopener noreferrer">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="assets/badge-dark.svg">
      <img src="assets/badge-light.svg" alt="TOP 0.2% of Pi coding agent extensions: #5 of 3,477 by downloads · Oct 27, 2026 (best recorded rank)" width="480">
    </picture>
  </a>
</div>

# pi-goal-x

Adds the `/gx` command tree to [pi](https://pi.dev). The agent helps you define a goal and plan, continues working on it automatically, and submits the result to an optional independent completion auditor.

The extension saves goal objectives, tasks, and progress across sessions. You can pause, resume, revise, or switch goals as your work changes.

## Install

```bash
pi install npm:pi-goal-x
```

## Create a goal

```text
/gx Add CSV export to the reports page, with documentation and tests.
```

The agent discusses the goal with you, asks focused questions where needed, and proposes an objective, task plan, and completion requirements. You review the proposal and choose whether to use the completion auditor. Once you confirm, the agent starts working and continues automatically while the goal is active.

You can specify completion requirements, such as passing the test suite or producing a report with every required section. The agent tracks tasks and subtasks, records evidence, and works toward those requirements. If it gets blocked and needs your input, you can resolve the issue and resume.

If you already have a complete objective, use `/gx direct <objective>` to create the goal and start immediately without drafting.

### Project setup check

goal-x never adds Pi configuration to a repository on its own. When a goal is created in a git repository, it reports any existing `.pi/settings.json` subagent settings and `.pi/agents/*.md` files. It also checks whether its runtime state (`.pi/goals/`, `.pi/.goals-pool-snapshot.json`, `.pi-subagents/`) is git-ignored. Untracked runtime state blocks subagent worktree isolation, which needs a clean working tree. It also clutters `git status`, and cleanup commands such as `git clean` can delete the active goal. If rules are missing, goal-x explains this and asks where to add them: `.git/info/exclude` (this machine only), `.gitignore` (shared), or nowhere. It asks once per repository per session. Without a UI, it only reports.

While a goal is active, the first command that would commit everything (`git add -A`, `git commit -a`) is blocked when it would include paths that were already modified or untracked when the goal started. The block names those paths so the agent asks you what to do with your own work. After you answer, the next run may proceed; commits that name their own paths are never blocked.

While a goal is active, `subagent` launches that run an implementation `worker` (or its aliases) default to `worktree: true` when the working tree is clean, so parallel workers do not share the parent's worktree. This needs no project files. An explicit `worktree` value is always kept. Their patches land through [worker patch integration](#integrating-worker-patches).

Background (async) worker runs keep their worktree only with pi-subagents 0.69.0 or later. On older versions the child runs in the parent repo, so its edits and commits land in your main checkout ([pi-subagents#2316](https://github.com/nicobailon/pi-subagents/issues/2316)).

## Goal types

| Type | Behaviour | Example uses |
| --- | --- | --- |
| **Regular** — `/gx` | An outcome to achieve, with the agent choosing and adapting the plan. | Features, debugging, research, and documentation. |
| **Sisyphus** — `/gx sisyphus` | An ordered plan that the agent follows one step at a time. | Migrations, staged refactors, and release procedures. |

For an ordered goal, you can provide the steps or define them with the agent:

```text
/gx sisyphus Migrate authentication in this order:
1. Add the new token validator.
2. Update login and session refresh to use it.
3. Remove the old validator.
4. Run the authentication tests.
```

Use `/gx sisyphus direct <objective>` to start an ordered goal without drafting.

## Tasks and subtasks

The agent can divide a goal into tasks and subtasks, each describing part of the work required to complete it. During guided goal creation, you review the proposed plan before work begins.

For example, a CSV export goal could have this task plan:

```text
Add CSV export to reports
├─ Review the report data and active filters
├─ Implement CSV export
│  ├─ Generate the CSV from filtered results
│  └─ Add a download button
├─ Test the export
└─ Document how to use it
```

As work progresses, the agent marks the current task, records completed work, and explains any skipped tasks. The dashboard shows what is done and what remains, including progress within subtasks. Task progress is saved when you pause and remains available in later sessions.

Tasks can also have their own completion requirements—for example, “The download contains only rows matching the active filters.” The agent records evidence against those requirements, and the completion auditor uses that evidence when reviewing the overall result.

### Code-task coordination

Tasks marked `code_change: true` are treated as code work for shared-worktree coordination and reporting. A code task cannot start while another shared-worktree code task is still open, because their changes would be difficult to separate. Tasks handled by isolated workers are the exception and may run in parallel (see [Integrating worker patches](#integrating-worker-patches)).

### Checks goal-x runs itself

A task can name the commands that prove it is done. goal-x runs them when the task is completed, and the task stays pending until they pass:

```json
{ "id": "export", "title": "Implement CSV export", "code_change": true,
  "checks": [{ "command": "npm", "args": ["test", "--", "export"] }, { "command": "npm", "args": ["run", "lint"] }] }
```

Checks run in the project directory, in order, and stop at the first failure. There is no shell, so pipes, globs, `&&` and `$VARS` do not work; use `{ "command": "bash", "args": ["-lc", "…"] }` when you need one. Each check times out after 600 seconds unless `timeout_seconds` says otherwise (at most 3600). On Windows, `npm`, `npx` and other `.cmd` tools work.

A failure keeps the task pending and shows the failing command, its exit code, and the end of its output. A pass is stored with the task and provided to the completion auditor as a recorded check result. Both outcomes appear in the activity feed and the goal report.

### Integrating worker patches

An implementation worker in its own worktree hands back a patch (the `patch.path` in its pi-subagents handoff manifest). Land it with:

```text
update_goal_task({ task_id: "api", status: "integrate", patch_path: "<patch>", commit_message: "Add export API" })
```

goal-x applies the patch on top of the current branch with a three-way merge, so a patch made on an older base lands the way a rebase would. It then runs the task's checks and commits. If the patch conflicts, a check fails, or a commit hook rejects the commit, goal-x restores exactly the files the patch touched and explains what went wrong. The branch is left as it was. Integration needs a started task, an attached branch, and a clean working tree (goal and subagent runtime state excepted).

Mark tasks done by isolated workers `isolated: true`. Their changes arrive only through integration, so two isolated tasks may run at once. An isolated task cannot be completed before something is integrated; skip it with a reason if no change is needed. Completing it runs its checks again, because other tasks may have landed since.

Use `/gx tweak <change>` to discuss revisions to the goal and its plan. Task tracking, completion requirements, and subtask depth are configurable in `/gx settings`.

## Goal report

Each goal keeps one Markdown report under `.pi/goals/reports/`, rewritten once per turn that changes the goal. It holds the plan as a Mermaid DAG, the same graph again coloured by current status, a task table with timings and attempt counts, audit history and completion evidence quoted as claims rather than re-run, every block, pause and wait with how long it lasted, subagent artifacts observed during the goal, a timeline, and recommendations derived from that data — overlapping code tasks, changes outside a task's declared scope, a wait that expired, or a completion that names no verification command.

Run `/gx report` to write it immediately and see its path. Set `disableGoalReport: true` to turn it off. The report is derived state: deleting it loses nothing, and it is never added to the model's prompt. Per-task tokens and cost are not recorded yet, so the table reports time only.

## Completion auditor

When enabled, a separate agent reviews the work before the goal is accepted as complete. It checks the objective, tasks, recorded evidence, completion requirements, and workspace.

If the auditor approves, the goal is archived as complete. If it identifies unmet requirements, the goal remains open with feedback describing the work still needed. You can choose the auditor model in `/gx settings` and toggle auditing for the focused goal with `Ctrl+Shift+A`.

If the work spans more than the project directory, such as a second repository, or is verified somewhere the auditor cannot run commands directly, such as WSL, tell the auditor in the settings file. `auditorWorkspaces` lists extra directories it may inspect, and `auditorEnvironment` describes how to run verification:

```json
{
  "auditorWorkspaces": ["C:/Users/me/repos/second-repo"],
  "auditorEnvironment": "Builds and tests run in WSL: wsl -e bash -lc 'cd /mnt/c/Users/me/repos/project && ctest --test-dir build'"
}
```

The auditor treats both as guidance for where to look, never as evidence.

### Evidence pre-check (experimental, log-only)

When the auditor starts, goal-x can also ask [TypeSafe](https://docs.typesafe.ai)'s Jev model, for each complete task with a completion requirement, whether the task's recorded evidence says the requirement was met. The answer is written to the goal ledger (`.pi/goals/goal_events.jsonl`) as a `precheck_result` event next to the auditor's verdict. It never changes the outcome and is not shown in the conversation. The aim is to learn whether it would reliably catch completion claims made before any evidence was recorded, so a later release can reject those without starting an audit.

It is off by default. Turn it on with `precheck enabled` in `/gx settings`, and set `TYPESAFE_API_KEY` in the environment; the key is never read from a settings file. Enabling it sends the objective, task titles, requirements, evidence, and completion summary to `api.typesafe.ai`. `precheck.model` (default `jev-1.13.0`) and `precheck.rejectBelow` (default `0.15`) can be changed in the settings file.

## Progress and goal controls

The dashboard above the editor shows the goal's status, task progress, current task, elapsed time, and token usage. Press `Ctrl+Shift+T` to expand it for the full task tree, completion requirements, evidence, and recent activity. Audit progress and results appear there too.

A project can have several open goals, with one focused goal per session. Switch with `/gx focus`, pause with `/gx pause`, or use `/gx tweak` to discuss changes to the current goal. Pressing `Esc` during active work also pauses the goal; in the expanded dashboard, it collapses the view.

## Commands

| Command | What it does |
| --- | --- |
| `/gx [idea]` | Discuss, plan, and confirm a regular goal. |
| `/gx sisyphus [idea]` | Discuss, plan, and confirm an ordered goal. |
| `/gx direct <objective>` | Create and start a regular goal immediately. |
| `/gx sisyphus direct <objective>` | Create and start an ordered goal immediately. |
| `/gx tweak <change>` | Revise the current goal with the agent. |
| `/gx pause` | Pause work on the focused goal. |
| `/gx resume [text]` | Resume a paused or blocked goal. Any text is sent to the agent. |
| `/gx clear` | Archive the focused goal after confirmation. |
| `/gx cancel` | Cancel an unconfirmed draft. |
| `/gx list` | List open goals. |
| `/gx list recovery` | Show read-only lifecycle recovery information. |
| `/gx status [verbose|health]` | Show the focused goal and optional diagnostics. |
| `/gx refresh` | Reload saved goals and settings. |
| `/gx recovery [repair]` | Check storage integrity; repair after confirmation. |
| `/gx focus` | Choose an open goal to work on. |
| `/gx unfocus` | Leave the current goal open without focusing on it. |
| `/gx settings [controls]` | Configure goal behaviour, auditor, and command controls. |
| `/gx report` | Write the focused goal report immediately. |
| `/gx onboarding` | Reopen the getting-started walkthrough. |
| `/loop <interval> [deadline] [prompt]` | Repeat a prompt on an interval until `/loop stop`. |

When a draft objective matches a valid subcommand form, prefix it with `--`, for example `/gx -- status page redesign`.

`/loop` needs no goal. `/loop 5m check the deploy` asks that every five minutes, `/loop 30s --until 10m` adds a deadline, and `/loop 5m` on its own repeats your last message. The next run is timed from the moment the agent finishes the previous one, so runs never overlap.

For troubleshooting, use `/gx status verbose` for more detail, `/gx status health` or `/gx recovery` to check for problems, and `/gx refresh` to reload saved goals and settings after external changes. `/gx recovery repair` offers repairs after confirmation.

## Settings

Open `/gx settings` to change these options. You can save defaults for all projects, override them for the current project, or remove an override to use the inherited value.

| Setting | What it controls |
| --- | --- |
| Explicit execution contracts (`strictExecutionContract`) | Opt-in ready/wait protocol with one missing-decision repair, then pause. Defaults to `false`: successful executions continue automatically. |
| Autonomous run allowance (`maxAutonomousRuns`) | Positive whole number of extension-started runs per creation or `/gx resume` period. **Unset means unlimited; zero disables automatic continuation.** Settings edits change the limit without resetting usage. |
| Autonomous runs line (`showAutonomousRuns`) | Controls the `Autonomous runs: N/limit` line that appears for a finite allowance. Defaults to `true`. |
| Idle turns (`maxIdleTurns`) | Pause after this many automatic turns in a row with no tool call. Defaults to `4`; `0` turns it off. |
| Task tracking (`disableTasks`) | Turn task lists on or off. Set to `true` to disable them. |
| Subtask depth (`subtaskDepth`) | Limit how many levels of subtasks the agent can create. |
| Completion requirements (`disableContracts`) | Turn explicit goal and task completion requirements on or off. Set to `true` to disable them. |
| Unfocused reminder (`hideUnfocusedPrompt`) | When a session has no focused goal but open goals exist in the selected pool, the agent receives a `[PI GOAL UNFOCUSED]` reminder on every request. Set to `true` to stop that reminder. Defaults to `false`. This is independent of `hideUnfocusedBanner`, which hides only the unfocused widget and status hint. Neither setting selects or resumes a goal; the separate `autoSelectSingleGoal` setting still applies. |
| Auditor disabled | Turn off independent completion review. |
| Auditor provider, model, and thinking level | Choose which model reviews completed work and its reasoning effort. |
| Auditor workspaces and environment (`auditorWorkspaces`, `auditorEnvironment`) | Point the auditor at extra directories and explain how to run verification. Set in the settings file. |
| Evidence pre-check (`precheck`) | Experimental, log-only [evidence pre-check](#evidence-pre-check-experimental-log-only). Off by default; needs `TYPESAFE_API_KEY`. |


### Automatic continuation and optional execution contracts

Active goals continue automatically after successful executions, including reasoning-only responses and final-task verification. No tool call, task update, scheduling declaration, or cooldown is required. Unproductive loops remain possible; optional run limits and token budgets still apply.

Enable `strictExecutionContract: true` in `/gx settings` or your global/project settings to require explicit ready/wait decisions. In that mode, a missing decision permits one repair prompt within the remaining allowance, then pauses. This is a user preference; agents should not enable it merely to continue.

When a goal blocks, you are notified immediately with why it stopped, what the agent already tried, and what you can do about it, followed by `/gx resume`, `/gx tweak` and `/gx clear`. The same details appear in the dashboard, and a blocked goal is restated when a session starts, so it cannot go unnoticed. Blocking therefore requires the agent to supply `suggested_action` addressed to you.

A new wait must say what it depends on. `depends_on: "producer"` is an external condition that resolves on its own, such as a remote build. `depends_on: "user"` is rejected: anything only you can do, such as installing a tool, supplying credentials, or making a decision, is a blocker, so the goal is blocked and asks you instead of parking itself until a deadline.

Waits are announced when declared, and one lasting longer than 30 minutes reminds you every 30 minutes with the time left and any remaining checks. The reminders only notify: no model turn runs and no autonomous allowance is spent. If the deadline passes without the expected signal, the goal pauses with the reason and the next step.

Set an appropriate allowance in `/gx settings`, or in `.pi/pi-goal-x-settings.json`:

```json
{ "maxAutonomousRuns": 20 }
```

Agents may edit this setting. Changing it does not replenish consumed runs; explicit `/gx resume` renews the period and continues now, including from a waiting goal. No configured allowance is required unless the effective limit is zero, which disables resume. Tool calls within a run are not separate runs. Existing token budgets still apply.

Explicit `ready` is optional in default mode. New `wait` declarations require strict mode; otherwise they return a non-terminating error. Previously saved waits retain their deadline, checks, and repair rules when upgrading or disabling strict mode, and may be re-declared with the same identity. Mode changes never resume a paused goal or renew consumed runs.

```js
update_goal({ continuation: { kind: "ready", next_action: "Verify the build artifacts" } })
update_goal({ continuation: {
  kind: "wait", depends_on: "producer", reason: "Await the remote build",
  deadline: "2026-09-15T12:00:00Z",
  polling: { interval_seconds: 60, max_checks: 3 }
} })
```

Use a future deadline appropriate to the task. Omit `polling` for an event-only wait. Successful declarations terminate the execution segment. On a scheduled check, reuse the returned `wait_id` and original deadline, omitting `polling`; remaining checks cannot be reset. A ready decision ends the wait. Time spent waiting is not active execution time.

The dashboard, `/gx status`, and `get_goal` show scheduling state, timing, checks, and allowance consumption. Expired waits and exhausted checks or allowance pause without another model call. Waits survive reopening the same session, without replaying missed checks; Pi must remain open for timers to execute. Another session requires explicit resume to take ownership. An ambiguous interrupted dispatch requires resume instead of automatic replay.

### Background producer integration

Budget-controlled producers emit a scheduler signal instead of starting their own model turn:

```js
pi.events.emit("pi-goal:wake", { goalId, waitToken });
```

`waitToken` is returned in the wait declaration's tool-result details. Register it before the producer completes, or retain the completion until registration (for example, observe the `update_goal` tool result in the host adapter). The token changes after consumption and re-declaration. A matching signal received before agent settlement is retained; duplicate, stale and wrong-goal tokens are ignored. A signal and timer can claim only one wake.

Existing producers that directly send `triggerTurn`/`followUp` messages still run as ordinary host work and supersede old pending decisions. Those independently started turns are **outside this extension's allowance**; use `pi-goal:wake` to put them through its spending gate. The allowance also does not limit Pi's own within-run tool loop or native retries. It bounds the goal extension's kickoff, continuation, check, signal, repair and recovery dispatches.

## Observability

For troubleshooting long-running goals, set `PI_GOAL_X_OBSERVABILITY=1` before
starting Pi. The extension then appends privacy-conscious JSONL events for
continuation scheduling, retries, focus changes, and auditor decisions to
`.pi/goals/debug/observability.jsonl`. Objectives, prompts, tool arguments, and
model output are intentionally excluded; telemetry failures never affect goal
execution.

## License

MIT
