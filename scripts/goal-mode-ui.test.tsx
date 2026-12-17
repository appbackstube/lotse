// Open /scripts/goal-mode-ui.html through Vite. The real App uses synthetic IPC; no live agents run.
import { act } from "react";
import { createRoot } from "react-dom/client";
import { mockConvertFileSrc, mockWindows } from "@tauri-apps/api/mocks";
import { mockIPC } from "./mockTauri";
import { fileStore, initializeFileStore } from "../src/fileStore";
import { taskStorageKey, normalizeTask } from "../src/tasks";
import { completionThresholdKey, saveCompletionDefault, type CompletionDecision } from "../src/taskCompletion";
import type { ReviewSession } from "../src/types";
import App from "../src/App";
let fixtureRoot: ReturnType<typeof createRoot> | undefined;

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
const repo = { rootPath: "/synthetic-repository", name: "Monthly Report", currentBranch: "main", hasOrigin: true };
const comparison = { mode: "workingCopy", baseRef: null, compareRef: null, baseOid: "a".repeat(40), baseCommitOid: "a".repeat(40), compareCommitOid: "a".repeat(40), snapshotId: "snapshot", files: [] };
const savedAgent = { id: "owner", title: "Product owner", prompt: "Clarify goals" };
const first = normalizeTask({ id: "12345678-1234-1234-1234-123456789abc", title: "Polish keyboard navigation", manualStatus: "inbox", chatMode: "default", location: "workspace", chatAgent: savedAgent, attachments: [] })!;
const sends: any[] = [];
const failures: string[] = [];
const checks: { state: string; resolve: (decision: CompletionDecision) => void }[] = [];
let savedReview: ReviewSession | null = null;

const storage: Record<string, string> = {
  "chaoticreview.auth-onboarding-v1": "complete",
  "chaoticreview.agents": JSON.stringify([savedAgent, { id: "unavailable", title: "Unavailable agent", prompt: "Inspect the change", modelConfig: { model: "missing-model", effort: "high" } }]),
  "chaoticreview.review-playbooks": JSON.stringify([{ id: "review-plan", title: "Review plan", description: "Reusable review", prompt: "Review {{GOAL}}", variables: [{ id: "goal", name: "GOAL", label: "What should be reviewed?", type: "singleLine" }] }]),
  "chaoticreview.default-agent": savedAgent.id,
  "chaoticreview.chat-model-favorites": JSON.stringify(["custom-model"]),
  [taskStorageKey(repo.rootPath)]: JSON.stringify([first]),
  "chaoticreview.task-view": JSON.stringify({ [repo.rootPath]: "kanban" }),
  "chaoticreview.task-board-tabs": JSON.stringify({ [repo.rootPath]: {} }),
};
mockWindows("main");
mockConvertFileSrc("macos");
mockIPC(async (command, args: any) => {
  if (command === "task_sandbox_supported") return true;
  if (command === "task_browser_supported") return false;
  if (command === "get_feed_enabled") return false;
  if (command === "voice_key_configured") return true;
  if (command === "list_audio_recordings") return [];
  if (command === "record_performance") return;
  if (command === "conversation_settings") return { enabled: false };
  if (command === "load_ai_settings") return { activeProvider: "openrouter", providers: [{ id: "openrouter", name: "OpenRouter", baseUrl: "https://openrouter.ai/api/v1", envKey: "OPENROUTER_API_KEY" }], repositoryProviders: {}, ripgrepAvailable: true, mcpUrl: "" };
  if (command === "load_frontend_storage") return storage;
  if (command === "set_frontend_storage") {
    storage[args.key] = args.value; return;
  }
  if (command === "current_repository" || command === "refresh_repository") return repo;
  if (command === "list_branch_refs") return { refs: ["main", "feature/monthly-report"], remoteRefs: ["origin/main"], defaultBase: "main", pullCount: 0, pushCount: 0 };
  if (command === "compare_working_copy") return comparison;
  if (command === "load_review") return savedReview;
  if (command === "github_connection") return null;
  if (command === "agent_models") return [{ model: "gpt-5.6-terra", displayName: "Default" }, { model: "custom-model", displayName: "Custom model" }];
  if (command === "load_task_changes") return { comparison, stagedFiles: [], unstagedFiles: [], commits: [], upstream: null, pendingSnapshotId: "snapshot", pendingFiles: false, committedChanges: false, headOid: comparison.baseOid, squashMessage: "" };
  if (command === "task_git_status") return { repository: { ...repo, currentBranch: "feature/monthly-report" }, upstream: "origin/feature/monthly-report", pullCount: 0, pushCount: 0, dirty: false };
  if (command === "plugin:window|scale_factor") return 1;
  if (command === "plugin:window|theme") return "light";
  if (command === "plugin:window|is_maximized") return false;
  if (command === "plugin:notification|register_listener" || command === "plugin:notification|remove_listener") return;
  if (command === "plugin:window|outer_size" || command === "plugin:window|inner_size") return { width: innerWidth, height: innerHeight };
  if (command === "save_review") { savedReview = args.session; return; }
  if (command === "set_mcp_context" || command.startsWith("plugin:window|")) return;
  if (command.startsWith("plugin:notification|")) return false;
  if (command === "list_memory" || command === "load_mcp_servers") return [];
  if (command === "scheduler_list") return [];
  if (command === "cleanup_unstarted_task_worktree") return;
  if (command === "check_task_completion") return new Promise<CompletionDecision>((resolve) => checks.push({ state: args.state, resolve }));
  if (command === "ai_chat_send") { sends.push(args); return { requestId: `run-${sends.length}`, threadId: args.agentThreadId ?? `thread-${sends.length}`, turnId: `turn-${sends.length}` }; }
  failures.push(command); throw new Error(`Unexpected IPC command: ${command}`);
}, { shouldMockEvents: true });

const check = (condition: unknown, message: string) => { if (!condition) throw new Error(message); };
const settle = async () => { for (let i = 0; i < 8; i++) await act(async () => { await new Promise((resolve) => setTimeout(resolve, 20)); }); };
const visible = (element: Element) => element.getBoundingClientRect().width > 0 && element.getBoundingClientRect().height > 0;
const button = (label: string) => [...document.querySelectorAll<HTMLElement>("button")].find((item) => visible(item) && (item.textContent?.trim() === label || item.getAttribute("aria-label") === label))!;
const click = async (element: HTMLElement) => { check(element, "Missing control"); await act(async () => { element.focus(); element.click(); }); await settle(); };
const storedTasks = () => JSON.parse(storage[taskStorageKey(repo.rootPath)]);
const event = async (index: number, payload: Record<string, unknown>) => { await act(async () => sends[index].events.onmessage({ type: "chat", payload: { requestId: `run-${index + 1}`, threadId: sends[index].agentThreadId ?? `thread-${index + 1}`, turnId: `turn-${index + 1}`, ...payload } })); await settle(); };
const root = (fixtureRoot = createRoot(document.getElementById("root")!));
const typeValue = async (element: HTMLInputElement | HTMLTextAreaElement, value: string) => {
  check(element, "Missing input");
  await act(async () => {
    const prototype = element instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(prototype, "value")!.set!.call(element, value);
    element.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await settle();
};
try {
  await initializeFileStore();
  await act(async () => root.render(<App />)); await settle();
  await click(button("Workspace"));
  await click(button("Agent role"));
  await click([...document.querySelectorAll<HTMLElement>('button')].find((item) => visible(item) && item.textContent?.includes("Unavailable agent") && item.textContent?.includes("Inspect the change"))!);
  await typeValue(document.querySelector('.ios-chat-textarea')!, "Check unavailable model");
  await click(button("Send Review Agent message"));
  check(!sends.length && document.body.textContent?.includes("Model missing-model is unavailable"), "An unavailable role model must block the run with an actionable error");
  await click(button("Agent role"));
  await click(button("Manage agents"));
  await click(button("Set model"));
  await click(document.querySelector<HTMLElement>('#agent-form .model-picker-trigger')!);
  await click([...document.querySelectorAll<HTMLElement>('[role="option"]')].find((item) => visible(item) && item.textContent?.includes("Custom model"))!);
  await click(button("Agent effort"));
  await click([...document.querySelectorAll<HTMLElement>('[role="option"]')].find((item) => visible(item) && item.textContent === "High")!);
  await click(button("Save"));
  await fileStore.flush();
  check(JSON.parse(storage["chaoticreview.agents"])[0].modelConfig.model === "custom-model", "Agent model must be saved");
  await click(button("Close settings"));
  await click(button("Add to chat"));
  await click(button("Playbook"));
  await click(button("Manage playbooks"));
  check(document.querySelector('[data-settings-page="playbooks"]:not([hidden])'), "Manage playbooks must open its settings page");
  await click(button("Close settings"));
  await click(button("Add to chat"));
  await click(button("Playbook"));
  await click([...document.querySelectorAll<HTMLElement>('button')].find((item) => visible(item) && item.textContent?.includes("Review plan") && item.textContent?.includes("Reusable review"))!);
  check(document.body.textContent?.includes("What should be reviewed?"), "Saved playbooks must still request their variables in chat");
  await click(button("Cancel"));
  await click(button("Agent role"));
  await click([...document.querySelectorAll<HTMLElement>('button')].find((item) => visible(item) && item.textContent?.includes("Product owner") && item.textContent?.includes("Clarify goals"))!);
  check(button("Model and effort").textContent?.includes("Custom model") && button("Model and effort").textContent?.includes("High"), "Selecting an updated role must apply its model and effort");
  await click(button("Add to chat"));
  await click([...document.querySelectorAll<HTMLElement>('button[role="switch"]')].find((item) => visible(item) && item.textContent?.startsWith("Plan"))!);
  check(button("Model and effort").textContent?.includes("Custom model") && button("Model and effort").textContent?.includes("High"), "Switching to Plan must preserve the role configuration");
  await click(button("Disable Plan mode"));
  check(button("Model and effort").textContent?.includes("Custom model") && button("Model and effort").textContent?.includes("High"), "Leaving Plan must preserve the role configuration");
  await click(button("Settings")); await click(button("Agent preferences"));
  await click(document.querySelector<HTMLElement>('[data-settings-page="agent"] .model-picker-trigger')!);
  await click([...document.querySelectorAll<HTMLElement>('[role="option"]')].find((item) => visible(item) && item.textContent?.includes("Custom model"))!);
  await click(document.querySelector<HTMLElement>('[data-settings-page="agent"] .model-picker-trigger')!);
  await click([...document.querySelectorAll<HTMLElement>('[role="option"]')].find((item) => visible(item) && item.textContent?.includes("Default"))!);
  await click(button("Close settings"));
  check(button("Model and effort").textContent?.includes("Custom model") && button("Model and effort").textContent?.includes("High"), "Changing global defaults must not replace an existing review configuration");
  const enableGoal = async () => {
    await click(button("Add to chat"));
    const goal = [...document.querySelectorAll<HTMLElement>('button[role="switch"]')].find((b) => visible(b) && b.textContent?.startsWith("Goal"))!;
    check(goal && !goal.querySelector("svg"), "Plus menu must contain Goal without a decorative icon");
    await click(goal);
    check(button("Goal settings"), "Enabling Goal must show the Goal On chip");
  };
  await click(button("Model and effort"));
  await click(button("Effort"));
  await click([...document.querySelectorAll<HTMLElement>('[role="option"]')].find((item) => visible(item) && item.textContent === "Low")!);
  await click(button("Effort"));
  await click([...document.querySelectorAll<HTMLElement>('[role="option"]')].find((item) => visible(item) && item.textContent === "High")!);
  await act(async () => document.querySelector('.ios-chat-config-popover')!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
  await settle();
  await enableGoal();
  check(button("Model and effort").textContent?.includes("Custom model") && button("Model and effort").textContent?.includes("High"), "Enabling Goal must preserve the selected model and effort");
  await click(button("Goal settings"));
  const limit = () => [...document.querySelectorAll<HTMLElement>('button[role="switch"]')].find((b) => visible(b) && b.textContent?.includes("Limit token usage"))!;
  check(limit().getAttribute("aria-checked") === "false", "Token budget must start optional");
  await click(limit());
  check(visible(document.querySelector('[aria-label="Token budget"]')!), "Enabling token limit must leave the goal popover open");
  check(!document.querySelector(".ios-chat-goal-popover svg"), "Goal settings must have text-only actions");
  await typeValue(document.querySelector('[aria-label="Token budget"]')!, "25000");
  await act(async () => document.querySelector<HTMLInputElement>('[aria-label="Token budget"]')!.focus());
  await act(async () => document.querySelector<HTMLInputElement>('[aria-label="Token budget"]')!.blur());
  await settle();
  await fileStore.flush();
  await act(async () => document.querySelector('.ios-chat-goal-popover')!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
  await settle();
  await typeValue(document.querySelector('.ios-chat-textarea')!, "Finish the workspace goal");
  await click(button("Send Review Agent message"));
  check(sends[0].model === "custom-model" && sends[0].effort === "high", "Editing Goal settings must preserve the selected model and effort in the request");
  check(sends[0].goal.enabled && sends[0].goal.tokenBudget === 25000, "Workspace sends must forward enabled Goal and the edited budget");
  check(!("approvalMode" in sends[0]), "Goal sends must use the central approval settings");
  check(button("Goal settings").hasAttribute("disabled"), "Goal settings must not mutate during a run");
  await event(0, { kind: "completed" });
  await click(button("Goal settings"));
  await click(button("Turn off Goal"));
  check(!button("Goal settings"), "Turning Goal off must remove its chip");
  await typeValue(document.querySelector('.ios-chat-textarea')!, "A normal follow-up");
  await click(button("Send Review Agent message"));
  check(sends[1].goal.enabled === false, "Normal follow-up must explicitly disable the server goal");
  await event(1, { kind: "completed" });
  await click(button("Tasks"));
  await click([...document.querySelectorAll<HTMLElement>(".task-card-title")].find((item) => item.textContent === first.title) ?? button(first.title));
  check(!button("Goal settings"), "Goal configuration must be isolated between review and task chats");
  await enableGoal();
  await click(button("Goal settings"));
  await click(limit());
  await fileStore.flush();
  check(normalizeTask(storedTasks().find((task: any) => task.id === first.id))!.chatGoal?.tokenBudget === 50000, "Task Goal settings must survive normalization and storage");
  await act(async () => document.querySelector('.ios-chat-goal-popover')!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
  await settle();
  await click(button("Add to chat"));
  await click([...document.querySelectorAll<HTMLElement>('button[role="switch"]')].find((b) => visible(b) && b.textContent?.startsWith("Plan"))!);
  check(!button("Goal settings") && button("Disable Plan mode"), "Plan must disable Goal");
  await enableGoal();
  check(!button("Disable Plan mode"), "Enabling Goal must leave Plan mode");
  await typeValue(document.querySelector('.ios-chat-textarea')!, "Finish the task goal");
  await click(button("Send Review Agent message"));
  check(sends[2].taskId === first.id && sends[2].goal.enabled && sends[2].goal.tokenBudget === 50000 && sends[2].collaborationMode === "default", "Task goal must reach the agent in Default mode with its own budget");
  await event(2, { kind: "completed" });
  check(checks.length === 0, "Jev must be off by default");
  await click(button("Add to chat"));
  await click(button("Work until complete"));
  await fileStore.flush();
  const storedTask = () => normalizeTask(storedTasks().find((task: any) => task.id === first.id))!;
  check(storedTask().verifyCompletion && !storedTask().chatGoal?.enabled, "Jev must persist per task and replace native Goal mode");
  const sendTask = async (prompt: string) => {
    await typeValue(document.querySelector('.ios-chat-textarea')!, prompt);
    await click(button("Send Review Agent message"));
    return sends.length - 1;
  };
  const report = async (index: number, finalText: string) => {
    await event(index, { kind: "assistantMessageCompleted", finalText });
    await event(index, { kind: "completed" });
  };
  const decide = async (index: number, choice: CompletionDecision["choice"], confidence: number | null = 0.8) => {
    check(checks[index], "Expected a pending Jev check");
    await act(async () => checks[index].resolve({ choice, confidence }));
    await settle();
  };
  const initial = await sendTask("Finish keyboard navigation and tests");
  await report(initial, "Keyboard navigation works, but I have not added the requested tests.");
  check(button("Stop Review Agent response") && checks[0]?.state.includes("Finish keyboard navigation and tests"), "The verification must keep the run active and check the original request");
  await decide(0, "continue");
  check(sends.length === initial + 2 && sends[initial + 1].agentThreadId === (sends[initial].agentThreadId ?? `thread-${initial + 1}`) && sends[initial + 1].requireExistingThread, "Jev must resume the existing thread without any click");
  await report(initial + 1, "Added and ran the requested keyboard navigation tests. They passed.");
  await decide(1, "complete");
  await fileStore.flush();
  const history = storedTask().chatMessages;
  check(history.some((entry) => entry.body.includes("Jev: Work remains")) && history.some((entry) => entry.body.includes("Jev: Task completion confirmed")), "Both Jev verdicts must be saved in chat");
  check(storedTask().manualStatus === first.manualStatus && !storedTask().completed, "Jev must not change the board status");

  const interrupted = await sendTask("Check the tab order too");
  await report(interrupted, "The tab order has not been checked yet.");
  await click(button("Stop Review Agent response"));
  await decide(2, "continue");
  check(sends.length === interrupted + 1 && document.body.textContent?.includes("Automatic continuation stopped"), "A verdict arriving after Stop must not resume the agent");

  const uncertain = await sendTask("Confirm the final result");
  await report(uncertain, "I do not have enough evidence to confirm completion.");
  await decide(3, "uncertain");
  check(sends.length === uncertain + 1 && document.body.textContent?.includes("Jev’s choice: Unclear"), "Uncertainty at the threshold must stop without claiming completion");

  const belowMinimum = await sendTask("Check keyboard shortcuts");
  await report(belowMinimum, "I still need to check the keyboard shortcuts.");
  await decide(4, "continue", 0.794);
  await fileStore.flush();
  check(sends.length === belowMinimum + 1 && storedTask().chatMessages.some((entry) => entry.body.includes("Confidence below the minimum. Confidence: 79.4%. Jev’s choice: Work remains. Minimum: 80%.")), "A score below 80% must stop and persist the reason, score, choice and threshold in chat");
  check(![...document.querySelectorAll('[role="alert"]')].some((alert) => alert.textContent?.includes("Jev: Completion not verified")), "A Jev stop must not duplicate its chat message in an error banner");

  await click(button("Settings"));
  await click(button("Providers and Credentials"));
  const thresholdInput = document.querySelector<HTMLInputElement>("#jev-confidence-threshold")!;
  check(thresholdInput?.value === "80", "Jev threshold must default to 80%");
  await typeValue(thresholdInput, "101");
  check(button("Save threshold").hasAttribute("disabled"), "An out-of-range threshold must not be saveable");
  await typeValue(thresholdInput, "79");
  await click(button("Save threshold"));
  check(storage[completionThresholdKey] === "79", "Saving a threshold must persist it");
  await click(button("Close settings"));
  await click([...document.querySelectorAll<HTMLElement>(".task-card-title")].find((item) => item.textContent === first.title) ?? button(first.title));
  const customMinimum = await sendTask("Try checking keyboard shortcuts again");
  await report(customMinimum, "I still need to check the keyboard shortcuts.");
  await decide(5, "continue", 0.794);
  check(sends.length === customMinimum + 2, "The same confidence must now continue with the saved 79% threshold");
  await report(customMinimum + 1, "Keyboard shortcuts checked.");
  await decide(6, "complete", null);
  check(sends.length === customMinimum + 2 && document.body.textContent?.includes("No confidence score was reported"), "A missing score must not confirm completion");

  await click(button("Workspace"));
  await click(button("Add to chat"));
  check(button("Work until complete").getAttribute("aria-checked") === "false", "Workspace Jev must be off with the default off");
  await click(button("Work until complete"));
  check((savedReview as ReviewSession | null)?.verifyCompletion === true, "Workspace must persist its Jev override");
  const workspaceCheck = checks.length;
  const workspaceTurn = await sendTask("Verify keyboard navigation in the workspace");
  await report(workspaceTurn, "Keyboard navigation still needs a check.");
  check(button("Stop Review Agent response") && JSON.parse(checks[workspaceCheck].state).objective === "Verify keyboard navigation in the workspace", "Workspace Jev must check the original request and keep Stop available");
  await decide(workspaceCheck, "continue");
  check(sends.length === workspaceTurn + 2 && sends[workspaceTurn + 1].agentThreadId === (sends[workspaceTurn].agentThreadId ?? `thread-${workspaceTurn + 1}`) && sends[workspaceTurn + 1].requireExistingThread && !sends[workspaceTurn + 1].taskId, "Jev must continue the same Workspace thread without starting a task");
  await report(workspaceTurn + 1, "Keyboard navigation is checked.");
  await decide(workspaceCheck + 1, "complete");
  check((savedReview as ReviewSession | null)?.chatMessages.some((entry) => entry.body.includes("Jev: Task completion confirmed")), "Workspace must save the final Jev verdict");

  const workspaceStop = await sendTask("Check keyboard shortcuts in the workspace");
  await report(workspaceStop, "Keyboard shortcuts still need a check.");
  await click(button("Stop Review Agent response"));
  await decide(workspaceCheck + 2, "continue");
  check(sends.length === workspaceStop + 1 && document.body.textContent?.includes("Automatic continuation stopped"), "A late Jev verdict must not resume a stopped Workspace run");

  await click(button("Add to chat"));
  await click(button("Work until complete"));
  saveCompletionDefault(true);
  await fileStore.flush();
  await click(button("Add to chat"));
  check(button("Work until complete").getAttribute("aria-checked") === "false", "An explicit Workspace opt-out must override the enabled default");
  await click(button("Work until complete"));
  check(storedTask().verifyCompletion, "Workspace toggles must not change task preferences");
  check(!failures.length, `Unexpected IPC commands: ${failures.join(", ")}`);
  document.getElementById("result")!.textContent = "PASS: Goal UI and task isolation; Jev task and Workspace continuation, persisted overrides and verdicts, configurable threshold, unchanged board status, and Stop (synthetic agent).";
} catch (error) {
  document.getElementById("result")!.textContent = `FAIL: ${error instanceof Error ? error.stack : error}`;
} finally {
  await act(async () => fixtureRoot?.unmount());
}
