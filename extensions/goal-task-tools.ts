/**
 * The `set_goal_tasks` and `update_goal_task` tools. Tree conversion and
 * merging live in goal-task-tree.ts.
 */

import { defineTool, type AgentToolResult, type ExtensionContext } from "@earendil-works/pi-coding-agent";

import type { GoalTaskUpdateSpec } from "./goal-service.ts";
import type {
	GoalDiskSync,
	GoalFocusedGoalAccess,
	GoalModalAccess,
	GoalOperationGuard,
	GoalTurnStopMarker,
	GoalUiRefresh,
	HostSlice,
	ServiceSlice,
	StateSlice,
} from "./goal-core-types.ts";

/** What the task tools read and change. */
type TaskToolsCore = HostSlice<"registerTool"> &
	GoalFocusedGoalAccess &
	GoalOperationGuard &
	GoalModalAccess &
	GoalUiRefresh &
	GoalDiskSync &
	GoalTurnStopMarker &
	StateSlice<"sessionAbortController"> &
	ServiceSlice<"apply" | "appendEvents" | "updateTask" | "updateTasks">;
import { canContinueAfterTurn, goalDetails } from "./goal-format.ts";
import { statusLabel } from "./goal-display.ts";
import { loadGoalSettings } from "./settings/resolve.ts";
import { buildTaskSummary, checkSubtasksComplete, findTaskInTree, skipAllSubtasks } from "./goal-policy.ts";
import { showTaskConfirmation, type TaskConfirmationResult } from "./goal-task-confirmation.ts";
import { SET_GOAL_TASKS_TOOL, UPDATE_GOAL_TASK_TOOL } from "./goal-tool-defs.ts";
import { normalizeTaskProgress, type TaskProgressInput } from "./goal-tool-inputs.ts";
import type { GoalLedgerEvent } from "./goal-ledger.ts";
import { integratePatch } from "./goal-worker-integration.ts";
import { combineAbortSignals } from "./goal-cancellation.ts";
import type { TaskCheckRun } from "./goal-task-checks.ts";
import { checkTaskBeforeCompletion, gitBaseline, openCodeTaskConflict, openCodeTaskConflictMessage } from "./goal-task-runtime.ts";
import { truncateText } from "./goal-startup.ts";
export type { TaskProgressInput } from "./goal-tool-inputs.ts";
import { nowIso, currentTaskIdIsPending, type GoalTask, type GoalWorkBaseline } from "./goal-record.ts";
import { convertFlatTasks, countTasks, mergeTasksWithExisting, renderTaskLines, type FlatTaskInput } from "./goal-task-tree.ts";

/** The checks and the change for one task progress step. `update_goal_task` and the host RPC share it. */
function isolatedCompletionGate(task: GoalTask): string | undefined {
	if (!task.isolated || task.codeChange === false || task.integrations?.length) return undefined;
	return `Task "${task.id}" is isolated but has no integrated worker patch. Integrate one with status=integrate, or skip the task with a reason.`;
}

/** Dry-runs a batch in order, so a batch that validation would reject never starts a paid review. */
function batchValidationFailure(tasks: GoalTask[], specs: GoalTaskUpdateSpec[]): string | undefined {
	const tree = structuredClone(tasks);
	for (const spec of specs) {
		const task = findTaskInTree(tree, spec.taskId);
		if (!task) return undefined; // GoalService reports the stale task.
		const open = spec.setCurrentTaskId && task.status === "pending" ? openCodeTaskConflict(tree, spec.taskId) : undefined;
		if (open) return openCodeTaskConflictMessage(open, spec.taskId);
		const valid = spec.validate?.(task);
		if (valid && !valid.ok) return valid.message;
		const updated = spec.update(task);
		if ("ok" in updated) return updated.message;
		Object.assign(task, updated);
	}
	return undefined;
}

async function integrateWorkerPatch(core: TaskToolsCore, ctx: ExtensionContext, input: { taskId: string; patchPath?: string; commitMessage?: string }, signal?: AbortSignal): Promise<AgentToolResult<unknown>> {
	const reply = (text: string) => ({ content: [{ type: "text" as const, text }], details: goalDetails(core.state.goal) });
	const goal = core.state.goal!;
	const task = findTaskInTree(goal.taskList?.tasks ?? [], input.taskId);
	if (!task) return reply(`Task "${input.taskId}" not found.`);
	if (task.status !== "pending") return reply(`Task "${task.id}" is ${task.status}; only pending tasks take integrations.`);
	if (!task.workBaseline) return reply(`Start task "${task.id}" before integrating its work.`);
	const patchPath = input.patchPath?.trim();
	const commitMessage = input.commitMessage?.trim();
	if (!patchPath || !commitMessage) return reply("status=integrate requires patch_path and commit_message.");
	const focus = core.state.focusToken(goal.id);
	const result = await integratePatch({ cwd: ctx.cwd, patchPath, commitMessage, checks: task.checks, signal });
	const at = nowIso();
	const events: GoalLedgerEvent[] = [
		...(result.checkRun ? [{ type: "task_checks" as const, goalId: goal.id, taskId: task.id, passed: result.checkRun.passed, trigger: "integration" as const, results: result.checkRun.results, at }] : []),
		{
			type: "task_integration", goalId: goal.id, taskId: task.id, outcome: result.outcome, patchPath, at,
			...(result.commit ? { commit: result.commit } : {}),
			...(result.files ? { files: result.files.slice(0, 50) } : {}),
			...(result.outcome !== "integrated" ? { message: truncateText(result.message, 1000) } : {}),
		},
	];
	if (result.outcome !== "integrated") {
		core.goalService.appendEvents(ctx, events);
		return reply(`The worker patch for task ${task.id} was not integrated (${result.outcome.replace(/_/g, " ")}).\n\n${result.message}`);
	}
	const written = core.goalService.updateTask(ctx, {
		focusToken: focus,
		taskId: task.id,
		validate: (current) => current.status === "pending" ? { ok: true } : { ok: false, message: `Task "${current.id}" is ${current.status}.` },
		update: (current) => ({ ...current, integrations: [...(current.integrations ?? []), { commit: result.commit!, patchPath, at }] }),
		ledger: () => events,
	});
	if (!written.ok) {
		core.goalService.appendEvents(ctx, events);
		return reply(`${result.message} The commit landed, but task ${task.id} could not record it: ${written.message}`);
	}
	core.updateUI(ctx);
	return reply(`${result.message} Task ${task.id} stays pending; complete it when all of its work is integrated.`);
}

export function progressSpec(input: TaskProgressInput, core: TaskToolsCore, ctx: ExtensionContext, startBaseline?: GoalWorkBaseline): GoalTaskUpdateSpec {
	const settings = loadGoalSettings(ctx.cwd);
	const now = nowIso();
	const evidence = input.evidence?.trim().slice(0, 200) || undefined;
	const reason = input.reason?.trim();
	return {
		taskId: input.task_id, focusToken: core.state.focusToken(core.state.goal!.id),
		...(input.status === "start" ? {setCurrentTaskId: input.task_id} : {}),
		validate: task => {
			if (input.status === "start" && task.status !== "pending") return {ok: false, message: `Task "${task.id}" is ${task.status}; only pending tasks can be started.`};
			if (input.status !== "start" && task.status === "complete") return {ok: false, message: `Task "${task.id}" is already complete and cannot be reopened.`};
			if (input.status === "complete") {
				if (task.status === "skipped") return {ok: false, message: `Task "${task.id}" was already skipped.`};
				if (!settings.disableContracts && task.verificationContract && !evidence) return {ok: false, message: `Task "${task.id}" has a verification contract; provide evidence to complete it.`};
				const isolation = isolatedCompletionGate(task);
				if (isolation) return {ok: false, message: isolation};
				const gate = checkSubtasksComplete(task);
				if (gate) return {ok: false, message: gate};
			}
			if (input.status === "skipped" && !reason) return {ok: false, message: "status=skipped requires a non-empty reason."};
			if (input.status === "pending" && task.status !== "skipped") return {ok: false, message: "Only skipped tasks can be reopened with status=pending."};
			return {ok: true};
		},
		update: task => {
			if (input.status === "start") return { ...task, workBaseline: task.workBaseline ?? startBaseline };
			if (input.status === "complete") return {...task, status: "complete", completedAt: now, evidence};
			if (input.status === "skipped") {
				const next: GoalTask = {...task, status: "skipped", skippedAt: now, skipReason: reason};
				return task.subtasks?.length && !task.lightweightSubtasks ? skipAllSubtasks(next, now, reason!) : next;
			}
			const {skippedAt, skipReason, ...rest} = task;
			return {...rest, status: "pending"};
		},
		ledger: written => {
			const base = {goalId: written.id, taskId: input.task_id, at: written.updatedAt};
			if (input.status === "start") return [{...base, type: "task_started"}];
			if (input.status === "complete") return [{...base, type: "task_complete", evidence}];
			if (input.status === "skipped") return [{...base, type: "task_skipped", reason: reason!}];
			return [{...base, type: "task_reopened"}];
		},
	};
}

// ── Tool registration ─

export function registerTaskTools(core: TaskToolsCore): void {
	const { pi } = core;

	// ── set_goal_tasks: flat parent-linked structural task-tree tool ───────────
	pi.registerTool(defineTool({
		...SET_GOAL_TASKS_TOOL,
		async execute(_toolCallId, params, _signal, _onUpdate, ctx) {
			const reply = (text: string) => ({ content: [{ type: "text" as const, text }], details: goalDetails(core.state.goal) });
			core.reconcileFocusedGoalFromDisk(ctx);
			if (!core.state.goal) return reply("No goal is set; set_goal_tasks requires a focused active or paused goal.");
			if (loadGoalSettings(ctx.cwd).disableTasks) return reply("set_goal_tasks is disabled by settings (disableTasks: true).");
			if (core.state.goal.status !== "active" && core.state.goal.status !== "paused") {
				return reply(`set_goal_tasks applies to an active or paused goal; this goal is ${statusLabel(core.state.goal)}.`);
			}
			const settings = loadGoalSettings(ctx.cwd);
			const converted = convertFlatTasks(params.tasks as FlatTaskInput[], { maxSubtaskDepth: settings.subtaskDepth });
			if (!converted.ok) return reply(converted.message);
			const blockCompletion = params.block_completion === true;
			const now = nowIso();

			// Render the proposed STRUCTURAL tree for the confirmation dialog.
			// Progress merge happens inside GoalService.apply against the
			// disk-refreshed clone.
			const taskLines = renderTaskLines(converted.tasks);
			const gateLabel = blockCompletion ? " (blockCompletion enabled)" : "";
			const proposalText = [`Proposed task list${gateLabel}:`, "", ...taskLines].join("\n");
			const taskListFocus = core.state.focusToken(core.state.goal.id);
			// Task-only confirmation: the complete result is the user's decision.
			// No auditor toggle and no goal-state mutation happen here.
			core.state.enterModal();
			let dialogResult: TaskConfirmationResult;
			try {
				dialogResult = await showTaskConfirmation(ctx, proposalText);
			} finally {
				core.state.exitModal();
			}
			if (!core.state.isTokenCurrent(taskListFocus)) {
				return core.state.cancelledResult("Task list proposal", taskListFocus);
			}
			if (dialogResult.decision !== "confirm") return reply("Task list kept unchanged.");
			const workBaseline = gitBaseline(ctx.cwd);
			const applyResult = core.goalService.apply(ctx, {
				reconcile: false,
				focusToken: taskListFocus,
				refreshFromDisk: true,
				// Merge the confirmed structural input against the disk-refreshed
				// clone so a concurrent external edit is preserved unless the
				// requested operation changes the same task.
				mutate: (g) => {
					const merged = mergeTasksWithExisting(g.taskList?.tasks, converted.tasks);
					// Keep currentTaskId only when the same id remains pending;
					// otherwise clear it. Dashboard state recomputes on the next render.
					const currentTaskId =
						g.currentTaskId && currentTaskIdIsPending(merged, g.currentTaskId) ? g.currentTaskId : undefined;
					return { ...g, currentTaskId, taskList: { tasks: merged, blockCompletion, proposedAt: now, ...(workBaseline ? { workBaseline } : {}) }, updatedAt: now };
				},
				ledger: (written) => [{
					type: "task_list_set",
					goalId: written.id,
					taskCount: countTasks(written.taskList?.tasks),
					blockCompletion,
					at: written.updatedAt,
				}],
			});
			if (!applyResult.ok) {
				// A stale writer receives a typed conflict carrying the current
				// revision; whole-tree replacement is authoritative and must not
				// silently merge unknown new structure (follow-up Stage 4).
				return reply(`Task list not applied: ${applyResult.message ?? "the state mutation was rejected"}. Review the current goal and re-propose the task list.`);
			}
			// Confirming ends the turn so the continuation starts with the new tasks.
			const endsTurn = canContinueAfterTurn(ctx);
			if (endsTurn) core.runtime.markTurnStopped(core.state.goal.id);
			core.updateUI(ctx);
			const confirmedCount = countTasks(core.state.goal.taskList?.tasks);
			return { ...reply(`Task list set and confirmed. ${confirmedCount} task${confirmedCount === 1 ? "" : "s"}.${gateLabel}`), terminate: endsTurn };
		},
	}));

	// ── update_goal_task: discriminated per-task status tool ───────────────────
	pi.registerTool(defineTool({
		...UPDATE_GOAL_TASK_TOOL,
		async execute(_toolCallId, rawParams, signal, _onUpdate, ctx) {
			signal = combineAbortSignals(signal, ctx.signal, core.state.sessionAbortController.signal);
			signal?.throwIfAborted();
			const reply = (text: string) => ({ content: [{ type: "text" as const, text }], details: goalDetails(core.state.goal) });
			if (rawParams.updates !== undefined && (rawParams.patch_path !== undefined || rawParams.commit_message !== undefined)) return reply("integrate is single-task only; patch_path and commit_message cannot accompany updates.");
			if ((rawParams.patch_path !== undefined || rawParams.commit_message !== undefined) && rawParams.status !== "integrate") return reply("patch_path and commit_message apply only to status=integrate.");
			if (rawParams.status === "integrate") {
				if (!rawParams.task_id) return reply("status=integrate requires task_id.");
				core.reconcileFocusedGoalFromDisk(ctx);
				if (loadGoalSettings(ctx.cwd).disableTasks) return reply("update_goal_task is disabled by settings (disableTasks: true).");
				if (!core.state.goal) return reply("No goal is focused.");
				if (core.state.goal.status !== "active") return reply(`update_goal_task applies only to an active goal (current status: ${core.state.goal.status}).`);
				return integrateWorkerPatch(core, ctx, { taskId: rawParams.task_id, patchPath: rawParams.patch_path, commitMessage: rawParams.commit_message }, signal);
			}
			if (rawParams.patch_path !== undefined || rawParams.commit_message !== undefined) return reply("patch_path and commit_message apply only to status=integrate.");
			const normalized = normalizeTaskProgress(rawParams);
			if (!normalized.ok) return reply(normalized.message);
			core.reconcileFocusedGoalFromDisk(ctx);
			if (loadGoalSettings(ctx.cwd).disableTasks) return reply("update_goal_task is disabled by settings (disableTasks: true).");
			// update_goal_task applies only to an active goal; invalid lifecycle
			// calls return a state-aware failure.
			if (!core.state.goal) return reply("No goal is focused.");
			if (core.state.goal.status !== "active") return reply(`update_goal_task applies only to an active goal (current status: ${core.state.goal.status}).`);
			if (normalized.batch) {
				const updates = normalized.updates;
				const needsStartBaseline = updates.some(u => u.status === "start" && !findTaskInTree(core.state.goal!.taskList?.tasks ?? [], u.task_id)?.workBaseline);
				const startBaseline = needsStartBaseline ? gitBaseline(ctx.cwd) : undefined;
				const specs = updates.map(u => progressSpec(u, core, ctx, startBaseline));
				const invalid = batchValidationFailure(core.state.goal.taskList?.tasks ?? [], specs);
				if (invalid) return reply(invalid);
				const verified = new Map<string, { events: GoalLedgerEvent[]; checkRun?: TaskCheckRun }>();
				for (const update of updates) {
					if (update.status !== "complete") continue;
					const task = findTaskInTree(core.state.goal.taskList?.tasks ?? [], update.task_id);
					if (!task) continue; // Let GoalService return its typed stale-task failure.
					const checks = await checkTaskBeforeCompletion(core, ctx, task, signal);
					if (checks.failure) return reply(checks.failure);
					verified.set(update.task_id, { events: checks.event ? [checks.event] : [], checkRun: checks.run });
				}
				signal?.throwIfAborted();
				const result = core.goalService.updateTasks(ctx, specs.map((spec): GoalTaskUpdateSpec => {
					const outcome = verified.get(spec.taskId);
					if (!outcome) return spec;
					return {
						...spec,
						update: task => { const next = spec.update(task); return outcome.checkRun && !("ok" in next) ? { ...next, checkRun: outcome.checkRun } : next; },
						ledger: (...args) => [...outcome.events, ...(spec.ledger?.(...args) ?? [])],
					};
				}));
				if (!result.ok) return reply(result.message);
				core.updateUI(ctx);
				return reply(`${updates.map(u => `${u.task_id} ${u.status}`).join("; ")}. ${buildTaskSummary(result.goal.taskList!)}.`);
			}
			if (!core.state.goal.taskList) return reply("The goal has no task list.");

			const params = normalized.updates[0]!;
			const settings = loadGoalSettings(ctx.cwd);
			const now = nowIso();
			const taskId = params.task_id;
			const taskFocus = core.state.focusToken(core.state.goal.id);
			/** Apply one task update; on success refresh the UI and report `done()`. */
			const updateOne = (spec: Omit<GoalTaskUpdateSpec, "focusToken" | "taskId">, done: () => string) => {
				const result = core.goalService.updateTask(ctx, { focusToken: taskFocus, taskId, ...spec });
				if (!result.ok) return reply(result.message);
				core.updateUI(ctx);
				return reply(done());
			};
			const summary = () => buildTaskSummary(core.state.goal!.taskList!);

			if (params.status === "start") {
				// Outside the update closure: GoalService retries it once on a conflicting write.
				const target = findTaskInTree(core.state.goal.taskList.tasks, taskId);
				const open = target?.status === "pending" ? openCodeTaskConflict(core.state.goal.taskList.tasks, taskId) : undefined;
				if (open) return reply(openCodeTaskConflictMessage(open, taskId));
				const startBaseline = target?.workBaseline ? undefined : gitBaseline(ctx.cwd);
				return updateOne({
					validate: (task) => {
						if (task.status !== "pending") {
							return { ok: false, message: `Task "${taskId}" is ${task.status}; only pending tasks can be started.` };
						}
						return { ok: true };
					},
					update: (task) => ({ ...task, workBaseline: task.workBaseline ?? startBaseline }),
					// Set explicit execution focus; a later start replaces it, and
					// completing/skipping this task clears it.
					setCurrentTaskId: taskId,
					ledger: (written) => [{ type: "task_started", goalId: written.id, taskId, at: written.updatedAt }],
				}, () => {
					// Surface the task contract so the next continuation prompt and
					// the dashboard can show what starting this task requires.
					const started = findTaskInTree(core.state.goal!.taskList?.tasks ?? [], taskId);
					const contract = started?.verificationContract ? ` Contract: ${started.verificationContract}` : "";
					return `Started ${taskId}${contract}. ${summary()}.`;
				});
			}

			if (params.status === "complete") {
				const evidence = params.evidence?.trim().slice(0, 200) || undefined;
				const validate = (task: GoalTask): { ok: true } | { ok: false; message: string } => {
					if (task.status === "complete") return { ok: false, message: `Task "${taskId}" is already complete.` };
					if (task.status === "skipped") return { ok: false, message: `Task "${taskId}" was already skipped.` };
					if (!settings.disableContracts && task.verificationContract && !evidence) {
						return { ok: false, message: `Task "${taskId}" has a verification contract; provide evidence to complete it.` };
					}
					const isolation = isolatedCompletionGate(task);
					if (isolation) return { ok: false, message: isolation };
					const subtaskGate = checkSubtasksComplete(task);
					if (subtaskGate) return { ok: false, message: subtaskGate };
					return { ok: true };
				};
				const task = findTaskInTree(core.state.goal.taskList.tasks, taskId);
				const verification: GoalLedgerEvent[] = [];
				let checkRun: TaskCheckRun | undefined;
				if (task) {
					const valid = validate(task);
					if (!valid.ok) return reply(valid.message);
					const checks = await checkTaskBeforeCompletion(core, ctx, task, signal);
					if (checks.failure) return reply(checks.failure);
					if (checks.event) verification.push(checks.event);
					checkRun = checks.run;
				}
				signal?.throwIfAborted();
				return updateOne({
					validate,
					update: (task) => ({ ...task, status: "complete" as const, completedAt: now, evidence, ...(checkRun ? { checkRun } : {}) }),
					ledger: (written) => [...verification, { type: "task_complete", goalId: written.id, taskId, evidence, at: written.updatedAt }],
				}, () => `${taskId} complete. ${summary()}.`);
			}

			if (params.status === "skipped") {
				const reason = params.reason?.trim();
				if (!reason) return reply("update_goal_task(status=skipped) requires a non-empty reason.");
				return updateOne({
					validate: (task) => {
						if (task.status === "complete") return { ok: false, message: `Task "${taskId}" is already complete.` };
						return { ok: true };
					},
					update: (task) => {
						const base = { ...task, status: "skipped" as const, skippedAt: now, skipReason: reason };
						if (task.subtasks && task.subtasks.length > 0 && !task.lightweightSubtasks) {
							return skipAllSubtasks(base, now, reason);
						}
						return base;
					},
					ledger: (written) => [{ type: "task_skipped", goalId: written.id, taskId, reason, at: written.updatedAt }],
				}, () => `${taskId} skipped. ${summary()}.`);
			}

			// status === "pending": reopen a skipped task; completed tasks are immutable.
			return updateOne({
				validate: (task) => {
					if (task.status === "complete") {
						return { ok: false, message: `Task "${taskId}" is complete and cannot be reopened through update_goal_task.` };
					}
					if (task.status !== "skipped") {
						return { ok: false, message: `Task "${taskId}" is not skipped; only skipped tasks can be reopened with status=pending.` };
					}
					return { ok: true };
				},
				update: (task) => {
					const { skippedAt, skipReason, ...rest } = task;
					return { ...rest, status: "pending" as const };
				},
				ledger: (written) => [{ type: "task_reopened", goalId: written.id, taskId, at: written.updatedAt }],
			}, () => `${taskId} reopened. ${summary()}.`);
		},
	}));

}
