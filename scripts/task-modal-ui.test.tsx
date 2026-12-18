// Open /scripts/task-modal-ui.html through Vite. Uses the real App with synthetic IPC and storage.
import { act } from "react";
import { convertToExcalidrawElements } from "@excalidraw/excalidraw";
import { createRoot } from "react-dom/client";
import { mockConvertFileSrc, mockWindows } from "@tauri-apps/api/mocks";
import { mockIPC } from "./mockTauri";
import { emit, listen } from "@tauri-apps/api/event";
import { initializeFileStore } from "../src/fileStore";
import { taskStorageKey, normalizeTask, taskBoardStatus } from "../src/tasks";
import App from "../src/App";
let fixtureRoot: ReturnType<typeof createRoot> | undefined;

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
const chatScrollCheck = location.pathname.endsWith("/chat-scroll-ui.html");
const agentsCheck = location.pathname.endsWith("/agents-ui.html");
const notificationCheck = location.pathname.endsWith("/notification-ui.html");
const composerFocusCheck = location.pathname.endsWith("/composer-focus-ui.html");
const repo = { rootPath: "/synthetic-repository", name: "Monthly Report", currentBranch: "main", hasOrigin: true };
let currentRepository = repo;
const comparison = { mode: "workingCopy", baseRef: null, compareRef: null, baseOid: "a".repeat(40), baseCommitOid: "a".repeat(40), compareCommitOid: "a".repeat(40), snapshotId: "snapshot", files: [] };
let savedReview: any = null;
const taskControlResults: { operationId: string; result: { id: string } | null; error: string | null }[] = [];
let baseBranchExists = true;
let releaseWorkingCopy: (() => void) | undefined;
let releaseWorkingCopyReview: (() => void) | undefined;
let taskComparison = { ...comparison, baseRef: "main", files: [
  { path: "src/report.ts", oldPath: null, status: "modified", snapshotId: "report", additions: 10, deletions: 2, binary: false },
  { path: "assets/report.png", oldPath: null, status: "added", snapshotId: "image", additions: null, deletions: null, binary: true },
] };
let effectiveBaseRef: string | null = null;
const changeReads: any[] = [];
const diffReads: any[] = [];
const fixtureBranch = new URLSearchParams(location.search).has("long-branch") ? "lotse/task/09c6ed5b-80e3-4999-8536-1ef092735adb" : "feature/monthly-report";
const longDiffLine = `+${"x".repeat(2000)}\n`;
const diffTail = " last context line";
const largePatch = `@@ -1,5202 +1,5202 @@\n-old\n${longDiffLine}${" context\n-old\n+new\n".repeat(2600)}${diffTail}\n`;
const savedDiff = { path: "src/saved.ts", kind: "update", patch: new URLSearchParams(location.search).has("visual-diff") ? "@@ -25,3 +25,4 @@\n function total() {\n-  return oldValue;\n+  const value = 42;\n+  return value;\n }\n" : largePatch };
const liveDiff = { ...savedDiff, path: "src/live.ts" };
const task = normalizeTask({ id: "12345678-1234-1234-1234-123456789abc", title: "Monthly Report", manualStatus: "inbox", description: "## Monthly report\n\nReview the changes alongside the agent conversation.\n\n" + "A longer task description with details to review.\n\n".repeat(30), location: "worktree", worktree: { branch: fixtureBranch, baseOid: comparison.baseOid, baseBranch: "main" }, startDate: "2026-10-28", deadline: "2026-10-30", unreadAgentResult: true,
  comments: [{ id: "review-comment", author: "user", body: "- [ ] Review the report\n" + "- Keep the comment visible while reading.\n".repeat(100), createdAt: 1_793_174_400_000 }],
  chatMessages: [
    { id: "response", role: "assistant", body: "The monthly report is ready for review. Open Changes to inspect it while we continue here." + (chatScrollCheck ? "\n\nInline `savedCode` stays inline.\n\n```swift\n" + "    let savedCode = true\n".repeat(30) + "    // " + "Long code line ".repeat(30) + "\n```" : ""), createdAt: "2026-10-28T12:00:00Z", selection: null, snapshotId: null, suggestions: [], contexts: [] },
    { id: "follow-up", role: "user", body: "Thanks, check the totals too.", createdAt: "2026-10-28T12:01:00Z", selection: null, snapshotId: null, suggestions: [], contexts: [] },
    { id: "latest-response", role: "assistant", body: "The totals are correct.", final: true, createdAt: "2026-10-28T12:02:00Z", selection: null, snapshotId: null, suggestions: [], contexts: [], appliedDiffs: chatScrollCheck ? [savedDiff] : undefined },
  ] })!;
const storage: Record<string, string> = {
  "chaoticreview.auth-onboarding-v1": "complete",
  "chaoticreview.task-plan-mode-default": "true",
  "chaoticreview.chat-defaults": JSON.stringify({ default: { model: "synthetic-default", effort: "low" }, plan: { model: "synthetic-plan", effort: "high" } }),
  [taskStorageKey(repo.rootPath)]: JSON.stringify([task]),
  "chaoticreview.task-view": JSON.stringify({ [repo.rootPath]: composerFocusCheck ? "list" : "kanban" }),
  "chaoticreview.task-board-tabs": JSON.stringify({ [repo.rootPath]: { [task.id]: "chat" } }),
};
if (agentsCheck) {
  storage["chaoticreview.agents"] = JSON.stringify([{ id: "owner", title: "Product Owner", prompt: "Act as an Agile Product Owner.", approvalMode: "user" }]);
  storage["chaoticreview.chat-queues"] = JSON.stringify({ [JSON.stringify([repo.rootPath, "task", task.id])]: [{ id: "queued", body: "Old queued prompt", context: { mode: "auto", attachments: [] }, selection: null, mode: "default", model: "synthetic-default", effort: "low" }] });
}
const browserViews: any[] = [];
let browserHideGate: Promise<void> | undefined;
let browserUrl = "";
const browserState = () => ({ repositoryRoot: repo.rootPath, taskId: task.id, url: browserUrl, title: "", loading: false, error: null, canGoBack: !!browserUrl, canGoForward: false });
const merges: any[] = [];
let mergeTargets = [["main", comparison.baseOid]];
let taskWrites = 0;
let contextWrites = 0;
let agentSend: any;
let mcpTasks: any[] = [];
let notificationAction: (event: any) => void;
let branchComparisonAttempts = 0;
const windowActions: string[] = [];
mockWindows("main");
mockConvertFileSrc("macos");
mockIPC(async (command, args: any) => {
  if (command === "task_control_active") return true;
  if (command === "task_control_ack") { taskControlResults.push(args); return; }
  if (command === "task_sandbox_supported" || command === "task_browser_supported") return true;
  if (command === "prepare_task_sandbox") return { token: "sandbox-tab-fixture", url: "about:blank" };
  if (command === "release_task_sandbox") return;
  if (command === "task_browser_hide") { browserViews.push({ visible: false }); await browserHideGate; return; }
  if (command === "task_browser_view") { browserViews.push(args); return args.visible ? browserState() : null; }
  if (command === "task_browser_action") { browserUrl = "https://example.com/"; return browserState(); }
  if (command === "load_ai_settings") return { activeProvider: "openrouter", providers: [{ id: "openrouter", name: "OpenRouter", baseUrl: "https://openrouter.ai/api/v1", envKey: "OPENROUTER_API_KEY" }], repositoryProviders: {}, ripgrepAvailable: true, mcpUrl: "" };
  if (command === "load_frontend_storage") return storage;
  if (command === "set_frontend_storage") { if (args.key === taskStorageKey(repo.rootPath)) taskWrites++; storage[args.key] = args.value; return; }
  if (command === "set_mcp_context") { contextWrites++; mcpTasks = args.tasks; return; }
  if (command === "current_repository" || command === "refresh_repository") return currentRepository;
  if (command === "list_branch_refs") return { refs: ["main", ...(baseBranchExists ? ["develop"] : []), "feature/monthly-report"], remoteRefs: ["origin/main", "origin/develop"], defaultBase: "main", pullCount: 0, pushCount: 0 };
  if (command === "compare_working_copy") {
    if (!baseBranchExists && !releaseWorkingCopy) await new Promise<void>((resolve) => { releaseWorkingCopy = resolve; });
    return comparison;
  }
  if ((notificationCheck || composerFocusCheck) && command === "compare_branches") {
    if (notificationCheck && ++branchComparisonAttempts === 1) throw new Error("Could not compare branches.");
    return { ...comparison, mode: "branch", baseRef: args.baseRef, compareRef: args.compareRef, compareCommitOid: comparison.baseOid };
  }
  if (command === "load_review") {
    if (agentsCheck) return savedReview;
    if (composerFocusCheck && args.mode === "workingCopy") {
      if (!baseBranchExists) await new Promise<void>((resolve) => { releaseWorkingCopyReview = resolve; });
      return {
        ...comparison, repoPath: repo.rootPath, comments: [], approvedFiles: [],
        chatMessages: [{ ...task.chatMessages[0], body: `[Open monthly report](#task=${task.id})` }],
      };
    }
    return null;
  }
  if (command === "github_connection") return null;
  if (command === "scheduler_list" || command === "list_memory") return [];
  if (command === "agent_models") return [{ model: "gpt-5.6-terra", displayName: "Original" }, { model: "synthetic-default", displayName: "Default" }, { model: "synthetic-plan", displayName: "Plan" }];
  if (command === "ai_chat_send") { agentSend = args; return { requestId: "plan-check", threadId: "plan-thread", turnId: "plan-turn" }; }
  if (command === "load_task_changes") { changeReads.push(args); return { comparison: { ...taskComparison, baseRef: effectiveBaseRef ?? args.baseRef ?? "main" }, stagedFiles: [taskComparison.files[0]], unstagedFiles: taskComparison.files, commits: [{ oid: "b".repeat(40), parentOid: comparison.baseOid, remergeDiff: false, subject: "Improve report", pushStatus: false, files: [taskComparison.files[0]] }], upstream: "origin/feature", pendingSnapshotId: "snapshot", pendingFiles: true, committedChanges: true, headOid: comparison.baseOid, squashMessage: "Squash task" }; }
  if (command === "load_task_section_diff") { diffReads.push(args.input); return { path: args.input.path, oldPath: null, hunks: [{ header: "@@ -1 +1 @@", rows: [{ kind: "changed", old: { lineNumber: 1, text: "before" }, new: { lineNumber: 1, text: "after" } }] }] }; }
  if (command === "list_merge_targets") return mergeTargets;
  if (command === "merge_task_worktree") { merges.push(args); return "b".repeat(40); }
  if (command === "task_git_status") return { repository: { ...repo, currentBranch: fixtureBranch }, upstream: `origin/${fixtureBranch}`, pullCount: 0, pushCount: 0, dirty: false };
  if (command === "plugin:window|scale_factor") return 1;
  if (command === "plugin:window|theme") return "light";
  if (command === "plugin:window|is_maximized") return false;
  if (command === "plugin:notification|is_permission_granted") return true;
  if (command === "plugin:notification|register_listener") { notificationAction = args.handler.onmessage; return; }
  if (command === "plugin:notification|register_action_types") return;
  if (command === "notification_target_window") return args.repositoryRoot === repo.rootPath ? "main" : args.originalWindow;
  if (command === "plugin:notification|remove_listener") return;
  if (command === "plugin:window|outer_size" || command === "plugin:window|inner_size") return { width: innerWidth, height: innerHeight };
  if (command.startsWith("plugin:window|")) { windowActions.push(command); return; }
  if (command === "save_review") { if (agentsCheck) savedReview = args.session; return; }
  if (command === "set_mcp_context") return;
  throw new Error(`Unexpected IPC command: ${command}`);
}, { shouldMockEvents: true });
const check = (condition: unknown, message: string) => { if (!condition) throw new Error(message); };
const settle = async () => { await act(async () => { await new Promise((resolve) => setTimeout(resolve, 350)); }); };
const waitFor = async (condition: () => boolean, message: string) => {
  const end = performance.now() + 20_000;
  while (!condition() && performance.now() < end) await act(async () => { await new Promise((resolve) => setTimeout(resolve, 30)); });
  check(condition(), message);
};
const visible = (element: Element | null) => !!element && element.getBoundingClientRect().height > 0 && element.getBoundingClientRect().width > 0;
const button = (name: string) => [...document.querySelectorAll<HTMLButtonElement>("button")].find((element) => element.textContent?.trim() === name && visible(element))!;
const click = async (element: HTMLElement) => { check(element, "Missing control"); await act(async () => { element.focus(); element.click(); }); await settle(); };
const dialog = () => document.querySelector<HTMLElement>('[role="dialog"][data-slot="dialog-content"]')!;
const chat = () => dialog()?.querySelector<HTMLElement>('[aria-label="Task chat"]')!;
const tab = (name: string) => [...dialog().querySelectorAll<HTMLButtonElement>('[role="tab"]')].find((element) => element.textContent?.startsWith(name))!;
const composer = () => chat().querySelector<HTMLTextAreaElement>('[aria-label="Review Agent message"]')!;
const assertComposerRow = () => {
  const surface = composer().closest<HTMLElement>(".ios-chat-composer")!;
  const controls = surface.querySelector<HTMLElement>(".ios-chat-controls")!;
  const toolbar = controls.parentElement!;
  const originalStyle = surface.style.cssText;
  try {
    for (const width of [660, 400, 240, 160]) {
      surface.style.width = `${width}px`;
      surface.style.maxWidth = "none";
      const bounds = toolbar.getBoundingClientRect();
      check(bounds.height <= 32, `${width}px: composer controls must occupy one row`);
      for (const button of toolbar.querySelectorAll<HTMLElement>(":scope > button, .ios-chat-controls > button")) {
        const rect = button.getBoundingClientRect();
        check(Math.abs(rect.top + rect.height / 2 - bounds.top - bounds.height / 2) < 1, `${width}px: composer control wrapped`);
        if (button.parentElement === toolbar) check(rect.left >= bounds.left && rect.right <= bounds.right + 1, `${width}px: add/send/stop must stay visible`);
      }
    }
  } finally { surface.style.cssText = originalStyle; }
};
const assertSplit = () => {
  const left = chat().previousElementSibling!.getBoundingClientRect();
  const right = chat().getBoundingClientRect();
  check(visible(chat()) && right.left >= left.right - 1 && Math.abs(right.top - left.top) < 1, "Chat must stay to the right of details/changes");
  check(Math.abs(left.width - right.width * 1.618) < 1, "Details must use the larger golden-ratio share, with chat in the smaller share");
  check(Math.abs(dialog().getBoundingClientRect().width - Math.min(innerWidth * .94, 1800)) < 2, "Modal must adapt to the viewport up to 1800px");
  check(getComputedStyle(dialog()).maxWidth === "1800px", "Large windows must retain the sensible modal width cap");
  check(visible(dialog().querySelector('[aria-label="Task Git"]')), "Git toolbar must remain visible above both columns");
  const bounds = dialog().getBoundingClientRect();
  check(bounds.left >= 0 && bounds.top >= 0 && bounds.right <= innerWidth && bounds.bottom <= innerHeight, "The task dialog must stay inside narrow windows");
  const header = dialog().querySelector<HTMLElement>('.task-modal-toolbar')!;
  check(header.getBoundingClientRect().height <= 72 && Math.abs(left.top - header.getBoundingClientRect().bottom) < 1, "A single compact header must lead straight into both columns");
  check(!chat().querySelector('.ios-chat-header') && header.contains(dialog().querySelector('[aria-label="Task Git"]')), "Git actions and chat controls must not add header rows");
};
const changesPanel = () => dialog().querySelector<HTMLElement>('[aria-label="Task changes"]')!;
const fileToggle = () => [...changesPanel().querySelectorAll<HTMLButtonElement>('.task-changes-file-toggle')].find((element) => element.textContent?.includes("src/report.ts"))!;
const chooseBase = async (branch: string) => {
  await click(changesPanel().querySelector<HTMLElement>('[aria-label="Comparison base branch"]')!);
  await click([...document.querySelectorAll<HTMLElement>('[role="option"]')].find((element) => element.textContent?.trim() === branch)!);
};
async function checkChanges() {
  const checkMergeTarget = async (expected: string) => {
    await click(button("Merge…"));
    check(document.querySelector('[aria-label="Target branch"] [data-slot="select-value"]')?.textContent === expected, `Merge must default to ${expected}, independently of the effective tracking ref`);
    await click(button("Cancel"));
  };
  check(changesPanel().querySelector('.task-changes-branches')?.textContent?.includes("main"), "The current comparison base must be visible");
  check(changesPanel().querySelectorAll('.task-change-group').length === 2, "Uncommitted and commit changes must be separated");
  check(changesPanel().textContent?.includes("Not on upstream"), "Commit status must use the upstream reference");
  await click(fileToggle());
  check(fileToggle().getAttribute("aria-expanded") === "true" && changesPanel().querySelector('.codemirror-task-diff'), "Changed files must expand into their diff");
  check(changesPanel().textContent?.includes("Index → Working tree"), "Unstaged diff must show its comparison basis");
  const staged = [...changesPanel().querySelectorAll<HTMLButtonElement>('.task-changes-file-toggle')].find((item) => item.textContent?.includes("Staged"))!;
  await click(staged);
  check(changesPanel().textContent?.includes("HEAD → Index"), "Staged diff must show its comparison basis");
  const committed = changesPanel().querySelectorAll('.task-change-group')[1].querySelector<HTMLButtonElement>('.task-changes-file-toggle')!;
  await click(committed);
  check(changesPanel().textContent?.includes("Parent → bbbbbbb"), "Commit diff must show its parent basis");
  mergeTargets = [["develop", comparison.baseOid], ["main", comparison.baseOid]];
  effectiveBaseRef = "central/main";
  await waitFor(() => changesPanel().querySelector('[aria-label="Comparison base branch"] [data-slot="select-value"]')?.textContent === "central/main", "Polling must show the effective tracking ref for the task's default base");
  await checkMergeTarget("main");
  effectiveBaseRef = null;
  await chooseBase("develop");
  check(changeReads.at(-1)?.baseRef === "develop" && changesPanel().querySelector('.task-changes-branches')?.textContent?.includes("develop"), "Base selection must reach IPC and update the header");
  await click(fileToggle());
  check(diffReads.at(-1)?.baseRef === "develop", "File diffs must use the selected live base");
  effectiveBaseRef = "origin/develop";
  const previousDiffReads = diffReads.length;
  taskComparison = { ...taskComparison, baseOid: "b".repeat(40), snapshotId: "updated-base", files: [{ ...taskComparison.files[0], additions: 4, snapshotId: "updated-file" }] };
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 2700)); });
  check(fileToggle().getAttribute("aria-expanded") === "true", "Polling must preserve open files and refresh changed diffs");
  check(fileToggle().textContent?.includes("+4"), "Polling must refresh line totals");
  check(changesPanel().querySelector('[aria-label="Comparison base branch"] [data-slot="select-value"]')?.textContent === "origin/develop", "The header must show the effective fetched base after an external merge");
  check(changesPanel().querySelector('[aria-label="Comparison base branch"]')?.getAttribute("title") === "develop is behind; comparing with origin/develop." && !changesPanel().querySelector('.task-changes-hint'), "Explain the fetched base in the branch tooltip without adding a header row");
  check(changeReads.at(-1)?.baseRef === "develop", "Polling must keep the user's selected base so local refs are reevaluated");
  check(diffReads.length === previousDiffReads + 1 && diffReads.at(-1)?.snapshotId === taskComparison.files[0].snapshotId && diffReads.at(-1)?.baseRef === "develop", "An open file must load a fresh diff with the new snapshot and selected base");

  effectiveBaseRef = "central/main";
  await chooseBase("main");
  check(changesPanel().querySelector('[aria-label="Comparison base branch"] [data-slot="select-value"]')?.textContent === "central/main", "Comparison must still show the effective custom remote");
  await checkMergeTarget("main");
  effectiveBaseRef = "central/release";
  await chooseBase("develop");
  await checkMergeTarget("develop");
  effectiveBaseRef = null;
  await chooseBase("origin/main");
  await checkMergeTarget("main");
  effectiveBaseRef = "origin/develop";
  await chooseBase("develop");
  mergeTargets = [["main", comparison.baseOid]];
}
try {
  await initializeFileStore();
  await act(async () => (fixtureRoot = createRoot(document.getElementById("root")!)).render(<App />)); await settle();
  if (composerFocusCheck) {
    const result = document.getElementById("result")!;
    const writeDraft = async (field: HTMLTextAreaElement, value: string) => {
      await act(async () => {
        field.focus();
        Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(field, value);
        field.dispatchEvent(new Event("input", { bubbles: true }));
        field.setSelectionRange(4, 4);
      });
    };
    const retainsFocus = (field: HTMLTextAreaElement, draft: string) => document.activeElement === field
      && !field.disabled && field.value === draft && field.selectionStart === 4 && field.selectionEnd === 4;
    await click(document.querySelector<HTMLElement>(`a[href="#task=${task.id}"]`)!);
    const taskField = composer();
    const taskDraft = "Task draft keeps its cursor";
    await writeDraft(taskField, taskDraft);
    check(retainsFocus(taskField, taskDraft), "Task composer setup failed");
    result.textContent = "Task dialog: receiving a view change from another repository…";
    await settle();
    await act(async () => { await emit("frontend-storage-changed", {
      key: "chaoticreview.task-view", value: JSON.stringify({ [repo.rootPath]: "list", "/other-repository": "kanban" }), source: "other-window",
    }); });
    await settle();
    const taskFocusPreserved = visible(dialog()) && retainsFocus(taskField, taskDraft);
    result.textContent = `Task dialog after unrelated view change: ${taskFocusPreserved ? "focus preserved" : "focus lost"}`;
    await settle();
    if (visible(dialog())) await click(dialog().querySelector<HTMLButtonElement>('[aria-label="Close task modal"]')!);

    const comparisonSelector = () => document.querySelector<HTMLElement>('[aria-label="Comparison context"]')!;
    await click(comparisonSelector());
    await click([...document.querySelectorAll<HTMLElement>('[role="option"]')].find((option) => option.textContent?.trim() === "develop → main")!);
    const workspaceField = document.querySelector<HTMLTextAreaElement>('[aria-label="Review Agent message"]')!;
    const workspaceDraft = "Workspace draft keeps its cursor";
    await writeDraft(workspaceField, workspaceDraft);
    check(retainsFocus(workspaceField, workspaceDraft), "Workspace composer setup failed");
    result.textContent = "Workspace: waiting for the Working Copy comparison…";
    baseBranchExists = false;
    await act(async () => { await emit("repository-changed", { rootPath: repo.rootPath, paths: [".git/HEAD"] }); });
    await waitFor(() => !!releaseWorkingCopy && !!comparisonSelector().textContent?.includes("Working Copy"), "Working Copy fallback did not start");
    const focusDuringFallback = retainsFocus(workspaceField, workspaceDraft);
    const sendButton = () => document.querySelector<HTMLButtonElement>('[aria-label="Send Review Agent message"]')!;
    const sendBlocked = sendButton().disabled;
    await act(async () => {
      workspaceField.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
    });
    result.textContent = `Working Copy pending: ${focusDuringFallback ? "focus preserved" : "focus lost"}; ${sendBlocked ? "send blocked" : "send enabled"}`;
    await settle();
    await act(async () => releaseWorkingCopy?.());
    await waitFor(() => !!releaseWorkingCopyReview, "Working Copy review did not start loading");
    check(sendButton().disabled && retainsFocus(workspaceField, workspaceDraft), "Loading the new review must keep focus and block Send");
    await act(async () => releaseWorkingCopyReview?.());
    await waitFor(() => !sendButton().disabled, "Composer must allow sending once the Working Copy comparison is ready");
    check(!agentSend, "The pending comparison must not start a run");
    check(sendBlocked, "The pending comparison must disable Send");
    check(taskFocusPreserved && focusDuringFallback && retainsFocus(workspaceField, workspaceDraft),
      `Composer focus: task dialog ${taskFocusPreserved ? "preserved" : "lost"}; fallback ${focusDuringFallback ? "preserved" : "lost"}; after fallback ${retainsFocus(workspaceField, workspaceDraft) ? "preserved" : "lost"}`);
    result.textContent = "PASS: task dialog and Workspace composer keep focus, draft and cursor; Send waits for the new comparison.";
  } else if (new URLSearchParams(location.search).has("drawing-tab-visibility")) {
    await click(button("Tasks"));
    await click(document.querySelector<HTMLElement>(`[aria-label="Drag ${task.title}"]`)!);
    await click(tab("Draw"));
    const zoomActions = () => dialog().querySelector<HTMLElement>('[aria-label="Task drawing"] .zoom-actions');
    const isZoomVisible = () => zoomActions()?.checkVisibility({ opacityProperty: true, visibilityProperty: true });
    await waitFor(() => isZoomVisible() === true, "Draw must show the zoom controls");
    const drawingCanvas = dialog().querySelector('[aria-label="Task drawing"] canvas');
    check(drawingCanvas, "Draw must mount the canvas");
    await click(tab("Detail"));
    dialog().querySelector('[aria-label="Task comments"]')?.scrollIntoView({ block: "start" });
    check(!isZoomVisible(), "Detail must not show the Draw zoom controls");
    await click(tab("Draw"));
    await waitFor(() => isZoomVisible() === true, "Returning to Draw must show the zoom controls again");
    check(dialog().querySelector('[aria-label="Task drawing"] canvas') === drawingCanvas, "Tab switches must retain the drawing canvas");
    await click(tab("Detail"));
    dialog().querySelector('[aria-label="Task comments"]')?.scrollIntoView({ block: "start" });
    document.getElementById("result")!.textContent = "PASS: Draw zoom controls appear only in Draw and the canvas stays mounted.";
  } else if (new URLSearchParams(location.search).has("comment-order")) {
    await click(button("Tasks"));
    await click(document.querySelector<HTMLElement>(`[aria-label="Drag ${task.title}"]`)!);
    await click(tab("Detail"));
    const scrollForm = dialog().querySelector<HTMLElement>(".task-details-form")!;
    const commentSection = scrollForm.querySelector<HTMLElement>('[aria-label="Task comments"]')!;
    const commentSortTrigger = commentSection.querySelector<HTMLButtonElement>('[aria-label="Sort task comments"]')!;
    const selectCommentOrder = async (label: string) => {
      if (commentSortTrigger.textContent?.trim() === label) return;
      await click(commentSortTrigger);
      await click([...document.querySelectorAll<HTMLElement>('[role="option"]')].find((option) => option.textContent?.trim() === label)!);
    };
    const commentInput = commentSection.querySelector<HTMLTextAreaElement>('[aria-label="Write a task comment"]')!;
    const commentList = commentSection.querySelector("ol")!;
    await selectCommentOrder("Oldest first");
    check(commentList.compareDocumentPosition(commentInput) & Node.DOCUMENT_POSITION_FOLLOWING, "Oldest first must place the comment form after the list");
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(commentInput, "Unsent draft");
      commentInput.dispatchEvent(new Event("input", { bubbles: true }));
    });
    check(!commentSection.querySelector<HTMLButtonElement>('button[type="submit"]')!.disabled, "The comment form must capture the draft");
    await selectCommentOrder("Newest first");
    check(commentInput.compareDocumentPosition(commentList) & Node.DOCUMENT_POSITION_FOLLOWING, "Newest first must place the comment form before the list");
    await selectCommentOrder("Oldest first");
    check(commentList.compareDocumentPosition(commentInput) & Node.DOCUMENT_POSITION_FOLLOWING && commentInput.value === "Unsent draft", "Switching comment order must keep the same form and its draft");
    await selectCommentOrder("Newest first");
    commentSection.scrollIntoView({ block: "start" });
    document.getElementById("result")!.textContent = "PASS: The comment field follows the sort order and preserves the unsent draft.";
  } else if (agentsCheck) {
    const manager = () => document.querySelector<HTMLElement>('[data-settings-page="agents"] [aria-label="Agent manager"]')!;
    const savedAgent = (name: string) => [...manager().querySelectorAll<HTMLButtonElement>("aside button")].find((item) => item.textContent?.trim() === name)!;
    const picker = () => [...document.querySelectorAll<HTMLButtonElement>('[aria-label="Agent role"]')].find(visible)!;
    const menuItem = (name: string) => [...document.querySelectorAll<HTMLButtonElement>('[data-slot="popover-content"] button')].find((item) => (item.querySelector(".truncate")?.textContent?.trim() ?? item.textContent?.trim()) === name)!;
    const choose = async (name: string) => { await click(picker()); await click(menuItem(name)); };
    const storedTask = () => JSON.parse(storage[taskStorageKey(repo.rootPath)])[0];
    const type = async (element: HTMLInputElement | HTMLTextAreaElement, value: string) => {
      await act(async () => {
        Object.getOwnPropertyDescriptor(element instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype, "value")!.set!.call(element, value);
        element.dispatchEvent(new Event("input", { bubbles: true }));
      }); await settle();
    };
    const event = async (payload: Record<string, unknown>) => {
      await act(async () => agentSend.events.onmessage({ type: "chat", payload: { requestId: "plan-check", threadId: "plan-thread", turnId: "plan-turn", ...payload } })); await settle();
    };
    const checkApprovalAfterRoleSwitch = async (taskId?: string) => {
      await choose("Agile Coach");
      await choose("Product Owner");
      check(![...document.querySelectorAll<HTMLElement>('[aria-label="Approval mode"]')].some(visible), "Switching roles must not restore an approval control");
      await type([...document.querySelectorAll<HTMLTextAreaElement>('[aria-label="Review Agent message"]')].find(visible)!, "Verify approval after switching roles");
      await click([...document.querySelectorAll<HTMLElement>('[aria-label="Send Review Agent message"]')].find(visible)!);
      check(!("approvalMode" in agentSend) && agentSend.taskId === taskId, "The fresh conversation must use central settings regardless of the role");
      await event({ kind: "completed" });
    };
    const originalAgents = JSON.parse(storage["chaoticreview.agents"]);
    const updateSavedAgents = async (agents: unknown[]) => {
      storage["chaoticreview.agents"] = JSON.stringify(agents);
      await act(async () => { await emit("frontend-storage-changed", { key: "chaoticreview.agents", value: storage["chaoticreview.agents"], source: "other-window" }); });
      await settle();
    };
    const updatedAgent = { ...originalAgents[0], title: "Updated Owner", prompt: "Use the updated role.", approvalMode: "auto_review", modelConfig: { model: "synthetic-default", effort: "low" } };
    await updateSavedAgents([updatedAgent]);
    await click(picker()); await click(menuItem("Manage agents"));
    check(manager().querySelector<HTMLInputElement>("input")!.value === updatedAgent.title && manager().querySelector<HTMLTextAreaElement>("textarea")!.value === updatedAgent.prompt, "Opening settings must load external updates into an untouched role draft");
    const modelValue = manager().querySelector('.model-picker-value')?.textContent;
    check(modelValue === "Default", `An untouched role draft must refresh its model (got ${modelValue})`);
    await click(button("Save"));
    const savedUpdatedAgent = JSON.parse(storage["chaoticreview.agents"])[0];
    check(savedUpdatedAgent.title === updatedAgent.title && savedUpdatedAgent.prompt === updatedAgent.prompt && !("approvalMode" in savedUpdatedAgent) && savedUpdatedAgent.modelConfig.model === updatedAgent.modelConfig.model && savedUpdatedAgent.modelConfig.effort === updatedAgent.modelConfig.effort, "Saving an untouched draft must preserve external role updates but drop legacy approval overrides");
    const latestAgent = { ...updatedAgent, title: "Latest Owner", prompt: "Use the latest role." };
    await updateSavedAgents([latestAgent]);
    check(manager().querySelector<HTMLTextAreaElement>("textarea")!.value === latestAgent.prompt, "Clean drafts must also refresh while settings is open");
    await type(manager().querySelector<HTMLTextAreaElement>("textarea")!, "My unsaved prompt.");
    await updateSavedAgents([{ ...latestAgent, prompt: "Another external update." }]);
    check(manager().querySelector<HTMLTextAreaElement>("textarea")!.value === "My unsaved prompt.", "External updates must preserve actual unsaved edits");
    await click(document.querySelector<HTMLElement>('[aria-label="Close settings"]')!);
    check(document.querySelector('[role="alertdialog"]'), "A local edit must still require discard confirmation after an external update");
    await click(button("Discard"));
    await updateSavedAgents(originalAgents);
    await click(picker()); await click(menuItem("Manage agents"));
    check(manager().querySelector<HTMLTextAreaElement>("textarea")!.value === originalAgents[0].prompt, "Discarded drafts must follow later external updates");
    await click(document.querySelector<HTMLElement>('[aria-label="Close settings"]')!);
    check(!document.querySelector('[role="alertdialog"]'), "Refreshed clean drafts must close without a discard prompt");
    check(picker().textContent === "None", "Workspace must default to None");
    const model = document.querySelector('[aria-label="Model and effort"]')!.getBoundingClientRect();
    check(picker().getBoundingClientRect().left >= model.right, "Agent picker must sit to the right of model");
    await choose("Product Owner");
    check(savedReview?.chatAgent?.id === "owner" && savedReview.agentThreadId === null, "Workspace role must persist with a fresh thread");
    await click(picker()); await click(menuItem("Manage agents"));
    check(document.querySelector('[data-settings-page="agents"]:not([hidden])') && manager(), "Manage agents must open its settings page");
    await click(button("New agent"));
    await type(manager().querySelector<HTMLInputElement>("input")!, "Agile Coach");
    await click(button("Save"));
    check(manager().querySelector('[role="alert"]'), "Empty prompts must be rejected");
    await type(manager().querySelector<HTMLTextAreaElement>("textarea")!, "Act as an Agile Coach.");
    check(!manager().querySelector('[aria-label="Agent approval mode"]'), "Agent settings must not have a separate approval control");
    await click(button("Save"));
    check(JSON.parse(storage["chaoticreview.agents"]).length === 2, "New agent must be saved");
    await click(document.querySelector<HTMLElement>('[aria-label="Close settings"]')!);
    await checkApprovalAfterRoleSwitch();
    await choose("Agile Coach");
    check(savedReview.chatAgent.prompt === "Act as an Agile Coach.", "Saved agent must be selectable");
    await type(document.querySelector<HTMLTextAreaElement>('[aria-label="Review Agent message"]')!, "Help me prioritize");
    await click(document.querySelector<HTMLElement>('[aria-label="Send Review Agent message"]')!);
    check(agentSend.agentPrompt === "Act as an Agile Coach." && agentSend.agentThreadId === null && !agentSend.taskId, "Workspace sends must include the role and start a new thread");
    check(!("approvalMode" in agentSend), "Workspace sends must use central approval settings");
    check(picker().disabled, "Agent switching must be disabled during responses");
    await event({ kind: "assistantMessageCompleted", finalText: "Prioritize outcomes." });
    await event({ kind: "completed" });
    const historyCount = savedReview.chatMessages.length;
    const originalThread = savedReview.agentThreadId;
    await choose("Agile Coach");
    check(savedReview.chatMessages.length === historyCount && savedReview.agentThreadId === originalThread, "Selecting the current role must preserve the conversation");
    await click(picker()); await click(menuItem("Manage agents"));
    await click(savedAgent("Agile Coach"));
    await type(manager().querySelector<HTMLTextAreaElement>("textarea")!, "Act as an Agile Coach. Focus on teams.");
    await click(button("Save"));
    await click(document.querySelector<HTMLElement>('[aria-label="Close settings"]')!);
    check(savedReview.chatAgent.prompt === "Act as an Agile Coach." && savedReview.chatMessages.length === historyCount, "Editing a saved role must preserve ongoing chats");
    await choose("Agile Coach");
    check(savedReview.chatAgent.prompt === "Act as an Agile Coach. Focus on teams." && !savedReview.chatMessages.length && savedReview.agentThreadId === null, "Selecting an edited role must apply it in a fresh conversation");
    await choose("None");
    check(savedReview.chatAgent === null && !savedReview.chatMessages.length && savedReview.agentThreadId === null, "Switching to None must clear workspace history and thread");
    await click(button("Tasks"));
    await click(document.querySelector<HTMLElement>(`[aria-label="Drag ${task.title}"]`)!);
    check(picker().textContent === "None" && storedTask().chatMessages.length > 0, "Tasks must have independent roles");
    check(chat().querySelector('[aria-label="Queued messages"]'), "Fixture must include a paused queued message");
    await click(chat().querySelector<HTMLElement>('[aria-label="Add to chat"]')!);
    await click(button("Playbook"));
    await click(button("Manage playbooks"));
    check(document.querySelector('[data-settings-page="playbooks"]:not([hidden])'), "Task chat must open playbook settings");
    await click(document.querySelector<HTMLElement>('[aria-label="Close settings"]')!);
    check(visible(chat()) && chat().querySelector('[aria-label="Queued messages"]'), "Closing settings must restore the same task and queue");
    await choose("Product Owner");
    check(storedTask().chatAgent?.id === "owner" && !storedTask().chatMessages.length && storedTask().agentThreadId === null, "Switching task agents must clear history and thread");
    check(!chat().querySelector('[aria-label="Queued messages"]'), "Switching agents must discard old queued prompts");
    await checkApprovalAfterRoleSwitch(task.id);
    await choose("None");
    await choose("Product Owner");
    await type(composer(), "Write acceptance criteria");
    await click(chat().querySelector<HTMLElement>('[aria-label="Send Review Agent message"]')!);
    check(agentSend.agentPrompt === "Act as an Agile Product Owner." && agentSend.agentThreadId === null && agentSend.taskId === task.id, "Task sends must include their selected role and start a fresh thread");
    check(picker().disabled, "Task role switching must be disabled while running");
    await event({ kind: "assistantMessageCompleted", finalText: "Criteria ready." });
    await event({ kind: "completed" });
    await click(dialog().querySelector<HTMLElement>('[aria-label="Close task modal"]')!);
    await click(document.querySelector<HTMLElement>(`[aria-label="Drag ${task.title}"]`)!);
    check(picker().textContent === "Product Owner", "Task role must survive reopening");
    await choose("None");
    check(storedTask().chatAgent === null && !storedTask().chatMessages.length && storedTask().agentThreadId === null, "Removing the role must clear the task conversation");
    await type(composer(), "Use the default behavior");
    await click(chat().querySelector<HTMLElement>('[aria-label="Send Review Agent message"]')!);
    check(agentSend.agentPrompt === "" && agentSend.agentThreadId === null, "None must send without the previous role in a new thread");
    await event({ kind: "completed" });
    await click(picker()); await click(menuItem("Manage agents"));
    await click(savedAgent("Agile Coach"));
    await type(manager().querySelector<HTMLInputElement>("input")!, "Unsaved title");
    await click(document.querySelector<HTMLElement>('[aria-label="Close settings"]')!);
    check(document.querySelector('[role="alertdialog"]'), "Unsaved changes must have a discard guard");
    await click(button("Discard"));
    await click(picker()); await click(menuItem("Manage agents"));
    await click(savedAgent("Agile Coach")); await click(button("Delete"));
    await click([...document.querySelectorAll<HTMLButtonElement>('[role="alertdialog"] button')].find((item) => item.textContent?.trim() === "Delete")!);
    check(JSON.parse(storage["chaoticreview.agents"]).length === 1, "Deleting an agent must persist");
    await click(document.querySelector<HTMLElement>('[aria-label="Close settings"]')!);
    document.getElementById("result")!.textContent = "PASS: agent picker placement, None defaults, manager creation/validation/save/delete/discard guard, workspace and task role prompts, persistence, fresh threads, cleared history/queues and disabled switching during runs.";
  } else if (notificationCheck) {
    const target = { windowLabel: "main", repositoryRoot: repo.rootPath, taskId: task.id };
    const unavailableTaskAlert = (surface: ParentNode = document) => [...surface.querySelectorAll('[role="alert"]')]
      .find((alert) => visible(alert) && alert.textContent?.includes("The task for this notification is no longer available."));
    const dismissNotificationError = () => click(unavailableTaskAlert()?.querySelector<HTMLButtonElement>("button")!);
    const tap = async (extra: any, actionId = "tap") => {
      await act(async () => notificationAction({ actionId, notification: { extra } })); await settle();
    };
    for (const view of ["List", "Kanban", "Gantt"]) {
      const taskSurface = () => view === "List" ? document.querySelector('[aria-label="Task workspace"]') : dialog();
      const changesTab = () => [...(taskSurface()?.querySelectorAll<HTMLButtonElement>('[role="tab"]') ?? [])].find((element) => element.textContent?.startsWith("Changes"))!;
      await click(button("Tasks"));
      await click(button(view));
      await click(button("Workspace"));
      const before = windowActions.length;
      for (const extra of [{ ...target, windowLabel: "review-other", repositoryRoot: "/other" }, { ...target, taskId: 12 }, undefined]) await tap(extra);
      await tap(target, "dismiss");
      check(button("Workspace").getAttribute("aria-pressed") === "true" && windowActions.length === before, "Unrelated or invalid notification actions must not navigate or focus this window");
      await tap(target);
      check(button("Tasks").getAttribute("aria-pressed") === "true", "Task notification must switch to Tasks");
      check(visible(taskSurface()) && taskSurface()?.textContent?.includes(task.title) && visible(taskSurface()?.querySelector('[aria-label="Review Agent message"]') ?? null), `${view}: task notification must open the task and chat`);
      check(windowActions.slice(before).filter((command) => ["plugin:window|show", "plugin:window|unminimize", "plugin:window|set_focus"].includes(command)).join(",") === "plugin:window|show,plugin:window|unminimize,plugin:window|set_focus", "Notification must show, unminimize and focus its window");
      check(!JSON.parse(storage[taskStorageKey(repo.rootPath)]).find((entry: any) => entry.id === task.id).unreadAgentResult, "Opening a task notification must mark its result read");
      await click(changesTab());
      await tap({ ...target, taskId: null });
      check(button("Workspace").getAttribute("aria-pressed") === "true" && !visible(dialog()), "Workspace notification must open Workspace and close the task dialog");
      check(visible(document.querySelector('[aria-label="Review Agent message"]')), "Workspace chat must be visible after a workspace notification");
      await tap({ ...target, windowLabel: "review-other" }, "open-agent");
      check(visible(taskSurface()) && changesTab()?.getAttribute("aria-selected") === "true", "Task notifications must restore the saved task panel");
      await tap({ ...target, taskId: "deleted-task" });
      check(visible(taskSurface()) && taskSurface()?.textContent?.includes(task.title), "A deleted task notification must preserve the current task");
      check(unavailableTaskAlert(view === "List" ? document : dialog()), `${view}: the notification error must be visible while the task stays open`);
      await dismissNotificationError();
    }
    await click(dialog().querySelector<HTMLButtonElement>('[aria-label="Close task modal"]')!);
    await click(button("Workspace"));
    await click(document.querySelector<HTMLElement>('[aria-label="Comparison context"]')!);
    await click([...document.querySelectorAll<HTMLElement>('[role="option"]')].find((option) => option.textContent?.trim() === "develop → main")!);
    const comparisonError = () => [...document.querySelectorAll('[role="alert"]')]
      .some((alert) => visible(alert) && alert.textContent === "Could not compare branches.");
    check(comparisonError(), "The failed comparison must show its own error");
    for (const view of ["Settings", "Memory"]) {
      const closeSettings = () => document.querySelector<HTMLElement>('[aria-label="Close settings"]');
      await click(view === "Settings" ? document.querySelector<HTMLElement>('[aria-label="Settings"]')! : button("Memory"));
      await act(async () => emit("repository-watch-error", "Could not watch repository."));
      await settle();
      const alerts = () => [...document.querySelectorAll('[role="alert"]')].filter(visible);
      check(!alerts().some((alert) => alert.textContent?.includes("Could not compare branches.")), `${view}: the comparison failure must stay in Workspace`);
      const watcherError = () => alerts().find((alert) => alert.textContent?.includes("Could not watch repository."));
      await click(watcherError()?.querySelector<HTMLButtonElement>("button")!);
      check(!watcherError(), `${view}: Dismiss must clear the workspace banner`);
      await click(view === "Settings" ? closeSettings()! : button("Workspace"));
      check(comparisonError() && button("Retry"), `${view}: dismissing the banner must preserve the comparison error and Retry`);
    }
    await tap({ ...target, taskId: "deleted-task" });
    check(comparisonError() && unavailableTaskAlert(), "The missing-task alert must not replace the comparison error");
    await click(button("Retry"));
    check(branchComparisonAttempts === 2 && !comparisonError() && unavailableTaskAlert(), "Retry must reload the comparison without dismissing the notification error");
    await dismissNotificationError();
    await click(button("Memory"));
    await tap({ ...target, taskId: "deleted-task" });
    check(button("Memory").getAttribute("aria-pressed") === "true", "A deleted task notification must leave Memory open");
    check(unavailableTaskAlert(), "A deleted task notification must show its error in Memory");
    await dismissNotificationError();
    await click(document.querySelector<HTMLElement>('[aria-label="Settings"]')!);
    await tap({ ...target, taskId: "deleted-task" });
    check(visible(document.querySelector('[aria-label="Close settings"]')) && unavailableTaskAlert(), "A deleted task notification must show its error without leaving Settings");
    await dismissNotificationError();
    await click(document.querySelector<HTMLElement>('[aria-label="Close settings"]')!);
    await click(button("Tasks"));
    for (const view of ["Kanban", "Gantt"]) {
      await click(button(view));
      await tap({ ...target, taskId: "deleted-task" });
      check(button(view).getAttribute("aria-pressed") === "true" && unavailableTaskAlert(), `${view}: a deleted task notification must show its error without changing views`);
      if (view !== "Gantt" || !new URLSearchParams(location.search).has("preview")) await dismissNotificationError();
    }
    document.getElementById("result")!.textContent = "PASS: Notification navigation and unavailable-task alerts independent of comparison failures.";
  } else if (chatScrollCheck && new URLSearchParams(location.search).has("visual-diff")) {
    await click(button("Tasks"));
    await click(document.querySelector<HTMLElement>(`[aria-label="Drag ${task.title}"]`)!);
    const diff = chat().querySelector<HTMLElement>('[data-search-message="latest-response"] .applied-diff')!;
    diff.scrollIntoView({ block: "start" });
    await settle();
    document.getElementById("result")!.textContent = "Saved diff visual preview";
  } else if (chatScrollCheck) {
    await click(button("Tasks"));
    await click(document.querySelector<HTMLElement>(`[aria-label="Drag ${task.title}"]`)!);
    const chatScroll = chat().querySelector<HTMLElement>(".ios-chat-scroll")!;
    const codeBlock = chatScroll.querySelector<HTMLElement>(".chat-code-block .cm-editor")!;
    check(codeBlock, "Saved chat code block must be mounted");
    const content = codeBlock.querySelector<HTMLElement>(".cm-content")!;
    const scroller = codeBlock.querySelector<HTMLElement>(".cm-scroller")!;
    check(getComputedStyle(content).fontFamily.includes("monospace"), "Chat code must use a monospace font");
    check(getComputedStyle(content).whiteSpace === "pre" && content.textContent?.startsWith("    let"), "Chat code must preserve indentation and line breaks");
    check(codeBlock.querySelector(".cm-lineNumbers"), "Chat code must show line numbers");
    check(scroller.scrollWidth > scroller.clientWidth && getComputedStyle(scroller).overflowX === "auto", "Long code must scroll horizontally inside its block");
    check(content.contentEditable === "false", "Agent code examples must be read-only");
    check(chatScroll.querySelector("p code")?.textContent === "savedCode", "Inline code must stay inline");
    chatScroll.scrollTop = 80;
    await settle();
    const chatTop = chatScroll.scrollTop;
    const chatHeight = chatScroll.scrollHeight;
    check(chatTop > 0, "Chat must overflow for the scroll regression check");
    for (let update = 0; update < 3; update++) {
      await act(async () => fixtureRoot!.render(<App />)); await settle();
      check(chatScroll.querySelector(".chat-code-block .cm-editor") === codeBlock, "Background App updates must preserve saved chat code editors");
      check(chatScroll.scrollHeight === chatHeight && Math.abs(chatScroll.scrollTop - chatTop) < 1, "Background App updates must preserve chat height and scroll position");
    }
    const checkAppliedDiff = async (source: string, diff: HTMLElement | undefined) => {
      if (!diff) throw new Error(`${source}: applied diff must be visible`);
      check(!!diff.querySelector('.cm-editor .cm-content[contenteditable="false"]'), `${source}: the patch must use a read-only CodeMirror editor`);
      chatScroll.scrollTop += diff.getBoundingClientRect().top - chatScroll.getBoundingClientRect().top;
      await settle();
      const scroller = diff.querySelector<HTMLElement>('.cm-scroller[role="region"][aria-label="Applied diff"]')!;
      check(scroller?.tabIndex === 0, `${source}: the horizontal scroll area must be a named tab stop`);
      scroller.focus({ preventScroll: true });
      check(document.activeElement === scroller, `${source}: the horizontal scroll area must receive focus`);
      if (new URLSearchParams(location.search).has("evidence")) await new Promise((resolve) => setTimeout(resolve, 3000));
      scroller.blur();
      const addedLine = diff.querySelector(".cm-review-added-line");
      check(addedLine?.textContent === longDiffLine.slice(1).trimEnd(), `${source}: the long added line must stay highlighted`);
      check(diff.querySelector(".cm-review-removed-line")?.textContent === "old", `${source}: the removed line must stay highlighted`);
      check(diff.querySelector(".cm-lineNumbers"), `${source}: the patch must show line numbers`);
      const line = document.createRange();
      line.selectNodeContents(addedLine!);
      const diffBounds = scroller.getBoundingClientRect();
      check(line.getBoundingClientRect().height <= parseFloat(getComputedStyle(addedLine!).lineHeight), `${source}: the long line must not wrap`);
      check(scroller.scrollWidth > scroller.clientWidth && getComputedStyle(scroller).overflowX === "auto", `${source}: the diff must scroll horizontally`);
      check(line.getBoundingClientRect().right > diffBounds.right, `${source}: the long line must extend beyond the diff viewport`);
      scroller.scrollLeft = scroller.scrollWidth;
      const lineEnd = line.getBoundingClientRect().right;
      check(scroller.scrollLeft > 0 && lineEnd > diffBounds.left && lineEnd <= diffBounds.right + 1, `${source}: horizontal scrolling must reveal the end of the line`);
      scroller.scrollLeft = 0;

      const section = diff.parentElement!;
      check(diff.scrollHeight <= diff.clientHeight && section.scrollHeight <= section.clientHeight, `${source}: the diff must not scroll or clip vertically`);
      check(section.scrollWidth <= section.clientWidth, `${source}: horizontal scrolling must stay inside the diff`);
      check(chatScroll.scrollWidth <= chatScroll.clientWidth, `${source}: the diff must not widen the chat`);

      chatScroll.scrollTop = 0;
      await settle();
      const viewport = chatScroll.getBoundingClientRect();
      check(diff.getBoundingClientRect().bottom > viewport.bottom, `${source}: the last line must start below the chat viewport`);
      chatScroll.scrollTop += diff.getBoundingClientRect().bottom - viewport.bottom;
      await settle();
      const tail = Array.from(diff.querySelectorAll('.cm-line')).find((entry) => entry.textContent === diffTail);
      check(!!tail, `${source}: CodeMirror must render the last line after scrolling`);
      const tailAfter = tail!.getBoundingClientRect();
      check(chatScroll.scrollTop > 0 && tailAfter.top >= viewport.top && tailAfter.bottom <= viewport.bottom, `${source}: scrolling the chat must reveal the complete last line`);
      if (new URLSearchParams(location.search).has("evidence")) await new Promise((resolve) => setTimeout(resolve, 3000));
      check(diff.scrollTop === 0 && section.scrollTop === 0, `${source}: only the chat must scroll vertically`);
    };
    const savedPatch = () => chatScroll.querySelector<HTMLElement>('[data-search-message="latest-response"] .applied-diff') ?? undefined;
    await checkAppliedDiff("Saved patch", savedPatch());
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(composer(), "Check a live patch");
      composer().dispatchEvent(new Event("input", { bubbles: true }));
    });
    await click(chat().querySelector<HTMLElement>('[aria-label="Send Review Agent message"]')!);
    const sendEvent = async (payload: Record<string, unknown>) => {
      await act(async () => agentSend.events.onmessage({ type: "chat", payload: { requestId: "plan-check", threadId: "plan-thread", turnId: "plan-turn", ...payload } }));
      await settle();
    };
    await sendEvent({ kind: "fileChanged", changes: [liveDiff] });
    await checkAppliedDiff("Live patch", chatScroll.querySelector<HTMLElement>(".ios-chat-thinking .applied-diff") ?? undefined);
    await sendEvent({ kind: "completed" });
    const savedTask = JSON.parse(storage[taskStorageKey(repo.rootPath)] ?? "[]").find((entry: { id: string }) => entry.id === task.id);
    check(savedTask?.chatMessages.some((entry: { appliedDiffs?: (typeof liveDiff)[] }) => entry.appliedDiffs?.some((diff) => diff.path === liveDiff.path && diff.patch === largePatch)), "The completed patch must be saved in the task chat");
    document.getElementById("result")!.textContent = "PASS: Task chat preserves code editors and scroll position across App updates. Large saved and live diffs retain highlighting, scroll horizontally without wrapping, and scroll vertically with the chat.";
  } else if (new URLSearchParams(location.search).has("changes-evidence")) {
    await click(button("Tasks"));
    await click(document.querySelector<HTMLElement>(`[aria-label="Drag ${task.title}"]`)!);
    await click(tab("Changes"));
    const groups = changesPanel().querySelectorAll('.task-change-group');
    check(groups.length === 2 && changesPanel().textContent?.includes("Not on upstream"), "Sections and upstream status must be visible");
    const toggles = groups[0].querySelectorAll<HTMLButtonElement>('.task-changes-file-toggle');
    await click(toggles[0]);
    await click([...toggles].find((item) => item.textContent?.includes("Staged"))!);
    await click(groups[1].querySelector<HTMLButtonElement>('.task-changes-file-toggle')!);
    check(["Index → Working tree", "HEAD → Index", "Parent → bbbbbbb"].every((basis) => changesPanel().textContent?.includes(basis)), "Each diff must show its comparison basis");
    check(diffReads.map((entry) => entry.kind).join(",") === "unstaged,staged,commit", "Each section must request its own diff");
    taskComparison = { ...taskComparison, files: [{ ...taskComparison.files[0], additions: 12, snapshotId: "report-refreshed" }, ...taskComparison.files.slice(1)] };
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 2700)); });
    check(toggles[0].getAttribute("aria-expanded") === "true" && toggles[0].textContent?.includes("+12"), "Polling must keep the updated file open");
    check(diffReads.some((entry) => entry.kind === "unstaged" && entry.snapshotId === "report-refreshed"), "Polling must reload the updated open diff");
    document.getElementById("result")!.textContent = "PASS: Diff bases and upstream status are visible; an updated diff stays open.";
  } else if (new URLSearchParams(location.search).has("changes")) {
    await click(button("Tasks"));
    await click(document.querySelector<HTMLElement>(`[aria-label="Drag ${task.title}"]`)!);
    await click(tab("Changes")); assertSplit();
    await checkChanges();
    const comparisonToolbar = changesPanel().querySelector<HTMLElement>('.task-changes-toolbar')!;
    check(changesPanel().querySelector<HTMLElement>('.task-changes-header')!.getBoundingClientRect().height <= 52, "The comparison header must stay on one compact row");
    check(comparisonToolbar.scrollWidth <= comparisonToolbar.clientWidth, "The comparison must fit without horizontal overflow");
    changesPanel().style.width = "320px";
    check(comparisonToolbar.scrollWidth <= comparisonToolbar.clientWidth && comparisonToolbar.getBoundingClientRect().height <= 32, "Long branch names must fit a narrow comparison toolbar on one row");
    changesPanel().style.width = "";
    const source = changesPanel().querySelector<HTMLElement>('[aria-label="Copy source branch name"]')!;
    check(source.title.includes(fixtureBranch), "The full source branch must remain available");
    if (fixtureBranch.startsWith("lotse/task/")) check(source.textContent === "Task branch", "Generated branch identifiers must use a readable label");
    check(storage[`chaoticreview.task-comparison-base:${repo.rootPath}:${task.id}`] === "develop", "The selected base must be persisted per repository and task");
    document.getElementById("result")!.textContent = "PASS: Changes layout, branch selection and persistence, matching diff base, file expansion, binary totals, live polling, stale diff invalidation and merge targets independent of tracking refs.";
  } else {
  for (const status of ["clear", "inbox", "inProgress", "inReview"]) {
    const operationId = crypto.randomUUID();
    await act(async () => { await emit("task-control-request", { repositoryRoot: repo.rootPath, operationId, callerTaskId: null, name: "create_task", arguments: { title: "Imported task", status } }); }); await settle();
    const result = taskControlResults.find((entry) => entry.operationId === operationId);
    check(result && !result.error && result.result, `Task creation failed: ${result?.error ?? "missing acknowledgment"}`);
    const imported = JSON.parse(storage[taskStorageKey(repo.rootPath)]).find((entry: { id: string }) => entry.id === result!.result!.id);
    check(imported && taskBoardStatus(imported) === status && imported.chatMode === "default" && imported.chatModel === "synthetic-default" && imported.chatEffort === "low", "Created tasks must use normal chat defaults regardless of status or legacy settings");
  }
  await click(button("Tasks"));
  await click(button("Gantt"));
  const unreadBar = document.querySelector<HTMLElement>(`.task-gantt-bar[aria-label^="${task.title}:"]`)!;
  check(unreadBar.querySelector('[aria-label="New agent result"]') && document.querySelector(`[title="${task.title}"] [aria-label="New agent result"]`), "Unread agent results must show the warning indicator in both Gantt locations");
  await click(button("Kanban"));
  await click(document.querySelector<HTMLElement>(`[aria-label="Drag ${task.title}"]`)!);
  assertSplit();
  assertComposerRow();
  const copyButtons = chat().querySelectorAll<HTMLButtonElement>('[aria-label="Copy response"]');
  check(copyButtons.length === 2, "Both historical and latest agent responses must have a copy button");
  const originalWriteText = navigator.clipboard.writeText;
  let copied = "";
  navigator.clipboard.writeText = async (text) => { copied = text; };
  try {
    for (const [index, expected] of [task.chatMessages[0].body, task.chatMessages[2].body].entries()) {
      await click(copyButtons[index]);
      check(copied === expected, "Each copy button must copy its own complete response");
    }
  } finally { navigator.clipboard.writeText = originalWriteText; }
  await click(tab("Browser"));
  check(browserViews.at(-1)?.visible && browserViews.at(-1).bounds.width > 0, "Browser tab must attach its native viewport in the task dialog");
  const browserAddress = dialog().querySelector<HTMLInputElement>('[aria-label="Browser address"]')!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(browserAddress, "example.com");
    browserAddress.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async () => { dialog().querySelector('[aria-label="Browser navigation"]')!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); }); await settle();
  check(browserAddress.value === "https://example.com/", "Browser URL must synchronize in the full App");
  check(getComputedStyle(dialog()).animationName === "none", "Task dialog must not zoom independently of its native browser");
  let releaseHide!: () => void;
  browserHideGate = new Promise<void>((resolve) => { releaseHide = resolve; });
  await act(async () => dialog().querySelector<HTMLButtonElement>('[aria-label="Close task modal"]')!.click());
  check(visible(dialog()), "Dialog must stay visible until native hiding is acknowledged");
  await act(async () => { browserHideGate = undefined; releaseHide(); }); await settle();
  check(!visible(dialog()), "Dialog must close after native hiding is acknowledged");
  await click(button(task.title));
  check(dialog().querySelector<HTMLInputElement>('[aria-label="Browser address"]')!.value === "https://example.com/", "Reopening Browser must retain the address");
  await click(tab("Detail"));
  check(!browserViews.at(-1).visible && browserUrl === "https://example.com/", "Leaving Browser must hide and retain the task page");
  const scrollForm = dialog().querySelector<HTMLElement>(".task-details-form")!;
  const openDescription = async () => {
    await act(async () => scrollForm.querySelector<HTMLElement>('.task-description-content')!.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })));
    await settle();
    return scrollForm.querySelector<HTMLElement>('[contenteditable="true"]')!;
  };
  check(!scrollForm.querySelector('[contenteditable="true"]'), "Description must initially be read-only");
  let descriptionEditor = await openDescription();
  const storedDescription = () => JSON.parse(storage[taskStorageKey(repo.rootPath)])[0].description as string;
  const typeDescription = async (text: string) => {
    if (!dialog().querySelector('.task-description-editor [contenteditable="true"]')) {
      await act(async () => dialog().querySelector<HTMLElement>('.task-description-content')!.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })));
      await settle();
    }
    await act(async () => {
      const editor = dialog().querySelector<HTMLElement>('.task-description-editor [contenteditable="true"]')!;
      editor.focus();
      const range = document.createRange();
      range.selectNodeContents(editor);
      range.collapse(false);
      getSelection()!.removeAllRanges();
      getSelection()!.addRange(range);
      check(document.execCommand("insertText", false, text), "Typing must reach the Markdown editor");
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  };
  const writesBeforeTyping = taskWrites;
  const contextsBeforeTyping = contextWrites;
  for (const text of [" Fast", " description", " typing"]) await typeDescription(text);
  check(descriptionEditor.textContent?.endsWith(" Fast description typing"), "Keystrokes must appear immediately");
  check(taskWrites === writesBeforeTyping && contextWrites === contextsBeforeTyping, "Typing must not persist or republish all tasks on each keystroke");
  await settle();
  check(taskWrites === writesBeforeTyping && contextWrites === contextsBeforeTyping && !storedDescription().endsWith(" Fast description typing"), "Pausing must keep the description local without saving or publishing context");
  const saveDescription = scrollForm.querySelector<HTMLButtonElement>('[aria-label="Save description"]')!;
  check(!saveDescription.disabled, "An edited description must offer explicit saving");
  await click(saveDescription);
  check(storedDescription().endsWith(" Fast description typing") && !scrollForm.querySelector('[contenteditable="true"]'), "Explicit save must persist the draft and return to reading");
  descriptionEditor = await openDescription();
  await typeDescription(" saved on blur");
  await act(async () => scrollForm.querySelector<HTMLInputElement>('.task-details-title-input')!.focus());
  check(storedDescription().endsWith(" saved on blur"), "Leaving the description must immediately save pending text");
  descriptionEditor = await openDescription();
  await typeDescription(" saved before close");
  await act(async () => { await emit("tauri://close-requested"); });
  check(storedDescription().endsWith(" saved before close"), "Closing the native window must flush pending description text");
  await typeDescription(" preserved local draft");
  const localDescription = descriptionEditor.textContent;
  const caretNode = document.createTreeWalker(descriptionEditor.querySelector("p")!, NodeFilter.SHOW_TEXT).nextNode()!;
  await act(async () => {
    const range = document.createRange(); range.setStart(caretNode, 5); range.collapse(true);
    getSelection()!.removeAllRanges(); getSelection()!.addRange(range);
  });
  const remoteDescription = task.description + "\n\nFresh agent description.";
  await act(async () => { await emit("mcp-tasks-updated", { repositoryRoot: repo.rootPath, tasks: [task], descriptionChange: { taskId: task.id, description: remoteDescription } }); });
  await settle();
  check(storedDescription() === remoteDescription && descriptionEditor.textContent === localDescription, "Agent edits must not replace the local draft");
  check(getSelection()!.anchorNode === caretNode && getSelection()!.anchorOffset === 5 && document.activeElement === descriptionEditor, "An agent update must preserve the cursor in the middle of the description");
  await act(async () => { await emit("frontend-storage-changed", { key: taskStorageKey(repo.rootPath), value: storage[taskStorageKey(repo.rootPath)], source: "other-window" }); }); await settle();
  check(descriptionEditor.textContent === localDescription && getSelection()!.anchorNode === caretNode && getSelection()!.anchorOffset === 5, "Another window must not replace the draft or move its cursor");
  await act(async () => { check(document.execCommand("insertText", false, "middle edit "), "Typing must continue at the preserved cursor"); });
  check(descriptionEditor.querySelector("p")!.textContent?.startsWith("Revie" + "middle edit " + "w"), "The next edit must land at the preserved cursor position");
  await click(scrollForm.querySelector<HTMLButtonElement>('[aria-label="Save description"]')!);
  check(storedDescription().includes("middle edit ") && storedDescription().endsWith(" preserved local draft") && !storedDescription().includes("Fresh agent description."), "Saving must commit the local draft after a concurrent external change");
  descriptionEditor = await openDescription();
  await act(async () => descriptionEditor.focus());
  const cleanDescription = descriptionEditor.textContent;
  await act(async () => { await emit("mcp-tasks-updated", { repositoryRoot: repo.rootPath, tasks: [task], descriptionChange: { taskId: task.id, description: remoteDescription } }); }); await settle();
  check(descriptionEditor.textContent === cleanDescription, "External updates must also wait while an unchanged editor has focus");
  await act(async () => scrollForm.querySelector<HTMLInputElement>('.task-details-title-input')!.focus()); await settle();
  check(scrollForm.querySelector('.task-description-content')?.textContent?.endsWith("Fresh agent description."), "Leaving an unchanged editor must load the latest external description");
  const publishDescription = async (description: string) => {
    await act(async () => { await emit("mcp-tasks-updated", { repositoryRoot: repo.rootPath, tasks: [task], descriptionChange: { taskId: task.id, description } }); });
    await settle();
  };
  const checklist = "\n\n- [ ] Verify the totals";
  await publishDescription(remoteDescription + checklist);
  const descriptionCheckbox = scrollForm.querySelector<HTMLInputElement>('[aria-label="Toggle description checklist item"]')!;
  await act(async () => descriptionCheckbox.focus());
  const updatedChecklist = remoteDescription + " The totals have changed." + checklist;
  await publishDescription(updatedChecklist);
  check(document.activeElement === descriptionCheckbox, "A description update must preserve focus on the same checklist item");
  await click(descriptionCheckbox);
  check(storedDescription() === updatedChecklist.replace("- [ ]", "- [x]"), "Toggling a focused checklist item must save against the latest agent description");
  const looseChecklist = "- [ ] Check the totals\n\n-\n  [\t] Check the labels";
  await publishDescription(looseChecklist);
  const looseCheckboxes = scrollForm.querySelectorAll<HTMLInputElement>('.task-description-content li p input[type="checkbox"]');
  check(looseCheckboxes.length === 2 && !looseCheckboxes[1].disabled, "Checklist items separated by blank lines must remain interactive");
  await click(looseCheckboxes[1]);
  check(storedDescription() === "- [ ] Check the totals\n\n-\n  [x] Check the labels", "Toggling a multiline checklist item must preserve the other item and spacing");
  const image = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
  await publishDescription(`| Before | After |\n| --- | --- |\n| <img src="${image}" alt="Before preview" width="80" onerror="alert(1)"> | ![After preview](${image}) |\n\n<img src="javascript:void(0)" alt="Unsafe preview">`);
  const beforePreview = scrollForm.querySelector<HTMLImageElement>('.task-description-content table img[alt="Before preview"]');
  check(beforePreview?.getAttribute("src") === image && beforePreview.getAttribute("width") === "80" && !beforePreview.hasAttribute("onerror"), "The read view must keep safe HTML image attributes without event handlers");
  check(scrollForm.querySelector('.task-description-content table img[alt="After preview"]')?.getAttribute("src") === image, "The read view must render Markdown image previews too");
  check(!scrollForm.querySelector('.task-description-content img[alt="Unsafe preview"]')?.hasAttribute("src"), "The read view must reject unsafe image URLs");
  await publishDescription(`![Editable preview](${image})\n\nImage notes.`);
  descriptionEditor = await openDescription();
  await click(descriptionEditor.querySelector<HTMLButtonElement>('button[title="Edit image"]')!);
  const imageDialog = document.querySelector<HTMLElement>('.mdxeditor-popup-container [role="dialog"]')!;
  check(imageDialog, "The Markdown image settings dialog must open");
  const imageSource = imageDialog.querySelector<HTMLInputElement>('input[name="src"]')!;
  const imageAltText = imageDialog.querySelector<HTMLInputElement>('input[name="altText"]')!;
  await act(async () => imageSource.focus());
  await act(async () => imageAltText.focus());
  check(document.activeElement === imageAltText && imageDialog.isConnected && descriptionEditor.isConnected, "Moving focus into and within the image dialog must keep the description editor open");
  await act(async () => imageAltText.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })));
  await settle();
  check(!imageDialog.isConnected && visible(dialog()) && descriptionEditor.isConnected, "Escape must close only the image dialog and leave the task description editor open");
  await typeDescription(" Saved after editing an image");
  await act(async () => scrollForm.querySelector<HTMLInputElement>('.task-details-title-input')!.focus());
  check(storedDescription().endsWith("Saved after editing an image") && !descriptionEditor.isConnected, "Leaving the editor after closing the image dialog must save the draft and return to reading");
  await publishDescription(remoteDescription);
  scrollForm.scrollTop = scrollForm.scrollHeight;
  const scrolledTop = scrollForm.scrollTop;
  check(scrolledTop > 0, "Task details must overflow for the scroll regression check");
  check(scrollForm.scrollTop === scrolledTop, `Background updates must preserve the task detail scroll position (${scrolledTop} -> ${scrollForm.scrollTop})`);
  await act(async () => { await emit("frontend-storage-changed", { key: taskStorageKey(repo.rootPath), value: storage[taskStorageKey(repo.rootPath)], source: "other-window" }); }); await settle();
  check(scrollForm.scrollTop === scrolledTop, `Task storage updates must preserve the task detail scroll position (${scrolledTop} -> ${scrollForm.scrollTop})`);
  for (const update of [1, 2]) {
    const description = task.description + `\n\nUpdated by the agent ${update}.`;
    await act(async () => { await emit("mcp-tasks-updated", { repositoryRoot: repo.rootPath, tasks: [task], descriptionChange: { taskId: task.id, description } }); }); await settle();
    check(scrollForm.querySelector('.task-description-content')?.textContent?.includes(`Updated by the agent ${update}.`), "Agent description updates must still appear");
    check(scrollForm.scrollTop === scrolledTop, `Description updates must preserve the task detail scroll position (${scrolledTop} -> ${scrollForm.scrollTop})`);
  }
  const commentCheckbox = scrollForm.querySelector<HTMLInputElement>('[aria-label="Toggle checklist item"]')!;
  await act(async () => commentCheckbox.focus());
  scrollForm.scrollTop += commentCheckbox.getBoundingClientRect().top - scrollForm.getBoundingClientRect().top + 300;
  const commentTop = scrollForm.scrollTop;
  await act(async () => { await emit("prompt-schedules-changed"); }); await settle();
  check(scrollForm.scrollTop === commentTop, `An idle refresh must preserve comment scroll position (${commentTop} -> ${scrollForm.scrollTop})`);
  check(scrollForm.querySelector('[aria-label="Toggle checklist item"]') === commentCheckbox, "An idle refresh must preserve comment DOM nodes");
  check(document.activeElement === commentCheckbox, "An idle refresh must preserve comment keyboard focus");
  for (let poll = 0; poll < 6; poll++) {
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 2600)); });
    check(dialog().querySelector(".task-details-form") === scrollForm, "Idle polling must not remount the detail form");
    check(scrollForm.scrollTop === commentTop, `Idle polling must preserve comment scroll position (${commentTop} -> ${scrollForm.scrollTop})`);
  }
  await click(commentCheckbox);
  check(JSON.parse(storage[taskStorageKey(repo.rootPath)])[0].comments[0].body.startsWith("- [x]"), "Comment checkboxes must still save after an idle refresh");
  scrollForm.scrollTop = 0;
  const planButton = () => chat().querySelector<HTMLButtonElement>('[aria-label="Disable Plan mode"]');
  const savedTask = () => JSON.parse(storage[taskStorageKey(repo.rootPath)])[0];
  const initialConfig = { model: savedTask().chatModel, effort: savedTask().chatEffort };
  check(!planButton() && savedTask().chatMode === "default", "Inbox tasks without an explicit mode must start with Plan Off, even with the legacy default enabled");
  const checkStatusChanges = async () => {
    const { chatMode, chatModel, chatEffort } = savedTask();
    for (const status of ["Planning", "In development", "In review", "Done", "Inbox"]) {
      await click(dialog().querySelector<HTMLElement>('[aria-label="Task status"]')!);
      await click([...document.querySelectorAll<HTMLElement>('[role="option"]')].find((element) => element.textContent?.trim() === status)!);
      const updated = savedTask();
      check(updated.chatMode === chatMode && updated.chatModel === chatModel && updated.chatEffort === chatEffort, `Changing status to ${status} must preserve chat settings`);
    }
  };
  await checkStatusChanges();
  await click(chat().querySelector<HTMLElement>('[aria-label="Add to chat"]')!);
  await click(document.querySelector<HTMLElement>('[role="switch"][aria-checked="false"]')!);
  check(planButton()?.textContent === "Plan On" && !planButton()!.disabled, "Manually enabling Plan must show an enabled composer button");
  await checkStatusChanges();
  await click(planButton()!);
  check(!planButton() && savedTask().chatMode === "default", "Clicking Plan On must disable Plan mode and hide the button");
  check(savedTask().chatModel === initialConfig.model && savedTask().chatEffort === initialConfig.effort, "Disabling Plan mode must preserve model and effort");
  await click(chat().querySelector<HTMLElement>('[aria-label="Add to chat"]')!);
  await click(document.querySelector<HTMLElement>('[role="switch"][aria-checked="false"]')!);
  check(planButton() && savedTask().chatMode === "plan", "The plus menu must reactivate Plan mode and restore its button");
  check(savedTask().chatModel === initialConfig.model && savedTask().chatEffort === initialConfig.effort, "Reactivating Plan mode must preserve model and effort");
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(composer(), "Check the active Plan mode button");
    composer().dispatchEvent(new Event("input", { bubbles: true }));
  });
  const drawing = JSON.stringify({ type: "excalidraw", version: 2, elements: convertToExcalidrawElements([{ id: "drawing-box", type: "rectangle", x: 4000, y: 3000, width: 160, height: 100 }, { id: "distant-box", type: "rectangle", x: 6000, y: 4500, width: 1000, height: 1000 }], { regenerateIds: false }), appState: { viewBackgroundColor: "#ffffff" }, files: {} });
  const tasksWithDrawing = JSON.parse(storage[taskStorageKey(repo.rootPath)]);
  tasksWithDrawing[0].drawing = drawing;
  storage[taskStorageKey(repo.rootPath)] = JSON.stringify(tasksWithDrawing);
  await act(async () => { await emit("frontend-storage-changed", { key: taskStorageKey(repo.rootPath), value: storage[taskStorageKey(repo.rootPath)], source: "other-window" }); }); await settle();
  const checkDrawingCentered = () => {
    const canvas = dialog().querySelector<HTMLCanvasElement>('[aria-label="Task drawing"] canvas.static')!;
    const pixels = canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height).data;
    let left = canvas.width, right = -1, top = canvas.height, bottom = -1;
    for (let y = 0; y < canvas.height; y += 2) for (let x = 0; x < canvas.width; x += 2) {
      const pixel = (y * canvas.width + x) * 4;
      if (pixels[pixel + 3] > 0 && [0, 1, 2, 3].some((channel) => Math.abs(pixels[pixel + channel] - pixels[channel]) > 40)) {
        left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y);
      }
    }
    check(right > left && bottom > top, "Offscreen drawing elements must render when the tab opens");
    check(left > canvas.width * .02 && right < canvas.width * .98 && top > canvas.height * .02 && bottom < canvas.height * .98, "The complete drawing must fit with padding");
    check(Math.abs((left + right) / 2 - canvas.width / 2) < canvas.width * .08 && Math.abs((top + bottom) / 2 - canvas.height / 2) < canvas.height * .08, "The drawing must be centered in the canvas");
  };
  const originalMatchMedia = window.matchMedia;
  const appearance = Object.assign(new EventTarget(), { matches: true, media: "(prefers-color-scheme: dark)" });
  window.matchMedia = ((query: string) => query === appearance.media ? appearance : originalMatchMedia.call(window, query)) as typeof window.matchMedia;
  try {
    await act(async () => {
      tab("Draw").click();
      await import("../src/components/TaskDrawing");
    });
    await waitFor(() => { try { checkDrawingCentered(); return true; } catch { return false; } }, "Drawing must fit its initial viewport");
    const drawingCanvas = dialog().querySelector('[aria-label="Task drawing"] canvas');
    const drawingEditor = dialog().querySelector('[aria-label="Task drawing"] .excalidraw')!;
    const checkDrawingColors = () => {
      const style = getComputedStyle(drawingEditor);
      const app = getComputedStyle(document.documentElement);
      for (const [drawingToken, appToken] of [["--color-primary", "--ios-tint"], ["--color-selection", "--ios-tint"], ["--color-surface-primary-container", "--ios-fill-strong"], ["--color-on-primary-container", "--ios-label"]]) {
        check(style.getPropertyValue(drawingToken).trim() === app.getPropertyValue(appToken).trim(), `${drawingToken} must follow the app's neutral palette`);
      }
      const selectedTool = drawingEditor.querySelector('.ToolIcon_type_radio:checked + .ToolIcon__icon')!;
      check(selectedTool, "The selected drawing tool must be visible");
      for (const color of [getComputedStyle(selectedTool).backgroundColor, getComputedStyle(selectedTool).color]) {
        const channels = color.match(/[\d.]+/g)!;
        check(channels[0] === channels[1] && channels[1] === channels[2], "Selected drawing tools must use neutral gray colors");
      }
    };
    checkDrawingColors();
    check(drawingEditor.classList.contains("theme--dark"), "Drawing must initially follow Lotse's dark appearance");
    await act(async () => { window.dispatchEvent(new Event("flush-task-drawing")); });
    await settle();
    const drawingBeforeThemeChange = savedTask().drawing;
    for (const dark of [false, true]) {
      await act(async () => { appearance.matches = dark; appearance.dispatchEvent(new Event("change")); });
      await settle();
      check(drawingEditor.classList.contains("theme--dark") === dark, "Drawing must follow live light/dark appearance changes");
      checkDrawingColors();
      check(dialog().querySelector('[aria-label="Task drawing"] canvas') === drawingCanvas, "Theme changes must preserve the mounted canvas");
      check(savedTask().drawing === drawingBeforeThemeChange, "Theme changes must preserve saved drawing content");
    }
  } finally { window.matchMedia = originalMatchMedia; }
  check(visible(dialog().querySelector('[aria-label="Task drawing"] canvas')), "Draw must mount the real Excalidraw canvas");
  check(visible(composer()), "Chat must remain visible alongside the drawing");
  const { applyTaskDrawingUpdate } = await import("../src/editTaskDrawing");
  let canvas = dialog().querySelector<HTMLCanvasElement>('[aria-label="Task drawing"] canvas')!;
  let beforeCanvas = canvas.toDataURL();
  await act(async () => { window.dispatchEvent(new Event("flush-task-drawing")); });
  await settle();
  const writesBeforePan = taskWrites;
  const contextsBeforePan = contextWrites;
  const imageBeforePan = canvas.toDataURL();
  let sceneSerializations = 0;
  const stringify = JSON.stringify;
  JSON.stringify = ((value: any, ...args: any[]) => {
    if (value?.type === "excalidraw" && Array.isArray(value.elements)) sceneSerializations++;
    return Reflect.apply(stringify, JSON, [value, ...args]);
  }) as typeof JSON.stringify;
  try {
    const pointerCanvas = dialog().querySelector<HTMLCanvasElement>('[aria-label="Task drawing"] canvas.interactive')!;
    check(pointerCanvas, "The drawing must expose its interactive canvas");
    const bounds = pointerCanvas.getBoundingClientRect();
    for (let move = 0; move < 12; move++) {
      await act(async () => {
        pointerCanvas.dispatchEvent(new WheelEvent("wheel", { deltaX: 4, deltaY: 3, clientX: bounds.left + 300, clientY: bounds.top + 300, bubbles: true, cancelable: true }));
        await new Promise(requestAnimationFrame);
      });
    }
    check(canvas.toDataURL() !== imageBeforePan, "The regression check must actually pan the canvas");
    check(sceneSerializations === 0, "Panning must not serialize the full scene on the pointer-update path");
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 500)); });
    check(sceneSerializations <= 1, "Panning must serialize at most once after becoming idle");
    check(taskWrites === writesBeforePan && contextWrites === contextsBeforePan, "Panning must not rewrite tasks or republish agent context");
  } finally { JSON.stringify = stringify; }
  const retainedCanvas = canvas;
  const retainedImage = canvas.toDataURL();
  await click(tab("Detail"));
  await click(tab("Draw"));
  check(dialog().querySelector('[aria-label="Task drawing"] canvas') === retainedCanvas, "Tab switches must retain the drawing canvas");
  await waitFor(() => canvas.toDataURL() === retainedImage, "Returning to Draw must preserve the panned viewport");
  canvas = dialog().querySelector<HTMLCanvasElement>('[aria-label="Task drawing"] canvas')!;
  beforeCanvas = canvas.toDataURL();


  const requestDrawingUpdate = async (update: unknown, root = repo.rootPath, taskId = task.id) => {
    const requestId = crypto.randomUUID();
    let response: { drawing?: string; error?: string } | undefined;
    const stop = await listen<{ drawing?: string; error?: string }>(`task-drawing-result-${requestId}`, (event) => { response = event.payload; });
    await act(async () => { await emit("mcp-task-drawing-update", { repositoryRoot: root, taskId, requestId, update }); });
    await settle();
    stop();
    check(response, "The drawing tool must receive a success or failure response");
    return response!;
  };
  let reply = await requestDrawingUpdate({ elements: [
    { id: "drawing-box", backgroundColor: "#a5d8ff" },
    { id: "agent-label", type: "text", x: 260, y: 240, text: "Agent drawing", fontSize: 24 },
    { id: "agent-arrow", type: "arrow", x: 200, y: 120, width: 160, height: 120, points: [[0, 0], [160, 120]], endArrowhead: "arrow" },
    { id: "agent-stroke", type: "freedraw", x: 240, y: 330, width: 80, height: 40, points: [[0, 0], [40, 40], [80, 0]] }
  ] });
  check(!reply.error && reply.drawing === savedTask().drawing, "Tool success must follow durable drawing storage");
  let agentScene = JSON.parse(savedTask().drawing);
  check(agentScene.elements.find((element: any) => element.id === "drawing-box").width === 160, "Patching a shape must retain omitted fields");
  check(agentScene.elements.some((element: any) => element.id === "agent-label" && element.text === "Agent drawing"), "Agents must be able to add text");
  check(agentScene.elements.some((element: any) => element.id === "agent-arrow") && agentScene.elements.some((element: any) => element.id === "agent-stroke" && element.simulatePressure && Array.isArray(element.pressures)), "Agents must be able to draw arrows and renderable freehand strokes");
  check(dialog().querySelector('[aria-label="Task drawing"] canvas') === canvas && canvas.toDataURL() !== beforeCanvas, "Agent edits must update the mounted canvas without remounting it");
  reply = await requestDrawingUpdate({ elements: [{ id: "agent-label", text: "Updated by agent" }], deleteElementIds: ["agent-arrow"] });
  check(!reply.error, "Agents must be able to update and delete elements");
  agentScene = JSON.parse(savedTask().drawing);
  check(agentScene.elements.find((element: any) => element.id === "agent-label").originalText === "Updated by agent", "Text edits must update the source text");
  check(!agentScene.elements.some((element: any) => element.id === "agent-arrow" && !element.isDeleted), "Deleted elements must disappear from the saved drawing");
  const unchanged = savedTask().drawing;
  for (const invalid of [{}, { elements: [{ id: "bad", type: "script", x: 0, y: 0 }] }, { elements: [{ id: "drawing-box", width: -1 }] }, { elements: [{ id: "drawing-box", type: "text" }] }, { deleteElementIds: ["missing"] }, { elements: [{ id: "drawing-box" }], deleteElementIds: ["drawing-box"] }]) {
    check((await requestDrawingUpdate(invalid)).error && savedTask().drawing === unchanged, "Invalid updates must fail without changing the drawing");
  }
  check((await requestDrawingUpdate({ deleteElementIds: ["agent-label"] }, "/other-repository")).error && savedTask().drawing === unchanged, "Drawing writes must stay within the agent repository");
  check((await requestDrawingUpdate({ deleteElementIds: ["agent-label"] }, repo.rootPath, "missing-task")).error && savedTask().drawing === unchanged, "Drawing writes must stay within the agent task");
  for (const invalid of [{ elements: [{ id: "bad", type: "text", x: 0, y: 0 }] }, { elements: [{ id: "bad", type: "rectangle", x: NaN, y: 0, width: 10, height: 10 }] }, { elements: [{ id: "bad", type: "arrow", x: 0, y: 0, width: 10, height: 10, points: [[0, 0], ["bad", 10]] }] }]) {
    let rejected = false;
    try { applyTaskDrawingUpdate(unchanged, invalid); } catch { rejected = true; }
    check(rejected, "Malformed coordinates and incomplete new elements must be rejected");
  }

  await click(tab("Detail"));
  check(JSON.parse(savedTask().drawing).elements.some((element: any) => element.id === "drawing-box"), "Switching tabs must preserve the editable drawing");
  check(JSON.parse(mcpTasks.find((entry) => entry.id === task.id).details.drawing).elements[0].id === "drawing-box", "The agent MCP context must contain the drawing scene");
  await click(chat().querySelector<HTMLElement>('[aria-label="Send Review Agent message"]')!);
  check(taskBoardStatus(savedTask()) === "inbox", "Starting a plan must preserve the task status");
  check(!agentSend.chatContext.attachments.some((attachment: any) => attachment.name === "Task drawing.png"), "Drawings must be read on demand, never attached automatically");
  check(agentSend?.collaborationMode === "plan" && planButton()?.disabled, "Plan mode must remain visible and disabled during a running response");
  assertComposerRow();
  await click(planButton()!);
  check(savedTask().chatMode === "plan", "A disabled Plan mode button must not change the mode");
  const agentEvent = async (payload: Record<string, unknown>) => {
    await act(async () => agentSend.events.onmessage({ type: "chat", payload: { requestId: "plan-check", threadId: "plan-thread", turnId: "plan-turn", ...payload } })); await settle();
  };
  await agentEvent({ kind: "assistantMessageCompleted", finalText: "<proposed_plan>Implement the report.</proposed_plan>" });
  await agentEvent({ kind: "completed" });
  check(savedTask().planReady && taskBoardStatus(savedTask()) === "inbox", "A completed plan must remain implementable without moving the task");
  check(dialog().querySelector('[aria-label="Task status"]')?.textContent?.startsWith("Inbox"), "Plan readiness must not replace the selected status");
  check(planButton() && !planButton()!.disabled, "The Plan mode button must become enabled after the response finishes");
  await act(async () => { await emit("mcp-tasks-updated", { repositoryRoot: repo.rootPath, tasks: [{ ...savedTask(), completed: true }] }); }); await settle();
  await click(button("Implement now"));
  check(agentSend.collaborationMode === "default" && taskBoardStatus(savedTask()) === "done", "Starting implementation must not reopen a completed task");
  await agentEvent({ kind: "completed" });
  check(taskBoardStatus(savedTask()) === "done", "Completing implementation must preserve the task status");
  await act(async () => { await emit("mcp-tasks-updated", { repositoryRoot: repo.rootPath, tasks: [{ ...savedTask(), completed: false, manualStatus: "inbox" }] }); }); await settle();
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(composer(), "Continue implementation");
    composer().dispatchEvent(new Event("input", { bubbles: true }));
  });
  await click(chat().querySelector<HTMLElement>('[aria-label="Send Review Agent message"]')!);
  check(taskBoardStatus(savedTask()) === "inbox", "Starting implementation must not move an Inbox task");
  await act(async () => { await emit("mcp-tasks-updated", { repositoryRoot: repo.rootPath, tasks: [{ ...savedTask(), manualStatus: "inReview" }] }); }); await settle();
  await agentEvent({ kind: "cancelled" });
  check(taskBoardStatus(savedTask()) === "inReview", "Finishing a run must preserve explicit agent status changes");
  const details = dialog().querySelector<HTMLElement>('[aria-label="Task details"]')!;
  const properties = details.querySelector<HTMLElement>('[aria-label="Task properties"]')!;
  check(!details.querySelector('[aria-label="Parent task"]'), "Parent task must not appear in the detail form");
  check(details.querySelectorAll('[aria-label="Task status"]').length === 1, "Properties must contain one status control");
  check(details.querySelector('input')?.closest('label')?.textContent === "Task title", "The prominent title must retain its accessible label");
  check(details.querySelector('[aria-label="Issue description"]')!.getBoundingClientRect().top < properties.getBoundingClientRect().top, "Description must precede secondary task properties");
  for (const control of properties.querySelectorAll<HTMLElement>('button, input[type="date"]')) {
    const bounds = control.getBoundingClientRect(), panel = details.getBoundingClientRect();
    check(bounds.left >= panel.left && bounds.right <= panel.right, "Task property controls must fit inside the detail column");
  }
  const form = details.querySelector<HTMLElement>(".task-details-form")!;
  check(!properties.querySelector('.task-details-row > p:not(.task-details-control), .task-details-schedule > p:not([role="alert"])'), "Properties must omit explanatory helper text");
  const statusControl = properties.querySelector<HTMLElement>('[aria-label="Task status"]')!;
  await act(async () => statusControl.focus());
  const focusStyle = getComputedStyle(statusControl);
  check(parseFloat(focusStyle.outlineWidth) <= 1 && focusStyle.boxShadow === "none" && focusStyle.borderColor === "rgba(0, 0, 0, 0)", "Select focus must not show a double frame or ring");
  const propertyRows = [...properties.querySelectorAll<HTMLElement>(".task-details-row")];
  const savedStyle = form.style.cssText;
  form.style.width = "640px";
  form.style.flex = "none";
  await settle();
  const wideHeight = properties.getBoundingClientRect().height;
  check(Math.abs(propertyRows[0].getBoundingClientRect().top - propertyRows[1].getBoundingClientRect().top) < 1, "Status and color must share a row in wide detail forms");
  check(Math.abs(propertyRows[2].getBoundingClientRect().top - propertyRows[3].getBoundingClientRect().top) < 1, "Location and branch must share a row in wide detail forms");
  form.style.width = "300px";
  await settle();
  check(propertyRows[1].getBoundingClientRect().top >= propertyRows[0].getBoundingClientRect().bottom, "Narrow forms must stack properties without overlap");
  check(properties.getBoundingClientRect().height > wideHeight, "Two-column properties must use less vertical space");
  for (const control of properties.querySelectorAll<HTMLElement>('button, input[type="date"]')) {
    const bounds = control.getBoundingClientRect(), panel = form.getBoundingClientRect();
    check(bounds.left >= panel.left && bounds.right <= panel.right, "Narrow form controls must remain inside the form");
  }
  form.style.cssText = savedStyle;
  await settle();
  await click(properties.querySelector<HTMLElement>('[aria-label="Task status"]')!);
  await click([...document.querySelectorAll<HTMLElement>('[role="option"]')].find((element) => element.textContent?.trim() === "In review")!);
  check(JSON.parse(storage[taskStorageKey(repo.rootPath)])[0].manualStatus === "inReview", "Grouped status control must still save changes");
  check(tab("Detail").getAttribute("aria-selected") === "true", "Legacy Chat tab preference must open Detail with Chat visible");
  check(["Detail", "Draw", "Changes"].every((name) => tab(name)) && visible(composer()), "Detail, Draw and Changes should be tabs; Chat must remain visible");
  check(!tab("Sandbox"), "An empty sandbox must not be a tab in the task modal");
  check(!JSON.parse(storage[taskStorageKey(repo.rootPath)])[0].unreadAgentResult, "Opening the visible chat must mark its result read");
  const asset = { id: "agent-123-456-1.txt", name: "Agent report.txt", image: false };
  const assetEvent = { repositoryRoot: repo.rootPath, taskId: task.id, assets: [asset] };
  const savedAssets = () => JSON.parse(storage[taskStorageKey(repo.rootPath)])[0].assets;
  await act(async () => { await emit("mcp-task-assets-added", { ...assetEvent, repositoryRoot: "/other-repository" }); }); await settle();
  check(savedAssets().length === 0, "Asset events from another repository must be ignored");
  await act(async () => { await emit("mcp-task-assets-added", { ...assetEvent, taskId: "missing-task" }); }); await settle();
  check(savedAssets().length === 0, "Assets must attach only to their target task");
  await act(async () => { await emit("mcp-task-assets-added", assetEvent); }); await settle();
  check(savedAssets().length === 1 && savedAssets()[0].id === asset.id, "Agent assets must persist with the task");
  check(dialog().textContent?.includes(asset.name), "Agent assets must appear in task details");
  await act(async () => { await emit("mcp-task-assets-added", assetEvent); }); await settle();
  check(savedAssets().length === 1, "Repeated asset events must not duplicate attachments");
  const originalComposer = composer();
  await act(async () => {
    originalComposer.focus();
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(originalComposer, "Keep this draft while I review changes");
    originalComposer.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await click(tab("Changes")); assertSplit();
  await checkChanges();
  check(composer() === originalComposer && composer().value.includes("Keep this draft"), "Switching left tabs must preserve the chat and its draft");
  await click(tab("Detail")); assertSplit();
  await click(dialog().querySelector<HTMLElement>('[aria-label="Close task modal"]')!);
  await click(button("Gantt"));
  const ganttBar = document.querySelector<HTMLElement>(`.task-gantt-bar[aria-label^="${task.title}:"]`)!;
  check(!ganttBar.querySelector('[role="img"]') && !document.querySelector(`[title="${task.title}"] [aria-label="New agent result"]`), "Reading an agent reply must remove its indicator from both Gantt locations");
  await click(ganttBar); assertSplit();
  await click(tab("Changes")); assertSplit();
  check(changesPanel().querySelector('.task-changes-branches')?.textContent?.includes("develop"), "The comparison base must survive reopening the task");
  await chooseBase("main");
  check(composer().value.includes("Keep this draft"), "Gantt must share the task chat draft");
  await click(dialog().querySelector<HTMLElement>('[aria-label="Task actions"]')!);
  const items = [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')];
  check(items.some((item) => item.textContent?.includes("Clear conversation")) && items.some((item) => item.textContent?.includes("Delete task")), "Secondary chat and task actions must remain reachable");
  await click(items.find((item) => item.textContent?.includes("Enter Zen Mode"))!);
  check(visible(document.querySelector('[aria-label="Exit Zen Mode"]')), "Zen mode must remain reachable from the split chat");
  await click(document.querySelector<HTMLElement>('[aria-label="Exit Zen Mode"]')!); assertSplit();
  check(composer().value.includes("Keep this draft"), "Zen mode must preserve the chat draft");
  await click(tab("Detail"));
  await click(dialog().querySelector<HTMLElement>('[aria-label="Close task modal"]')!);
  await click(button("List"));
  check(!document.querySelector('[aria-label="Task orchestrator"]'), "The separate orchestrator sidebar must be removed");
  const listWorkspace = () => document.querySelector<HTMLElement>('[aria-label="Task workspace"]')!;
  const listTab = (name: string) => [...listWorkspace().querySelectorAll<HTMLButtonElement>('[role="tab"]')].find((element) => element.textContent?.startsWith(name))!;
  const listComposer = () => listWorkspace().querySelector<HTMLTextAreaElement>('[aria-label="Review Agent message"]')!;
  check(visible(listWorkspace()) && listComposer().value.includes("Keep this draft"), "List must show the selected task and preserve its chat draft inline");
  check(!listTab("Sandbox"), "An empty sandbox must not be a tab in List");
  const updateSandboxFixture = async (sandboxHtml?: string) => {
    const key = taskStorageKey(repo.rootPath);
    await settle();
    storage[key] = JSON.stringify(JSON.parse(storage[key]).map((entry: typeof task) => entry.id === task.id ? { ...entry, sandboxHtml } : entry));
    await act(async () => { await emit("frontend-storage-changed", { key, value: storage[key], source: "other-window" }); });
  };
  await updateSandboxFixture("<!doctype html><h1>Sandbox content</h1>");
  await click(listTab("Sandbox"));
  check(listTab("Sandbox").getAttribute("aria-selected") === "true", "New sandbox content must make the tab selectable");
  await updateSandboxFixture();
  check(!listTab("Sandbox") && listTab("Detail").getAttribute("aria-selected") === "true", "Clearing the open sandbox must remove the tab and return to Detail");
  await click(listTab("Changes"));
  check(listTab("Changes").getAttribute("aria-selected") === "true", "List must show task changes inline");
  await click(listTab("Detail"));
  await click(listWorkspace().querySelector<HTMLElement>('[aria-label="Task actions"]')!);
  const listActions = [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')];
  check(listActions.some((item) => item.textContent?.includes("Clear conversation")), "List chat actions must stay reachable");
  await click(listActions.find((item) => item.textContent?.includes("Enter Zen Mode"))!);
  await click(document.querySelector<HTMLElement>('[aria-label="Exit Zen Mode"]')!);
  check(listComposer().value.includes("Keep this draft"), "Leaving Zen mode must preserve the List chat draft");
  await click(button("Kanban"));
  await click(document.querySelector<HTMLElement>(`[aria-label="Drag ${task.title}"]`)!); assertSplit();
  await click(tab("Changes"));
  await click(button("Merge…"));
  const mergeButton = [...document.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')].filter((item) => item.textContent?.trim() === "Squash & merge").at(-1)!;
  check(mergeButton && !mergeButton.disabled, "Pending task changes must not block merging committed changes");
  await click(mergeButton);
  check(merges.length === 1 && merges[0].taskId === task.id && merges[0].targetBranch === "main", "Merge with pending changes did not reach the backend");
  check(taskBoardStatus(savedTask()) === "inReview", "Merging must not mark the task as Done");
  await click(tab("Detail"));
  await typeDescription(" saved when task closes");
  await act(async () => dialog().querySelector<HTMLButtonElement>('[aria-label="Close task modal"]')!.click());
  check(storedDescription().endsWith(" saved when task closes"), "Closing the task modal must save the description draft");
  await click(button(task.title));
  await typeDescription(" saved in original repository");
  currentRepository = { ...repo, rootPath: "/another-synthetic-repository", name: "Another repository" };
  await act(async () => { await emit("repository-changed", { rootPath: repo.rootPath, paths: [] }); });
  await settle();
  check(storedDescription().endsWith(" saved in original repository"), "Repository switching must save a pending description in its original repository");
  check(JSON.parse(storage[taskStorageKey(currentRepository.rootPath)] ?? "[]")?.length === 0, "Pending edits must not leak into the next repository");
  document.getElementById("result")!.textContent = "PASS: initial Draw fits distant elements and subsequent tab switches preserve its viewport; drawing follows initial and live Lotse light/dark theme without remounting or content changes; panning avoids scene serialization and task/context writes during movement; Excalidraw tab, live agent drawing additions/edits/deletions, validation, scoped writes, drawing persistence and on-demand access without automatic attachments; description drafts stay local until explicit save or leaving, survive concurrent agent/window changes with their cursor, flush on native close and repository changes; preserved detail scroll, Plan mode, inline List and Kanban/Gantt task dialog, compact headers, responsive width, tabs, Git toolbar, chat drafts, secondary actions, Zen mode and merging with pending task changes.";
  }
} catch (error) {
  document.getElementById("result")!.textContent = `FAIL: ${error instanceof Error ? error.stack : String(error)}`;
  console.error(error);
} finally {
  if (!new URLSearchParams(location.search).has("preview")) await act(async () => fixtureRoot?.unmount());
}
