import assert from "node:assert/strict";
import test from "node:test";

import { GOAL_COMMANDS, commandProblems, commandRoutes, matchCommandRoute, registerCommandRoots } from "../extensions/goal-controls.ts";

const DEFAULT_PATHS: Record<string, string> = {
	goal: "gx",
	sisyphus: "gx sisyphus",
	"goal-direct": "gx direct",
	"sisyphus-direct": "gx sisyphus direct",
	"goal-tweak": "gx tweak",
	"goal-pause": "gx pause",
	"goal-resume": "gx resume",
	"goal-clear": "gx clear",
	"goal-list": "gx list",
	"goal-status": "gx status",
	"goal-refresh": "gx refresh",
	"goal-recovery": "gx recovery",
	"goal-focus": "gx focus",
	"goal-unfocus": "gx unfocus",
	"goal-settings": "gx settings",
	"goal-cancel": "gx cancel",
	"goal-report": "gx report",
	"goal-onboarding": "gx onboarding",
};

test("default goal-x actions share the /gx root and expose no legacy roots", () => {
	const routes = commandRoutes(undefined);
	const paths = Object.fromEntries(routes.map(({ id, path }) => [id, path]));
	assert.deepEqual(paths, DEFAULT_PATHS);
	assert.equal(GOAL_COMMANDS.length, Object.keys(DEFAULT_PATHS).length);
	assert.ok(routes.every(({ path }) => path === "gx" || path.startsWith("gx ")));
});

test("gx subcommands preserve action arguments and nested command arguments", () => {
	const routes = commandRoutes(undefined);
	assert.deepEqual(matchCommandRoute(routes, "gx", "status verbose"), { id: "goal-status", args: "verbose" });
	assert.deepEqual(matchCommandRoute(routes, "gx", "recovery repair"), { id: "goal-recovery", args: "repair" });
	assert.deepEqual(matchCommandRoute(routes, "gx", "list recovery"), { id: "goal-list", args: "recovery" });
	assert.deepEqual(matchCommandRoute(routes, "gx", "direct  Keep  spacing"), { id: "goal-direct", args: "Keep  spacing" });
	assert.deepEqual(matchCommandRoute(routes, "gx", "sisyphus direct Ordered steps"), { id: "sisyphus-direct", args: "Ordered steps" });
	assert.deepEqual(matchCommandRoute(routes, "gx", "settings controls"), { id: "goal-settings", args: "controls" });
});

type RoutedCall = { id: string; args: string };

function routingTable(commands?: Parameters<typeof registerCommandRoots>[1]) {
	const registered = new Map<string, any>();
	const calls: RoutedCall[] = [];
	const notices: string[] = [];
	const pi = { registerCommand(name: string, definition: unknown) { registered.set(name, definition); } };
	const install = (nextCommands: Parameters<typeof registerCommandRoots>[1], run: (id: string, args: string) => Promise<void> = async (id, args) => { calls.push({ id, args }); }) => {
		registerCommandRoots(pi as never, nextCommands, run as never);
	};
	install(commands);
	const send = async (root: string, args: string) => {
		calls.length = 0;
		notices.length = 0;
		await registered.get(root)!.handler(args, { ui: { notify: (message: string) => notices.push(message) } });
		return calls[0];
	};
	return { registered, calls, notices, install, send };
}

test("subcommand-like objectives draft with and without the -- escape", async () => {
	const h = routingTable(undefined);
	for (const [args, expected] of [
		["status page redesign", { id: "goal", args: "status page redesign" }],
		["-- status page redesign", { id: "goal", args: "status page redesign" }],
		["status verbose", { id: "goal-status", args: "verbose" }],
		["-- status verbose", { id: "goal", args: "status verbose" }],
		["focus on the tests", { id: "goal", args: "focus on the tests" }],
		["-- focus on the tests", { id: "goal", args: "focus on the tests" }],
		["direct", { id: "goal-direct", args: "" }],
		["-- direct", { id: "goal", args: "direct" }],
		["recovery repair", { id: "goal-recovery", args: "repair" }],
		["-- recovery repair", { id: "goal", args: "recovery repair" }],
		["tweak something", { id: "goal-tweak", args: "something" }],
		["-- tweak something", { id: "goal", args: "tweak something" }],
		["list recovery", { id: "goal-list", args: "recovery" }],
		["-- list recovery", { id: "goal", args: "list recovery" }],
	] as const) assert.deepEqual(await h.send("gx", args), expected, args);
});

test("custom commands overlapping the gx root route by exact path and keep the -- escape", async () => {
	const alias = routingTable({ goal: ["gx"], "goal-tweak": ["gx edit"] });
	assert.deepEqual(await alias.send("gx", "edit Keep spacing"), { id: "goal-tweak", args: "Keep spacing" });
	assert.deepEqual(await alias.send("gx", "-- edit Keep spacing"), { id: "goal", args: "edit Keep spacing" });
	assert.deepEqual(await alias.send("gx", "status page redesign"), { id: "goal", args: "status page redesign" });
	assert.equal(await alias.send("gx", "tweak something"), undefined);
	assert.match(alias.notices[0]!, /Choose a goal command/);
	assert.ok(commandProblems({ "goal-status": ["gx settings controls"] }).some(problem => problem.includes("reserved")));

	const nested = routingTable({ goal: ["gx work"], "goal-tweak": ["gx work edit"], "goal-pause": [] });
	assert.deepEqual(await nested.send("gx", "work Ship it"), { id: "goal", args: "Ship it" });
	assert.deepEqual(await nested.send("gx", "work edit Tighten it"), { id: "goal-tweak", args: "Tighten it" });
	assert.deepEqual(await nested.send("gx", "status verbose"), { id: "goal-status", args: "verbose" });
	assert.deepEqual(await nested.send("gx", "status page redesign"), { id: "goal", args: "status page redesign" });
});

test("re-registration replaces routes and retired roots stop routing after a settings change", async () => {
	const h = routingTable({ goal: ["gx"], "goal-tweak": ["gx edit"] });
	assert.deepEqual(await h.send("gx", "edit first"), { id: "goal-tweak", args: "first" });
	h.install(undefined);
	assert.deepEqual(await h.send("gx", "edit second"), { id: "goal", args: "edit second" });
	assert.deepEqual(await h.send("gx", "status verbose"), { id: "goal-status", args: "verbose" });
	h.install({ goal: ["gx work"], "goal-tweak": ["gx edit"] });
	assert.deepEqual(await h.send("gx", "work third"), { id: "goal", args: "third" });
	assert.deepEqual(await h.send("gx", "edit fourth"), { id: "goal-tweak", args: "fourth" });
	assert.deepEqual(await h.send("gx", "status verbose"), { id: "goal-status", args: "verbose" });
	h.install({ goal: ["work new"], "goal-tweak": ["work edit"] });
	assert.deepEqual(await h.send("work", "new fifth"), { id: "goal", args: "fifth" });
	assert.equal(await h.send("gx", "edit sixth"), undefined);
	assert.match(h.notices[0]!, /Choose a goal command/);
	h.install(undefined);
	assert.equal(await h.send("work", "new seventh"), undefined);
	assert.match(h.notices[0]!, /\/work is not configured/);
	assert.deepEqual(await h.send("gx", "status page redesign"), { id: "goal", args: "status page redesign" });
});
