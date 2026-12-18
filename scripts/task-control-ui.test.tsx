// Open /scripts/task-control-ui.html through Vite. The real App uses synthetic IPC; no live agents run.
import { act } from "react";
import { createRoot } from "react-dom/client";
import { mockConvertFileSrc, mockWindows } from "@tauri-apps/api/mocks";
import { mockIPC, usageEvents } from "./mockTauri";
import { emit, emitTo, listen } from "@tauri-apps/api/event";
import { Window } from "@tauri-apps/api/window";
import { fileStore, initializeFileStore } from "../src/fileStore";
import { taskStorageKey, normalizeTask } from "../src/tasks";
import { defaultTaskStatuses, taskStatusStorageKey } from "../src/taskStatuses";
import { patchSavedSandbox } from "../src/taskSandbox";
import type { PromptSchedule } from "../src/promptSchedules";
import App from "../src/App";
let fixtureRoot: ReturnType<typeof createRoot> | undefined;

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
let repo = { rootPath: "/synthetic-repository", name: "Monthly Report", currentBranch: "main", hasOrigin: true };
const comparison = { mode: "workingCopy", baseRef: null, compareRef: null, baseOid: "a".repeat(40), baseCommitOid: "a".repeat(40), compareCommitOid: "a".repeat(40), snapshotId: "snapshot", files: [] };
const savedAgent = { id: "owner", title: "Product owner", prompt: "Clarify goals" };
const first = normalizeTask({ id: "12345678-1234-1234-1234-123456789abc", number: 12, title: "Polish keyboard navigation", manualStatus: "inbox", chatMode: "default", location: "workspace", chatAgent: savedAgent, attachments: [{ kind: "image", path: "/synthetic/draft.png", name: "draft.png" }] })!;
const second = { ...first, id: "22345678-1234-1234-1234-123456789abc", number: 123, title: "Wait behind my queued message", location: "worktree" as const, worktreeStart: { kind: "branch" as const, branch: "main" }, attachments: [] };
const third = { ...first, id: "32345678-1234-1234-1234-123456789abc", number: 124, title: "Review empty states (#12)", attachments: [] };
let lastTaskNumber = 124;
let taskRevision = 0;
const sends: any[] = [];
const preparations: any[] = [];
const failures: string[] = [];
const cancelled: string[] = [];
let selectedRepository = "/synthetic-other";
let scheduled: PromptSchedule | null = null;

const acknowledgements: any[] = [];
const pending = new Set<string>();
let failWrite = false;
let failLibraryWrite = false;
let rejectHandoffStart = false;
let releaseHandoffWrite: (() => void) | undefined;
let holdHandoffWrite = false;
let handoffStartAttempts = 0;
const retiredLaneKey = `chaoticreview.lane-automation:${repo.rootPath}`;
const brokenLaneKey = "chaoticreview.lane-automation:/inactive-repository";
const legacyLaneKey = "chaoticreview.lane-automation:/legacy-repository";
const storage: Record<string, string> = {
  [retiredLaneKey]: JSON.stringify({ inbox: { enabled: true, prompt: "Must never run", baseBranch: "main", baseKind: "branch", workers: 2, attempts: {} } }),
  [brokenLaneKey]: "{invalid json",
  "chaoticreview.lane-automation-preferences": "preserve unrelated keys",
  "chaoticreview.auth-onboarding-v1": "complete",
  "chaoticreview.agents": JSON.stringify([savedAgent]),
  "chaoticreview.default-agent": savedAgent.id,
  "chaoticreview.review-playbooks": JSON.stringify([
    { id: "changelog", title: "Changelog", description: "Write release notes", prompt: "Update changelog for {{VERSION}}.\n{{DETAILS}}", variables: [{ id: "version", name: "VERSION", label: "Release version", type: "singleLine" }, { id: "details", name: "DETAILS", label: "Release details", type: "multiLine" }] },
    { id: "changelog-other", title: "Changelog", description: "Other release notes", prompt: "Other changelog", variables: [] }
  ]),

  [taskStorageKey(repo.rootPath)]: JSON.stringify([{ ...first, chatMessages: Array.from({ length: 101 }, (_, index) => ({ id: `history-${index}`, role: "user", body: `History ${index}`, createdAt: "2026-01-01T00:00:00.000Z" })) }, second, third]),
  "chaoticreview.task-view": JSON.stringify({ [repo.rootPath]: "kanban" }),
  "chaoticreview.task-board-tabs": JSON.stringify({ [repo.rootPath]: {} }),
};
mockWindows("main");
mockConvertFileSrc("macos");
mockIPC(async (command, args: any) => {
  if (command === "task_control_active") return pending.has(args.operationId) && args.repositoryRoot === repo.rootPath;
  if (command === "task_control_ack") { acknowledgements.push(args); pending.delete(args.operationId); return; }
  if (command === "conversation_settings") return { enabled: false };
  if (command === "get_feed_enabled") return false;
  if (command === "list_audio_recordings") return [];
  if (command === "record_performance") return;
  if (command === "task_sandbox_supported") return true;
  if (command === "save_task_sandbox") {
    check(args.repositoryRoot === repo.rootPath, "Sandbox saved to the wrong repository");
    const updatedAt = Date.now();
    const key = taskStorageKey(args.repositoryRoot);
    storage[key] = patchSavedSandbox(storage[key], args.taskId, args.update.html, updatedAt);
    return { value: storage[key], revision: ++taskRevision, updatedAt };
  }
  if (command === "task_browser_supported") return false;
  if (command === "plugin:dialog|open") return selectedRepository;
  if (command === "open_repository") { repo = { ...repo, rootPath: args.path, name: args.path.endsWith("other") ? "Other repository" : "Monthly Report" }; return { status: "opened", repository: repo, focusedExisting: false }; }
  if (command === "ai_chat_cancel") { cancelled.push(args.requestId); return; }
  if (command === "delete_task_worktree" || command === "delete_task_assets") return;
  if (command === "load_ai_settings") return { activeProvider: "openrouter", providers: [{ id: "openrouter", name: "OpenRouter", baseUrl: "https://openrouter.ai/api/v1", envKey: "OPENROUTER_API_KEY" }], repositoryProviders: {}, ripgrepAvailable: true, mcpUrl: "" };
  if (command === "load_frontend_storage") return storage;
  if (command === "set_frontend_storage") {
    if (failLibraryWrite && args.key === "chaoticreview.agents") throw new Error("Synthetic library write failure");
    if (failWrite && args.key === taskStorageKey(repo.rootPath)) throw new Error("Synthetic disk write failure");
    if (args.key.startsWith("chaoticreview.repository-tasks:")) {
      const byId = new Map(JSON.parse(storage[args.key] ?? "[]").map((task: { id: string; number: number }) => [task.id, task.number]));
      const tasks = JSON.parse(args.value).map((task: { id: string }) => ({ ...task, number: byId.get(task.id) ?? ++lastTaskNumber }));
      storage[args.key] = JSON.stringify(tasks);
      return { value: storage[args.key], revision: ++taskRevision };
    }
    if (holdHandoffWrite && args.key.startsWith("chaoticreview.pipeline-runs:") && args.value?.includes('"status":"running"')) {
      await new Promise<void>((resolve) => { releaseHandoffWrite = resolve; });
    }
    if (args.value === null) delete storage[args.key]; else storage[args.key] = args.value; return;
  }
  if (command === "current_repository" || command === "refresh_repository") return repo;
  if (command === "list_branch_refs") return { refs: ["main", "develop", "feature/monthly-report", "pr/local"], remoteRefs: ["origin/main", "origin/pr/remote"], defaultBase: "main", pullCount: 0, pushCount: 0 };
  if (command === "validate_new_task_branch") {
    if (["-foo", "HEAD"].includes(args.name)) throw new Error("Invalid branch name");
    return;
  }
  if (command === "compare_working_copy") return comparison;
  if (command === "load_review" || command === "github_connection") return null;
  if (command === "agent_models") return [{ model: "gpt-5.6-terra", displayName: "Default" }, { model: "model-a", displayName: "Model A", supportedReasoningEfforts: [{ reasoningEffort: "high" }] }];
  if (command === "load_task_changes") return { comparison, stagedFiles: [], unstagedFiles: [], commits: [], upstream: null, pendingSnapshotId: "snapshot", pendingFiles: false, committedChanges: false, headOid: comparison.baseOid, squashMessage: "" };
  if (command === "task_git_status") return { repository: { ...repo, currentBranch: "feature/monthly-report" }, upstream: "origin/feature/monthly-report", pullCount: 0, pushCount: 0, dirty: false };
  if (command === "plugin:window|scale_factor") return 1;
  if (command === "plugin:window|theme") return "light";
  if (command === "plugin:window|is_maximized") return false;
  if (command === "plugin:notification|register_listener" || command === "plugin:notification|remove_listener") return;
  if (command === "plugin:window|outer_size" || command === "plugin:window|inner_size") return { width: innerWidth, height: innerHeight };
  if (command === "save_review" || command === "set_mcp_context" || command.startsWith("plugin:window|")) return;
  if (command.startsWith("plugin:notification|")) return false;
  if (command === "list_memory") return [];
  if (command === "scheduler_list") return scheduled ? [scheduled] : [];
  if (command === "scheduler_claim") {
    check(scheduled && args.id === scheduled.id && !scheduled.latestRun, "Unexpected schedule claim");
    if (!scheduled) return null;
    scheduled = { ...scheduled, latestRun: { id: "telegram-occurrence", scheduledAt: scheduled.runAt, startedAt: Date.now(), finishedAt: null, status: "running", error: null } };
    return scheduled;
  }
  if (command === "scheduler_finish") {
    if (!scheduled?.latestRun || args.id !== scheduled.id || args.occurrenceId !== scheduled.latestRun.id) throw new Error("Unexpected schedule finish");
    scheduled = { ...scheduled, enabled: false, nextRunAt: null, latestRun: { ...scheduled.latestRun, status: args.status, error: args.error, finishedAt: Date.now() } };
    return;
  }
  if (command === "cleanup_unstarted_task_worktree") return;
  if (command === "prepare_task_worktree") { preparations.push(args); return { branch: `task/${args.taskId}`, baseOid: comparison.baseOid, baseBranch: "main", created: true }; }
  if (command === "ai_chat_send") {
    if (args.prompt.startsWith("Review the result")) {
      handoffStartAttempts++;
      if (rejectHandoffStart) throw { kind: "notStarted", message: "Native validation rejected the handoff" };
    }
    sends.push(args);
    return { requestId: `run-${sends.length}`, threadId: `thread-${sends.length}`, turnId: `turn-${sends.length}` };
  }
  failures.push(command); throw new Error(`Unexpected IPC command: ${command}`);
}, { shouldMockEvents: true });

const check = (condition: unknown, message: string) => { if (!condition) throw new Error(message); };
const settle = async () => { for (let i = 0; i < 8; i++) await act(async () => { await new Promise((resolve) => setTimeout(resolve, 20)); }); };
const visible = (element: Element) => element.getBoundingClientRect().width > 0 && element.getBoundingClientRect().height > 0;
const button = (label: string) => [...document.querySelectorAll<HTMLElement>("button")].find((item) => visible(item) && (item.textContent?.trim() === label || item.getAttribute("aria-label") === label))!;
const click = async (element: HTMLElement) => { check(element, "Missing control"); await act(async () => { element.focus(); element.click(); }); await settle(); };
const storedTasks = () => JSON.parse(storage[taskStorageKey(repo.rootPath)]);
let sequence = 0;
const request = async (callerTaskId: string | null, name: string, args: Record<string, unknown>, operationId = `operation-${++sequence}`) => {
  pending.add(operationId);
  await act(async () => { await emit("task-control-request", { repositoryRoot: repo.rootPath, operationId, callerTaskId, name, arguments: args }); });
  await settle();
  const ack = acknowledgements.find((item) => item.operationId === operationId);
  check(ack, `${name} was not acknowledged`);
  return ack;
};
const event = async (index: number, payload: Record<string, unknown>) => { await act(async () => sends[index].events.onmessage({ type: "chat", payload: { requestId: `run-${index + 1}`, threadId: `thread-${index + 1}`, turnId: `turn-${index + 1}`, ...payload } })); await settle(); };
const edit = async (element: HTMLInputElement | HTMLTextAreaElement, value: string) => {
  check(element, "Missing text field");
  const prototype = element instanceof HTMLInputElement ? HTMLInputElement.prototype : HTMLTextAreaElement.prototype;
  await act(async () => { element.focus(); Object.getOwnPropertyDescriptor(prototype, "value")!.set!.call(element, value); element.dispatchEvent(new Event("input", { bubbles: true })); }); await settle();
};
const sendFromComposer = async (prompt: string) => {
  const composer = [...document.querySelectorAll<HTMLTextAreaElement>('[aria-label="Review Agent message"]')].find(visible)!;
  await edit(composer, prompt);
  await click(button("Send Review Agent message"));
};
const root = (fixtureRoot = createRoot(document.getElementById("root")!));
try {
  localStorage.setItem(legacyLaneKey, "{broken legacy data");
  const tasksBeforeMigration = storage[taskStorageKey(repo.rootPath)];
  await initializeFileStore();
  check(!Object.hasOwn(storage, retiredLaneKey) && !Object.hasOwn(storage, brokenLaneKey), "Upgrade must delete enabled and malformed lane data for all repositories");
  check(localStorage.getItem(legacyLaneKey) === null && fileStore.getItem(legacyLaneKey) === null, "Legacy lane data must not be reimported");
  check(storage[taskStorageKey(repo.rootPath)] === tasksBeforeMigration && storage["chaoticreview.lane-automation-preferences"] === "preserve unrelated keys", "Migration must preserve tasks and unrelated settings");
  await act(async () => root.render(<App />)); await settle();
  await click(button("Tasks"));
  for (const view of ["List", "Gantt", "Kanban"]) {
    await click(button(view));
    check([...document.querySelectorAll(".task-number")].some((badge) => visible(badge) && badge.parentElement?.textContent === `${first.title} #12`), `${view} must show the task number after the title`);
    await click(button("Options for Inbox column"));
    const items = [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].filter(visible);
    check(items.some((item) => item.textContent?.includes("Delete all cards")) && !items.some((item) => item.textContent?.includes("Automation")), `${view} must retain deletion without automation`);
    await act(async () => document.activeElement?.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
    await settle();
  }
  check(sends.length === 0, "Opening repositories and switching views must not dispatch retired lane prompts");
  // Model a second window alongside the real App's main-window listeners.
  const otherWindow = new Window("other", { skip: true });
  for (const kind of ["drawing", "sandbox"] as const) {
    const replies: any[] = [];
    const ownId = `${kind}-main`;
    const foreignId = `${kind}-other`;
    const stopOwn = await listen(`task-${kind}-result-${ownId}`, (event) => replies.push(event.payload));
    const stopForeign = await listen(`task-${kind}-result-${foreignId}`, (event) => replies.push(event.payload));
    let otherCalls = 0;
    const stopOther = await otherWindow.listen<{ requestId: string }>(`mcp-task-${kind}-update`, async (event) => {
      otherCalls++;
      await emit(`task-${kind}-result-${event.payload.requestId}`, { saved: true, window: "other" });
    });
    try {
      const payload = { repositoryRoot: repo.rootPath, taskId: first.id, requestId: ownId,
        update: kind === "drawing" ? { elements: [{ id: "window-check", type: "rectangle", x: 0, y: 0, width: 100, height: 50 }] }
          : { html: "<!doctype html><h1>Window isolation</h1>", expectedRevision: null } };
      await act(async () => { await emitTo("main", `mcp-task-${kind}-update`, payload); });
      await settle();
      check(replies.length === 1 && !replies[0].error && otherCalls === 0, `${kind}: main must receive exactly one successful reply`);
      const saved = storedTasks()[0];
      check(kind === "drawing" ? JSON.parse(saved.drawing).elements.some((element: any) => element.id === "window-check")
        : saved.sandboxHtml === payload.update.html, `${kind}: main's update was not persisted`);
      const before = storage[taskStorageKey(repo.rootPath)];
      replies.length = 0;
      await act(async () => { await emitTo("other", `mcp-task-${kind}-update`, { ...payload, repositoryRoot: "/other-repository", requestId: foreignId }); });
      await settle();
      check(otherCalls === 1 && replies.length === 1 && replies[0].window === "other", `${kind}: foreign writes must not cause extra replies`);
      check(storage[taskStorageKey(repo.rootPath)] === before, `${kind}: foreign writes changed main's tasks`);
      check(!document.body.textContent?.includes("Repository changed. Read the task again."), `${kind}: foreign writes displayed a repository error`);
      replies.length = 0;
      await act(async () => { await emitTo("main", `mcp-task-${kind}-update`, { ...payload, repositoryRoot: "/stale-repository" }); });
      await settle();
      check(replies.length === 1 && replies[0].error === "Repository changed. Read the task again.", `${kind}: genuine repository mismatches must still fail`);
      check(storage[taskStorageKey(repo.rootPath)] === before, `${kind}: a stale request changed stored tasks`);
    } finally {
      await stopOwn(); await stopForeign(); await stopOther();
    }
  }
  check(!document.querySelector('[aria-label="Task orchestrator"]'), "Orchestrator sidebar still exists");
  await click(button("Workspace"));
  await sendFromComposer("Coordinate the repository tasks");
  check(sends.length === 1 && !sends[0].taskId, "Workspace agent did not start");
  const list = await request(null, "get_tasks", {});
  check(!list.error && list.result.tasks.length === 3, "Workspace cannot list tasks");
  check(list.result.tasks[0].url === `#task=${first.id}`, "Task tools must return clickable URLs");
  const exact = await request(null, "get_tasks", { query: "#12" });
  check(exact.result.tasks.length === 1 && exact.result.tasks[0].id === first.id && exact.result.tasks[0].number === 12, "Number search matched title text or a longer number");
  const numberedDetail = await request(null, "get_task", { taskId: "#12" });
  check(numberedDetail.result.id === first.id && numberedDetail.result.url === `#task=${first.id}`, "Number lookup did not retain the UUID link");
  const roles = await request(null, "get_agents", { query: "PRODUCT" });
  check(!roles.error && roles.result.length === 1 && roles.result[0].id === savedAgent.id && !("prompt" in roles.result[0]), "Workspace cannot search saved agents");
  const readRole = await request(null, "get_agent", { agentId: savedAgent.id });
  check(!readRole.error && readRole.result.prompt === savedAgent.prompt, "Workspace cannot read saved agent prompts");
  const createdRole = await request(null, "create_agent", { title: "Reviewer", prompt: "Review changes", modelConfig: { model: "model-a", effort: "high" } });
  check(!createdRole.error && JSON.parse(storage["chaoticreview.agents"]).some((agent: any) => agent.id === createdRole.result.id), "Workspace agent creation not persisted");
  check((await request(null, "update_agent", { agentId: createdRole.result.id, approvalMode: "invalid" })).error, "Invalid approval modes must be rejected");
  const createdTemplate = await request(null, "create_playbook", { title: "Audit", prompt: "Audit {{AREA}}", variables: [{ name: "AREA", label: "Which area?", type: "singleLine" }] });
  check(!createdTemplate.error && JSON.parse(storage["chaoticreview.review-playbooks"]).some((playbook: any) => playbook.id === createdTemplate.result.id), "Workspace playbook creation not persisted");
  const changedTemplate = await request(null, "update_playbook", { playbookId: createdTemplate.result.id, description: "Created by workspace" });
  check(!changedTemplate.error && changedTemplate.result.prompt === "Audit {{AREA}}" && changedTemplate.result.variables[0].id === createdTemplate.result.variables[0].id, "Playbook patch lost untouched fields");
  await event(0, { kind: "assistantMessageCompleted", finalText: `Updated [${first.title}](${list.result.tasks[0].url}). [Missing task](#task=deleted-task).` });
  await event(0, { kind: "completed" });
  await click(document.querySelector<HTMLAnchorElement>('a[href="#task=deleted-task"]')!);
  check(!button("Close task modal") && document.body.textContent?.includes("This task is no longer available"), "Missing task links must fail locally");
  await edit(document.querySelector<HTMLTextAreaElement>('[aria-label="Review Agent message"]')!, "Keep my workspace draft");
  await click(document.querySelector<HTMLAnchorElement>(`a[href="#task=${first.id}"]`)!);
  check(!!button("Close task modal") && document.querySelector('[role="dialog"]')?.textContent?.includes(first.title), "Workspace task links must open the matching task modal");
  check(button("Workspace")?.getAttribute("aria-pressed") === "true" && button("Tasks")?.getAttribute("aria-pressed") === "false", "Opening a workspace task link must keep the Workspace tab active");
  check(document.querySelector('[role="dialog"] [aria-label="Review Agent message"]'), "Workspace task modal must include the task chat");
  check(document.querySelector('[role="dialog"] .task-details-title-input'), "Workspace task modal must include editable task details");
  check(document.querySelector('[role="dialog"] .task-modal-title')?.textContent === `${first.title} #12`, "Task number must follow the title in the modal header");
  check(!document.querySelector('[role="dialog"] .task-details-title .task-number'), "Task number must not appear beside the editable title");
  check(document.querySelector<HTMLInputElement>('[role="dialog"] .task-details-title-input')?.value === first.title, "Task number became part of the title");
  await edit(document.querySelector<HTMLTextAreaElement>('[role="dialog"] [aria-label="Review Agent message"]')!, "Keep my task draft");
  await click(button("Close task modal"));
  check(button("Workspace")?.getAttribute("aria-pressed") === "true", "Closing the task modal must stay in Workspace");
  check(document.querySelector<HTMLTextAreaElement>('[aria-label="Review Agent message"]')?.value === "Keep my workspace draft", "Closing the task modal must restore the workspace draft");
  check(visible(document.querySelector(`a[href="#task=${first.id}"]`)!), "Closing the task modal must restore the workspace conversation");
  await click(document.querySelector<HTMLAnchorElement>(`a[href="#task=${first.id}"]`)!);
  check(document.querySelector<HTMLTextAreaElement>('[role="dialog"] [aria-label="Review Agent message"]')?.value === "Keep my task draft", "Reopening the task must preserve its own draft");
  await edit(document.querySelector<HTMLTextAreaElement>('[role="dialog"] [aria-label="Review Agent message"]')!, "Keep my draft after Escape");
  await act(async () => document.activeElement?.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
  await settle();
  check(!button("Close task modal") && button("Workspace")?.getAttribute("aria-pressed") === "true", "Escape must close the task modal in Workspace");
  await click(document.querySelector<HTMLAnchorElement>(`a[href="#task=${first.id}"]`)!);
  check(document.querySelector<HTMLTextAreaElement>('[role="dialog"] [aria-label="Review Agent message"]')?.value === "Keep my draft after Escape", "Escape must preserve the focused task draft");
  await click(button("Close task modal"));
  fileStore.setItem(`chaoticreview.default-branch-start:${repo.rootPath}`, "branch:main");
  const branchStartContext = await request(null, "get_task_start_context", {});
  check(branchStartContext.result.defaultBranchStart?.kind === "branch" && branchStartContext.result.defaultBranchStart.branch === "main", "Start context must expose the configured branch default");
  const observer = await request(null, "create_task", { title: "Observer fixture", location: "workspace" });
  const coding = await request(null, "add_task", { title: "Coding fixture", location: "worktree", startPoint: { kind: "branch", branch: "develop" }, newBranchName: "feature/fixture" });
  const review = await request(null, "create_task", { title: "Review fixture", location: "existing", startPoint: { kind: "existing", branch: "origin/pr/remote", remote: true } });
  for (const result of [observer, coding, review]) {
    check(!result.error, `Cannot configure fixture: ${result.error}`);
    const read = await request(null, "get_task", { taskId: result.result.id });
    check(!read.error && !read.result.started && JSON.stringify(read.result.worktreeStart) === JSON.stringify(result.result.worktreeStart) && read.result.newBranchName === result.result.newBranchName, "Configuration did not persist or task started");
  }
  check(observer.result.location === "workspace" && observer.result.worktreeStart === null, "Observer configuration incorrect");
  check(coding.result.newBranchName === "feature/fixture" && coding.result.worktreeStart.branch === "develop", "Coding configuration incorrect");
  const unchangedCoding = await request(null, "update_task", { taskId: coding.result.id, location: "worktree" });
  check(!unchangedCoding.error && unchangedCoding.result.worktreeStart.branch === "develop" && unchangedCoding.result.newBranchName === "feature/fixture", "Same location reset coding configuration");
  const unchangedReview = await request(null, "update_task", { taskId: review.result.id, location: "existing" });
  check(!unchangedReview.error && unchangedReview.result.worktreeStart.branch === "origin/pr/remote" && unchangedReview.result.worktreeStart.remote === true, "Same location reset review configuration");
  const listedConfigs = await request(null, "get_tasks", { query: "fixture" });
  check([observer, coding, review].every((entry) => listedConfigs.result.tasks.some((task: any) => task.id === entry.result.id && JSON.stringify(task.worktreeStart) === JSON.stringify(entry.result.worktreeStart))), "Task list lost execution configuration");
  const localReview = await request(null, "create_task", { title: "Local review fixture", location: "existing", startPoint: { kind: "existing", branch: "pr/local" } });
  check(!localReview.error && localReview.result.worktreeStart.branch === "pr/local", "Local existing branch configuration failed");
  const beforeInvalidConfig = storage[taskStorageKey(repo.rootPath)];
  check((await request(null, "create_task", { title: "Invalid fixture", location: "existing", startPoint: { kind: "existing", branch: "missing" } })).error, "Invalid creation accepted");
  for (const name of ["-foo", "HEAD"]) check((await request(null, "update_task", { taskId: coding.result.id, title: "Must not change", newBranchName: name })).error, `Invalid Git branch accepted: ${name}`);
  for (const config of [{ location: "workspace", newBranchName: "bad" }, { location: "existing", startPoint: { kind: "branch", branch: "main" } }, { location: "worktree", startPoint: { kind: "branch", branch: "missing" } }]) {
    check((await request(null, "update_task", { taskId: coding.result.id, title: "Must not change", ...config })).error, "Invalid configuration accepted");
  }
  check(storage[taskStorageKey(repo.rootPath)] === beforeInvalidConfig && sends.length === 1 && preparations.length === 0, "Invalid configuration changed storage or started work");
  const created = await request(null, "create_task", { title: "Shared coordination", description: "From workspace", agentId: createdRole.result.id, startDate: "2026-11-06", deadline: "2026-11-07" });
  check(!created.error && storedTasks().some((task: any) => task.id === created.result.id && task.number === created.result.number) && created.result.number > 124, "Task creation did not return its persisted number");
  check(storedTasks().find((task: any) => task.id === created.result.id).worktreeStart?.branch === "main", "MCP-created task must use the configured branch start");
  check(created.result.agent.id === createdRole.result.id && storedTasks().find((task: any) => task.id === created.result.id).chatAgent.prompt === "Review changes", "Task creation did not select and persist the canonical agent role");
  check(storedTasks().find((task: any) => task.id === created.result.id).chatModel === "model-a" && storedTasks().find((task: any) => task.id === created.result.id).chatEffort === "high", "Task creation did not apply the agent model and effort");
  const beforeBadRole = storage[taskStorageKey(repo.rootPath)];
  for (const agentId of ["missing", "", 42, {}]) {
    check((await request(null, "create_task", { title: "Invalid role", agentId })).error, "Task creation accepted an invalid agent role");
    check((await request(null, "update_task", { taskId: created.result.id, title: "Must not change", agentId })).error, "Task update accepted an invalid agent role");
  }
  check(storage[taskStorageKey(repo.rootPath)] === beforeBadRole, "Invalid role selection changed tasks");
  const configuredDefault = await request(null, "update_agent", { agentId: savedAgent.id, modelConfig: { model: "model-a", effort: "high" } });
  check(!configuredDefault.error, "Cannot configure default agent model");
  const defaultRoleTask = await request(null, "add_task", { title: "Use default role" });
  check(!defaultRoleTask.error && defaultRoleTask.result.agent.id === savedAgent.id && defaultRoleTask.result.number > created.result.number, "add_task lost its number or default role");
  check(storedTasks().find((task: any) => task.id === defaultRoleTask.result.id).chatModel === "model-a", "New task did not apply its default agent model");
  const noRoleTask = await request(null, "create_task", { title: "Use no role", agentId: null });
  check(!noRoleTask.error && noRoleTask.result.agent === null && storedTasks().find((task: any) => task.id === noRoleTask.result.id).chatAgent === null, "Explicit null fell back to the default role");
  check(storedTasks().find((task: any) => task.id === noRoleTask.result.id).chatModel === "gpt-5.6-terra", "Explicit null inherited the default agent model");
  const clearedRole = await request(null, "update_task", { taskId: created.result.id, agentId: null });
  check(!clearedRole.error && clearedRole.result.agent === null, "Cannot clear a task role");
  const id = created.result.id;
  const changed = await request(null, "update_task", { taskId: id, title: "Updated from workspace", parentId: first.id, status: "inReview" });
  check(!changed.error && changed.result.parentId === first.id, "Cross-task metadata update failed");
  check(sends.length === 1, "Task creation and status changes must not start an agent");
  const comment = await request(null, "add_task_comment", { taskId: second.id, body: "Workspace comment" });
  check(!comment.error, "Workspace comment failed");
  const update = await request(null, "update_task_comment", { taskId: second.id, commentId: comment.result.id, body: "Revised from workspace" });
  check(!update.error && storedTasks().find((task: any) => task.id === second.id).comments[0].body === "Revised from workspace", "Comment update not saved");
  const selectedByWorkspace = await request(null, "update_task", { taskId: second.id, agentId: createdRole.result.id });
  check(!selectedByWorkspace.error && selectedByWorkspace.result.agent.id === createdRole.result.id, "Workspace cannot select a task agent role");
  const start = await request(null, "start_task_run", { taskId: first.id, prompt: "Coordinate the other tasks", mode: "plan" });
  check(!start.error && sends.length === 2 && sends[1].taskId === first.id, "Workspace cannot start task agent directly");
  const beforeLockedConfig = storage[taskStorageKey(repo.rootPath)];
  check((await request(null, "update_task", { taskId: first.id, title: "Must not change", location: "worktree", startPoint: { kind: "branch", branch: "main" } })).error, "Started task accepted execution changes");
  check(storage[taskStorageKey(repo.rootPath)] === beforeLockedConfig, "Locked update changed task metadata");
  const taskRoles = await request(first.id, "get_agents", {});
  check(!taskRoles.error && taskRoles.result.length === 2, "Task cannot list saved agents");
  const taskRole = await request(first.id, "get_agent", { agentId: createdRole.result.id });
  check(!taskRole.error && taskRole.result.prompt === "Review changes", "Task cannot read a saved agent");
  const disposableRole = await request(null, "create_agent", { title: "Disposable role", prompt: "Keep the task snapshot" });
  const disposablePlaybook = await request(first.id, "create_playbook", { title: "Disposable playbook", prompt: "Do work" });
  const snapshotTask = await request(null, "create_task", { title: "Role snapshot", agentId: disposableRole.result.id });
  check(!snapshotTask.error && !disposablePlaybook.error, "Could not prepare deletion fixtures");
  const deletedRole = await request(first.id, "delete_agent", { agentId: disposableRole.result.id });
  const deletedPlaybook = await request(null, "delete_playbook", { playbookId: disposablePlaybook.result.id });
  check(deletedRole.result?.deleted && deletedPlaybook.result?.deleted, "Task and workspace must delete saved library items");
  check(!(await request(null, "get_agents", {})).result.some((agent: any) => agent.id === disposableRole.result.id), "Deleted agent remains in the library");
  check(!(await request(first.id, "get_playbooks", {})).result.some((playbook: any) => playbook.id === disposablePlaybook.result.id), "Deleted playbook remains in the library");
  check((await request(null, "get_task", { taskId: snapshotTask.result.id })).result.agent.prompt === "Keep the task snapshot", "Deleting a role changed the task snapshot");
  check((await request(null, "delete_agent", { agentId: disposableRole.result.id })).error && (await request(first.id, "delete_playbook", { playbookId: disposablePlaybook.result.id })).error, "Deleting missing items must fail");
  check((await request(null, "delete_agent", { agentId: savedAgent.id, extra: true })).error, "Delete must reject unknown arguments");
  const updatedRole = await request(first.id, "update_agent", { agentId: savedAgent.id, prompt: "Prioritize goals" });
  check(!updatedRole.error && updatedRole.result.title === savedAgent.title && JSON.parse(storage["chaoticreview.agents"])[0].prompt === "Prioritize goals", "Task agent edit not persisted");
  check(storedTasks()[0].chatAgent.prompt === savedAgent.prompt, "Saved-role edit changed an existing task chat role");
  const taskCreatedRole = await request(first.id, "create_agent", { title: "Task author", prompt: "Write tasks" });
  check(!taskCreatedRole.error, "Task cannot create saved agents");
  const taskTemplate = await request(first.id, "get_playbook", { playbookId: createdTemplate.result.id });
  check(!taskTemplate.error && taskTemplate.result.description === "Created by workspace", "Task cannot read workspace playbook edits");
  const taskCreatedTemplate = await request(first.id, "create_playbook", { title: "Task audit", prompt: "Audit all" });
  check(!taskCreatedTemplate.error, "Task cannot create playbooks");
  const taskUpdatedTemplate = await request(first.id, "update_playbook", { playbookId: createdTemplate.result.id, title: "Task audit with area", variables: [{ name: "AREA", label: "Area", type: "multiLine" }] });
  check(!taskUpdatedTemplate.error && taskUpdatedTemplate.result.variables[0].id === createdTemplate.result.variables[0].id, "Task playbook edit lost the variable ID");
  const workspaceUpdatedRole = await request(null, "update_agent", { agentId: taskCreatedRole.result.id, title: "Workspace author" });
  check(!workspaceUpdatedRole.error && workspaceUpdatedRole.result.prompt === "Write tasks", "Workspace cannot update task-created roles");
  const beforeInvalid = storage["chaoticreview.review-playbooks"];
  for (const [name, args] of [
    ["update_playbook", { playbookId: createdTemplate.result.id, variables: [{ name: "INVALID!", label: "Area", type: "singleLine" }] }],
    ["update_playbook", { playbookId: createdTemplate.result.id, prompt: "" }],
    ["update_playbook", { playbookId: createdTemplate.result.id }],
    ["update_playbook", { playbookId: "missing", title: "Missing" }],
    ["update_agent", { agentId: savedAgent.id, title: null }],
    ["update_agent", { agentId: savedAgent.id, shell: "no" }],
    ["update_agent", { agentId: savedAgent.id }],
    ["get_agent", { agentId: "missing" }],
  ] as const) check((await request(first.id, name, args)).error, `${name} accepted invalid input`);
  check(storage["chaoticreview.review-playbooks"] === beforeInvalid, "Invalid library edits changed persisted data");
  failLibraryWrite = true;
  const failedLibraryWrite = await request(first.id, "update_agent", { agentId: savedAgent.id, prompt: "Uncertain save" });
  check(failedLibraryWrite.error?.includes("uncertain"), `Library write failure was reported as success: ${JSON.stringify(failedLibraryWrite)}`);
  failLibraryWrite = false;
  await act(async () => {
    fileStore.setItem("chaoticreview.agents", storage["chaoticreview.agents"]);
    window.dispatchEvent(new StorageEvent("storage", { key: "chaoticreview.agents", newValue: storage["chaoticreview.agents"] }));
    await fileStore.flush();
  });
  await settle();
  await request(first.id, "update_task_queue", { taskId: third.id, paused: true });
  const idleQueued = await request(first.id, "start_task_run", { taskId: third.id, prompt: "Keep this queued prompt" });
  check(!idleQueued.error && sends.length === 2, "Paused idle task unexpectedly started");
  const idleQueueRoleChange = await request(first.id, "update_task", { taskId: third.id, agentId: null });
  check(idleQueueRoleChange.error?.includes("queued") && storedTasks().find((task: any) => task.id === third.id).chatAgent.id === savedAgent.id, "Role switch changed an idle task with queued prompts");
  const sameQueuedRole = await request(first.id, "update_task", { taskId: third.id, agentId: savedAgent.id });
  // The saved owner prompt changed above, so selecting its latest snapshot is a role change too.
  check(sameQueuedRole.error?.includes("queued"), "Refreshing the same role bypassed queued-prompt protection");
  await request(first.id, "update_task_queue", { taskId: third.id, removeMessageIds: [idleQueued.result.messageId], paused: false });
  const selectedByTask = await request(first.id, "update_task", { taskId: third.id, agentId: createdRole.result.id });
  check(!selectedByTask.error && selectedByTask.result.agent.id === createdRole.result.id, "Task agent cannot select another task's agent role");
  const runningRoleChange = await request(null, "update_task", { taskId: first.id, agentId: createdRole.result.id });
  check(runningRoleChange.error && storedTasks()[0].chatAgent.prompt === savedAgent.prompt, "Role switch changed a running conversation");
  const other = await request(first.id, "get_task", { taskId: second.id });
  check(!other.error && other.result.comments[0].body === "Revised from workspace" && Array.isArray(other.result.chatMessages), "Task cannot read another task");
  const fromTask = await request(first.id, "add_task_comment", { taskId: second.id, body: "Task A comments on Task B" });
  check(!fromTask.error, "Task-to-task comment failed");
  const changedByTask = await request(first.id, "update_task_comment", { taskId: second.id, commentId: comment.result.id, body: "Revised from task" });
  check(!changedByTask.error, "Task-to-task comment update failed");
  check(other.result.agent.prompt === "Review changes", "Task details omit the selected prompt snapshot");
  const next = await request(first.id, "start_task_run", { taskId: second.id, prompt: "Implement the delegated change" });
  check(!next.error && sends.length === 3 && sends[2].taskId === second.id && preparations.length === 1, "Task cannot start another task agent");
  check(sends[2].agentPrompt === "Review changes", "Delegation ignored the selected agent template");
  check(sends[2].model === "model-a" && sends[2].effort === "high", "Delegation ignored the target role's model or effort");
  check(storedTasks().find((task: any) => task.id === first.id).attachments.length === 1, "Delegation consumed existing draft attachments");
  const cycle = await request(second.id, "start_task_run", { taskId: first.id, prompt: "Start the parent again" });
  check(cycle.error?.includes("cycle") && sends.length === 3, "Reciprocal delegation cycle was allowed");
  const queued = await request(first.id, "start_task_run", { taskId: second.id, prompt: "Follow-up while running" });
  check(!queued.error && sends.length === 3 && JSON.parse(storage["chaoticreview.chat-queues"])[JSON.stringify([repo.rootPath, "task", second.id])].length === 1, "Running task prompt was not queued");
  const queuedRoleChange = await request(first.id, "update_task", { taskId: second.id, agentId: null });
  check(queuedRoleChange.error && storedTasks().find((task: any) => task.id === second.id).chatAgent.id === createdRole.result.id, "Role switch changed a queued conversation");
  const duplicate = await request(first.id, "start_task_run", { taskId: second.id, prompt: "Follow-up while running" }, queued.operationId);
  check(!duplicate.error && JSON.parse(storage["chaoticreview.chat-queues"])[JSON.stringify([repo.rootPath, "task", second.id])].length === 1, "Repeated operation duplicated the queue");
  const stopped = await request(first.id, "stop_task_run", { taskId: second.id });
  check(!stopped.error && stopped.result.queuePaused && cancelled.includes("run-3"), "Stopping task did not cancel the run and pause its queue");
  await event(2, { kind: "cancelled", message: "Cancelled by coordinator" });
  const lightweight = await request(first.id, "get_task_execution", { taskId: second.id });
  check(!lightweight.error && lightweight.result.execution.status === "cancelled" && !lightweight.result.chatMessages && !lightweight.result.drawing, "Waiting must read execution state without copying chat history or drawing assets");
  const result = await request(first.id, "get_task", { taskId: second.id });
  check(result.result.execution.status === "cancelled" && result.result.execution.queuePaused && sends.length === 3, "Cancelled result or queue pause lost");
  const badPlaybook = await request(first.id, "run_task_playbook", { taskId: third.id, playbookId: "changelog", values: {} });
  check(badPlaybook.error && sends.length === 3, "Missing playbook variables started work");
  const playbook = await request(first.id, "run_task_playbook", { taskId: third.id, playbookId: "changelog", values: { VERSION: "1.0", DETAILS: "Saved canonical prompt" } });
  check(!playbook.error && sends.at(-1).prompt === "Update changelog for 1.0.\nSaved canonical prompt", "Saved playbook was not rendered and run");
  check(usageEvents.some((event) => event.kind === "run" && event.playbook?.id === "changelog" && event.model === sends.at(-1).model), "Accepted delegated playbook start must record usage");
  const resumed = await request(first.id, "update_task_queue", { taskId: second.id, paused: false });
  check(!resumed.error && sends.length === 5 && sends[4].prompt === "Follow-up while running", "Coordinator cannot resume a stopped task queue");
  const paused = await request(first.id, "update_task_queue", { taskId: second.id, paused: true });
  check(!paused.error && paused.result.queuePaused, "Cannot pause another task queue");
  const toRemove = await request(first.id, "start_task_run", { taskId: second.id, prompt: "Remove this queued prompt" });
  const removed = await request(first.id, "update_task_queue", { taskId: second.id, removeMessageIds: [toRemove.result.messageId] });
  check(!removed.error && !removed.result.queuedMessageIds.length, "Cannot remove a queued task prompt");
  const bad = await request(first.id, "update_task", { taskId: second.id, parentId: "unknown" });
  check(bad.error, "Invalid hierarchy accepted");
  for (const name of ["get_lanes", "update_lane", "retry_lane_task"]) {
    const removedTool = await request(null, name, {});
    check(removedTool.error?.includes("Unknown task control tool"), `${name} must no longer be available`);
  }
  const runningDelete = await request(null, "delete_task", { taskId: first.id });
  check(runningDelete.error?.includes("running"), "Running parent task was deletable");
  pending.add("delete-cancel");
  await act(async () => emit("task-control-request", { repositoryRoot: repo.rootPath, operationId: "delete-cancel", callerTaskId: null, name: "delete_task", arguments: { taskId: id } })); await settle();
  check(document.querySelector('[role="alertdialog"]') || document.querySelector('[role="dialog"]'), "Task deletion skipped its confirmation");
  await click(button("Cancel"));
  check(acknowledgements.find((entry) => entry.operationId === "delete-cancel")?.result.deleted === false && storedTasks().some((task: any) => task.id === id), "Declining deletion lost the task");
  const missing = await request(null, "get_task", { taskId: "outside-repository" });
  check(missing.error, "Foreign task accepted");
  const missingRole = await request(first.id, "handoff_task_agent", { agentId: "missing", prompt: "Review" });
  check(missingRole.error && sends.length === 5, "Missing handoff role must not start an agent");
  const handoff = await request(first.id, "handoff_task_agent", { agentId: createdRole.result.id, prompt: "Review the result" });
  check(!handoff.error && handoff.result.status === "queued" && sends.length === 5, `Handoff must wait for the calling agent: ${JSON.stringify(handoff)}`);
  const duplicateHandoff = await request(first.id, "handoff_task_agent", { agentId: createdRole.result.id, prompt: "Review again" });
  check(duplicateHandoff.error && sends.length === 5, "A second handoff must not replace or duplicate the queue");
  await event(1, { kind: "assistantMessageCompleted", finalText: "Coordinator finished" });
  holdHandoffWrite = true;
  rejectHandoffStart = true;
  await event(1, { kind: "completed" });
  check(releaseHandoffWrite && handoffStartAttempts === 0, "Handoff must not start before the start marker is saved");
  holdHandoffWrite = false;
  await act(async () => { releaseHandoffWrite!(); });
  const rejectedHandoff = await request(null, "get_task_pipeline_run", { taskId: first.id, runId: handoff.result.runId });
  check(rejectedHandoff.result.status === "failed" && rejectedHandoff.result.queuePaused && rejectedHandoff.result.error === "Native validation rejected the handoff", "A confirmed native rejection must remain retryable");
  rejectHandoffStart = false;
  await request(null, "update_task_queue", { taskId: first.id, paused: false });
  check(sends.length === 6 && sends[5].taskId === first.id && sends[5].agentPrompt === "Review changes", "Handoff did not start the selected role in the same task");
  check(sends[5].collaborationMode === "plan", "Handoff left the originating turn's Plan mode");
  check(sends[5].prompt.includes("Review the result") && sends[5].prompt.includes("Coordinator finished"), "Handoff lost its prompt or prior conversation");
  await event(5, { kind: "failed", message: "Review failed" });
  const failedHandoff = await request(null, "get_task_pipeline_run", { taskId: first.id, runId: handoff.result.runId });
  check(failedHandoff.result.status === "failed" && failedHandoff.result.queuePaused && sends.length === 6, "A failed handoff must wait for an explicit retry");
  await request(null, "update_task_queue", { taskId: first.id, paused: false });
  check(sends.length === 7 && sends[6].taskId === first.id && sends[6].prompt === "Review the result" && sends[6].collaborationMode === "plan", "The handoff retry must reuse the queued prompt and mode");
  await event(6, { kind: "assistantMessageCompleted", finalText: "Review finished after retry" });
  await event(6, { kind: "completed" });
  const handoffTask = await request(null, "get_task", { taskId: first.id });
  const handoffPrompts = handoffTask.result.chatMessages.filter((entry: any) => entry.id === handoff.result.messageId);
  check(handoffPrompts.length === 1 && handoffPrompts[0].runStatus === "completed" && !handoffPrompts[0].runError, "Retry duplicated the prompt or kept its old error");
  check(handoffTask.result.chatMessages.some((entry: any) => entry.body === "Coordinate the other tasks") && handoffTask.result.chatMessages.some((entry: any) => entry.body === "Review the result"), "Handoff lost visible chat history");
  check(handoffTask.result.chatMessages.some((entry: any) => entry.id === "history-0"), "Handoff lost older chat history");
  const handoffRun = await request(null, "get_task_pipeline_run", { taskId: first.id, runId: handoff.result.runId });
  check(handoffRun.result.status === "completed", "Handoff status did not reach completed");
  if (new URLSearchParams(location.search).has("handoff-evidence")) {
    await click(document.querySelector<HTMLAnchorElement>(`a[href="#task=${first.id}"]`)!);
    document.getElementById("result")!.textContent = "PASS: Plan-mode handoff, failed target, explicit retry, and one saved follow-up prompt.";
    await new Promise(() => {});
  }
  const completedRoleChange = await request(null, "update_task", { taskId: first.id, agentId: null });
  check(completedRoleChange.error?.includes("conversation") && storedTasks()[0].chatMessages.length > 0, "Role switch erased completed chat history");
  failWrite = true;
  const failedWrite = await request(null, "create_task", { title: "Unsaved task stays inactive" });
  check(failedWrite.error?.includes("uncertain") && sends.length === 7, "Failed persistence dispatched work or hid the uncertainty");
  failWrite = false;
  const stoppedCaller = await request(first.id, "add_task_comment", { taskId: second.id, body: "Must not run" });
  check(stoppedCaller.error?.includes("stopped"), "Stopped caller could mutate tasks");
  const stoppedLibraryCaller = await request(first.id, "update_agent", { agentId: savedAgent.id, prompt: "Must not save" });
  check(stoppedLibraryCaller.error?.includes("stopped"), "Stopped caller could edit the saved library");
  await click(button("Tasks"));
  await click(button("List"));
  await click(button("Workspace"));
  check(!button("Close task modal"), "Returning to Workspace must not reopen an old task modal");
  await click(document.querySelector<HTMLAnchorElement>(`a[href="#task=${first.id}"]`)!);
  check(button("Workspace")?.getAttribute("aria-pressed") === "true" && button("Close task modal"), "Workspace task links must also open a modal with List selected");
  await click(button("Changes"));
  check(document.querySelector('[role="dialog"]')?.textContent?.includes("Your workspace has no uncommitted changes."), "Workspace task modal must load the task Changes panel");
  await click(button("Detail"));
  const sendCount = sends.length;
  await sendFromComposer("Sent from workspace task modal");
  check(sends.length === sendCount + 1 && sends.at(-1).taskId === first.id, "The workspace task modal must send to the task agent");
  await click(button("Close task modal"));
  check(document.querySelector<HTMLTextAreaElement>('[aria-label="Review Agent message"]')?.value === "Keep my workspace draft", "Sending in the task modal must preserve the workspace draft");
  await event(sends.length - 1, { kind: "completed" });
  check(storedTasks().find((task: any) => task.id === first.id).chatMessages.some((entry: any) => entry.id === "history-0"), "A later task prompt discarded older handoff history");
  const customWorkflow = { ...defaultTaskStatuses, statuses: [...defaultTaskStatuses.statuses, { id: "custom-qa", label: "Quality assurance" }], defaultStatus: "custom-qa" };
  await act(async () => {
    fileStore.setItem(taskStatusStorageKey(repo.rootPath), JSON.stringify(customWorkflow));
    window.dispatchEvent(new StorageEvent("storage", { key: taskStatusStorageKey(repo.rootPath) }));
  }); await settle();
  const startContext = await request(null, "get_task_start_context", {});
  check(startContext.result.defaultStatus === "custom-qa" && startContext.result.statuses.some((status: any) => status.id === "custom-qa"), "Agents must discover configured status IDs and the default");
  const customTask = await request(null, "create_task", { title: "Uses custom default" });
  check(!customTask.error && customTask.result.status === "custom-qa", "Agent-created tasks must use the custom default");
  const customFilter = await request(null, "get_tasks", { status: "custom-qa" });
  check(customFilter.result.tasks.some((task: any) => task.id === customTask.result.id), "Status filters must support custom lanes");
  const customCompletion = await request(null, "update_task", { taskId: customTask.result.id, status: "done" });
  check(!customCompletion.error && customCompletion.result.status === "done", "Custom tasks must preserve normal completion behavior");
  await click(button("Tasks"));
  await click(button("Kanban"));
  const parentTitle = "Numbered UI parent";
  await edit(document.querySelector<HTMLInputElement>('[aria-label="Add task to Inbox"]')!, parentTitle);
  await click(button("Create task in Inbox"));
  await act(async () => { await fileStore.flush(); });
  const parent = storedTasks().find((task: any) => task.title === parentTitle);
  check(Number.isSafeInteger(parent?.number), "UI task creation must save a task number");
  const parentBadge = [...document.querySelectorAll<HTMLElement>(".task-number")].find((badge) => visible(badge) && badge.textContent === `#${parent.number}`)!;
  const parentCard = parentBadge.closest<HTMLElement>(".task-board-card")!;
  await click(button(`Options for ${parentTitle}`));
  await click([...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((item) => visible(item) && item.textContent?.trim() === "Add subtask")!);
  const childInput = document.querySelector<HTMLInputElement>(`[aria-label="New subtask for ${parentTitle}"]`)!;
  await edit(childInput, "Numbered UI child");
  await click(childInput.form!.querySelector('button[type="submit"]')!);
  await act(async () => { await fileStore.flush(); });
  const child = storedTasks().find((task: any) => task.title === "Numbered UI child");
  check(child?.parentId === parent.id && child.number === parent.number + 1, "UI subtask must retain the parent UUID and receive the next number");
  await click(parentCard);
  const titleField = document.querySelector<HTMLInputElement>('[role="dialog"] .task-details-title-input')!;
  await edit(titleField, "Renamed UI parent");
  await act(async () => { titleField.blur(); await fileStore.flush(); });
  const renamed = storedTasks().find((task: any) => task.id === parent.id);
  check(renamed?.title === "Renamed UI parent" && renamed.number === parent.number && titleField.value === renamed.title, "Editing must persist only the title and preserve the number");
  check(document.querySelector('[role="dialog"] .task-modal-title')?.textContent === `Renamed UI parent #${parent.number}`, "The modal header must update the title without changing the number");
  check(!fileStore.keys().some((key) => key.startsWith("chaoticreview.lane-automation:")), "Lane data must not be recreated");
  await fileStore.flush();
  const sendsBeforeReload = sends.length;
  const preparationsBeforeReload = preparations.length;
  await act(async () => root.unmount());
  await initializeFileStore();
  fixtureRoot = createRoot(document.getElementById("root")!);
  await act(async () => fixtureRoot!.render(<App />)); await settle();
  for (const entry of [observer, coding, review, localReview]) {
    const read = await request(null, "get_task", { taskId: entry.result.id });
    check(!read.error && !read.result.started && JSON.stringify(read.result.worktreeStart) === JSON.stringify(entry.result.worktreeStart) && read.result.newBranchName === entry.result.newBranchName, "Configuration did not survive reload");
  }
  check(sends.length === sendsBeforeReload && preparations.length === preparationsBeforeReload, "Reload started task work");
  const schedulePrompt = "Send a Telegram message only if triage finds a new blocker.";
  const dueAt = Date.now() - 1000;
  scheduled = { id: "telegram-schedule", repositoryRoot: repo.rootPath, taskId: localReview.result.id, title: "Notify about blockers", prompt: schedulePrompt, runAt: dueAt, intervalMinutes: null, enabled: true, nextRunAt: dueAt, runNowRequested: false, pauseReason: null, latestRun: null };
  await act(async () => { await emit("prompt-schedules-changed"); });
  await settle();
  const scheduledSend = sends[sendsBeforeReload];
  check(sends.length === sendsBeforeReload + 1 && scheduledSend?.prompt === schedulePrompt && scheduledSend?.taskId === localReview.result.id && scheduledSend?.taskLocation === "worktree" && !scheduledSend?.telegramConnectionId, "Scheduled Telegram request did not enter the ordinary worktree task agent path without an inbound Telegram message");
  await event(sendsBeforeReload, { kind: "assistantMessageCompleted", finalText: "No new blockers." });
  await event(sendsBeforeReload, { kind: "completed" });
  check((scheduled as PromptSchedule).latestRun?.status === "completed", "Scheduled Telegram request did not complete as a regular task run");
  check(!failures.length, `Unexpected IPC commands: ${failures.join(", ")}`);
  document.getElementById("result")!.textContent = "PASS: task control, worktree setup and queues, role and repository isolation, playbooks and handoff, and scheduled Telegram prompt through the regular worktree agent path without inbound Telegram.";
} catch (error) {
  document.getElementById("result")!.textContent = `FAIL: ${error instanceof Error ? error.stack : error}`;
} finally {
  if (!new URLSearchParams(location.search).has("preview")) await act(async () => fixtureRoot?.unmount());
}
