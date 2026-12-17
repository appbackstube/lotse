// Full settings navigation with synthetic IPC; no native credentials or repository writes.
import { act } from "react";
import { createRoot } from "react-dom/client";
import { mockConvertFileSrc, mockWindows } from "@tauri-apps/api/mocks";
import { mockIPC } from "./mockTauri";
import { emit } from "@tauri-apps/api/event";
import { fileStore, initializeFileStore } from "../src/fileStore";
import { usageStorageKey } from "../src/usage";
import { agentsStorageKey, defaultAgentStorageKey } from "../src/agents";
import { normalizeTask, taskStorageKey } from "../src/tasks";
import { loadTaskStatuses, taskStatusStorageKey } from "../src/taskStatuses";
import { workspaceNavigationStorageKey } from "../src/workspaceNavigation";
import App from "../src/App";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
const repo = { rootPath: "/synthetic-settings", name: "Settings preview", currentBranch: "main", hasOrigin: true };
const agent = { id: "owner", title: "Product Owner", prompt: "Clarify goals." };
let feedEnabled = false;
const defaultApprovals = { prompts: "on_request", reviewer: "user", categories: {}, files: "workspace", network: false, paths: [], serverDefault: null, tools: {}, externalServers: {} };
let approvalSettings = defaultApprovals;
const approvalServers = [{ name: "docs", enabled: true, binding: "docs-binding" }, { name: "issues", enabled: true, binding: "issues-binding" }];
let approvalDiscoveries = 0;
const websiteCredentialReads: string[] = [];
let feedEntries = [{ id: "entry", taskId: "existing", taskTitle: "Original task", taskNumber: 7, agentName: "Reviewer", createdAt: 1797330000000, markdown: "**Status** ![external](https://example.com/image.png)" }];
const taskControlAcknowledgements: { operationId: string; error: string | null; result: { id: string } | null }[] = [];
const storage: Record<string, string> = {
  "chaoticreview.auth-onboarding-v1": "complete",
  [agentsStorageKey]: JSON.stringify([agent]),
  "chaoticreview.task-comment-sort-default": "newest",
  "chaoticreview.task-location-default": "workspace",
  [`chaoticreview.branch-prefix:${repo.rootPath}`]: "saved/",
  [usageStorageKey]: JSON.stringify([{ id: "recent", kind: "run", at: Date.now() - 86_400_000, agent: { id: "owner", title: "Product Owner" }, model: "model-a", playbook: { id: "book", title: "Review" } }, { id: "older", kind: "run", at: Date.now() - 14 * 86_400_000, agent: { id: "owner", title: "Product Owner" }, model: "model-a" }]),
  [taskStorageKey(repo.rootPath)]: JSON.stringify([normalizeTask({ id: "existing", title: "Existing task" })]),
};
mockWindows("main"); mockConvertFileSrc("macos");
mockIPC(async (command, args: any) => {
  if (command === "save_approval_settings") approvalSettings = args.settings;
  if (command === "load_approval_settings" || command === "save_approval_settings") return { settings: approvalSettings, toolNames: ["get_task_sandbox", "update_task_sandbox"], builtInApprovals: {}, externalServers: approvalServers };
  if (command === "discover_approval_tools") {
    approvalDiscoveries += 1;
    return Object.fromEntries(approvalServers.map(({ name, binding }) => [name, { binding, names: ["search", "read"] }]));
  }
  if (command === "list_website_credentials") { websiteCredentialReads.push(command); return []; }
  if (command === "get_feed_enabled") return feedEnabled;
  if (command === "voice_key_configured") return true;
  if (command === "set_feed_enabled") { feedEnabled = args.enabled; await emit("feed-settings-changed", feedEnabled); return; }
  if (command === "list_feed_entries") return [...feedEntries];
  if (command === "delete_feed_entry") { feedEntries = feedEntries.filter((entry) => entry.id !== args.id); await emit("feed-changed", repo.rootPath); return true; }
  if (command === "task_sandbox_supported" || command === "task_browser_supported") return true;
  if (command === "load_frontend_storage") return storage;
  if (command === "set_frontend_storage") { storage[args.key] = args.value; return; }
  if (command === "task_control_active") return args.repositoryRoot === repo.rootPath && args.operationId === "default-agent-task";
  if (command === "task_control_ack") { taskControlAcknowledgements.push(args); return; }
  if (command === "load_ai_settings") return { activeProvider: "openrouter", providers: [{ id: "openrouter", name: "OpenRouter", baseUrl: "https://openrouter.ai/api/v1", envKey: "OPENROUTER_API_KEY" }], repositoryProviders: {}, ripgrepAvailable: true, mcpUrl: "" };
  if (command === "current_repository" || command === "refresh_repository") return repo;
  if (command === "list_branch_refs") return { refs: ["main"], remoteRefs: ["origin/main"], defaultBase: "main", pullCount: 0, pushCount: 0 };
  if (command === "compare_working_copy") return { mode: "workingCopy", baseRef: null, compareRef: null, baseOid: "a".repeat(40), baseCommitOid: "a".repeat(40), compareCommitOid: "a".repeat(40), snapshotId: "snapshot", files: [] };
  if (command === "load_review" || command === "github_connection") return null;
  if (["scheduler_list", "list_memory", "agent_models", "load_mcp_servers", "list_website_credentials"].includes(command)) return [];
  if (command === "plugin:window|scale_factor") return 1;
  if (command === "plugin:window|theme") return "light";
  if (command === "plugin:window|is_maximized") return false;
  if (command === "plugin:window|inner_size" || command === "plugin:window|outer_size") return { width: innerWidth, height: innerHeight };
  if (["save_review", "set_mcp_context"].includes(command) || command.startsWith("plugin:window|")) return;
  if (command.startsWith("plugin:notification|")) return false;
  throw new Error(`Unexpected settings IPC: ${command}`);
}, { shouldMockEvents: true });
const check = (condition: unknown, message: string) => { if (!condition) throw new Error(message); };
const settle = async () => { await act(async () => { await new Promise((resolve) => setTimeout(resolve, 100)); }); };
const click = async (element: HTMLElement | null | undefined) => { check(element, "Missing control"); await act(async () => element!.click()); await settle(); };
const nav = (name: string) => [...document.querySelectorAll<HTMLButtonElement>('.settings-nav button')].find((item) => item.textContent === name);
const control = (label: string) => document.querySelector<HTMLElement>(`[aria-label="${label}"]`);
const change = async (input: HTMLInputElement | HTMLTextAreaElement, value: string) => {
  await act(async () => {
    Object.getOwnPropertyDescriptor(input instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype, "value")!.set!.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  }); await settle();
};
const active = () => document.querySelector<HTMLElement>('[data-settings-page]:not([hidden])');
const root = createRoot(document.getElementById("root")!);
try {
  await initializeFileStore(); await act(async () => root.render(<App />)); await settle();
  if (new URLSearchParams(location.search).has("main-tabs")) {
    const tabs = () => [...document.querySelectorAll<HTMLButtonElement>('[aria-label="Workspace mode"] button')];
    const order = () => tabs().map((button) => button.textContent?.trim()).join(",");
    const selected = () => tabs().find((button) => button.getAttribute("aria-pressed") === "true")?.textContent?.trim();
    const restart = async () => {
      await fileStore.flush();
      await act(async () => root.render(null));
      await act(async () => root.render(<App />)); await settle();
    };
    const chooseStart = async (label: string) => {
      await click(control("Show on Start"));
      await click([...document.querySelectorAll<HTMLElement>('[role="option"]')].find((item) => item.textContent === label));
    };
    check(order() === "Workspace,Tasks,Memory" && selected() === "Workspace", "Default tab order and startup mode must be unchanged");
    await click(control("Settings"));
    check((control("Move Workspace up") as HTMLButtonElement).disabled && (control("Move Feed down") as HTMLButtonElement).disabled, "The first and last tabs must not move out of bounds");
    await click(control("Move Memory up"));
    await click(control("Move Workspace down"));
    await chooseStart("Tasks");
    await click(control("Settings"));
    check(order() === "Memory,Workspace,Tasks" && selected() === "Workspace", "Reordering must update the header without changing the open tab");
    check(tabs()[0].getAttribute("aria-keyshortcuts") === "Meta+3 Control+3", "Reordering must preserve existing shortcuts");
    await restart();
    check(order() === "Memory,Workspace,Tasks" && selected() === "Tasks", "The saved order and start tab must survive restart");
    await click(control("Settings"));
    await click(control("Enable Feed"));
    await click(control("Move Feed up"));
    await chooseStart("Feed");
    await restart();
    check(order() === "Memory,Workspace,Feed,Tasks" && selected() === "Feed", "An enabled Feed can be reordered and selected at startup");
    await click(control("Settings"));
    await click(control("Enable Feed"));
    await restart();
    check(order() === "Memory,Workspace,Tasks" && selected() === "Workspace", "A disabled startup Feed must fall back to Workspace");
    check(JSON.parse(storage[workspaceNavigationStorageKey]).start === "feed", "Disabling Feed must not erase the saved choice");
    document.getElementById("result")!.textContent = "PASS: main tab order, saved startup tab, unchanged shortcuts and Feed fallback.";
  } else if (location.pathname.endsWith("feed-ui.html")) {
    check(![...document.querySelectorAll("button")].some((button) => button.textContent?.trim() === "Feed"), "Feed must start hidden");
    await click(control("Settings"));
    await click(control("Enable Feed"));
    await click(control("Settings"));
    const feedButton = () => [...document.querySelectorAll<HTMLButtonElement>("button")].find((button) => button.textContent?.trim() === "Feed");
    await click(feedButton());
    check(document.querySelector('[aria-label="Feed"] strong')?.textContent === "Status", "Feed Markdown must render");
    check(!document.querySelector('[aria-label="Feed"] img'), "Feed images must not load");
    check(document.querySelector('[aria-label="Feed"]')?.textContent?.includes("#7 Original task"), "Task snapshot must appear");
    check(!document.querySelector('[aria-label="Feed"] textarea'), "Feed must not offer a composer");
    feedEntries.unshift({ id: "live", taskId: "deleted", taskTitle: "Removed task", taskNumber: 8, agentName: "Agent", createdAt: 1797330001000, markdown: "Live update" });
    await act(async () => { await emit("feed-changed", repo.rootPath); }); await settle();
    check(document.querySelector('[aria-label="Feed"]')?.textContent?.includes("Live update"), "Feed must refresh on a post event");
    check(![...document.querySelectorAll('[aria-label="Feed"] button')].some((button) => button.textContent?.includes("Removed task")), "Deleted tasks must not have a link");
    feedEntries = feedEntries.filter((entry) => entry.id !== "live");
    await act(async () => { await emit("feed-changed", repo.rootPath); }); await settle();
    await click([...document.querySelectorAll<HTMLButtonElement>('[aria-label="Feed"] button')].find((button) => button.textContent?.includes("Original task")));
    check(document.querySelector('[aria-label="Workspace mode"] button[aria-pressed="true"]')?.textContent?.includes("Tasks"), "Task link must open Tasks");
    await click(feedButton());
    await click(control("Delete feed entry"));
    check(document.body.textContent?.includes("Delete feed entry?"), "Deletion must ask for confirmation");
    await click([...document.querySelectorAll<HTMLButtonElement>('[role="alertdialog"] button')].find((button) => button.textContent === "Cancel"));
    check(feedEntries.length === 1, "Cancel must keep the entry");
    await click(control("Settings"));
    await click(control("Enable Feed"));
    await click(control("Settings"));
    check(!feedButton() && document.querySelector('[aria-label="Workspace mode"] button[aria-pressed="true"]')?.textContent?.includes("Tasks"), "Disabling an open feed must switch to Tasks");
    await click(control("Settings")); await click(control("Enable Feed")); await click(control("Settings")); await click(feedButton());
    check(document.querySelector('[aria-label="Feed"]')?.textContent?.includes("Original task"), "Entries must remain after re-enabling");
    await click(control("Delete feed entry"));
    await click([...document.querySelectorAll<HTMLButtonElement>('[role="alertdialog"] button')].find((button) => button.textContent === "Delete"));
    check(feedEntries.length === 0 && document.querySelector('[aria-label="Feed"]')?.textContent?.includes("No feed entries yet"), "Confirmed deletion must refresh the feed");
    document.getElementById("result")!.textContent = "PASS: Feed settings, Markdown, retained entries and deletion";
  } else if (new URLSearchParams(location.search).has("focused")) {
    await click(control("Settings"));
    await click(nav("Tasks"));
    const tasksPage = active()!;
    const sectionFor = (label: string) => tasksPage.querySelector<HTMLElement>(`[aria-label="${label}"]`)?.closest("section");
    check(sectionFor("Default task comment order")?.querySelector("h2")?.textContent === "Display", "Comment order belongs in Display");
    for (const label of ["Default task location", "Default new branch start", "New branch prefix"]) check(sectionFor(label)?.querySelector("h2")?.textContent === "New task defaults", `${label} belongs in New task defaults`);
    check(control("Default task comment order")?.textContent?.includes("Newest first") && control("Default task location")?.textContent?.includes("Workspace") && (control("New branch prefix") as HTMLInputElement).value === "saved/", "Saved defaults must be restored");
    await click(control("Default task comment order"));
    await click([...document.querySelectorAll<HTMLElement>('[role="option"]')].find((item) => item.textContent === "Oldest first"));
    await click(control("Default task location"));
    await click([...document.querySelectorAll<HTMLElement>('[role="option"]')].find((item) => item.textContent === "New Branch"));
    await change(control("New branch prefix") as HTMLInputElement, "feature/");
    await click(control("Default new branch start"));
    await click([...document.querySelectorAll<HTMLElement>('[role="option"]')].find((item) => item.textContent === "origin/main (remote)"));
    await fileStore.flush();
    check(storage["chaoticreview.task-comment-sort-default"] === "oldest" && storage["chaoticreview.task-location-default"] === "worktree", "Global defaults must persist");
    check(storage[`chaoticreview.branch-prefix:${repo.rootPath}`] === "feature/" && storage[`chaoticreview.default-branch-start:${repo.rootPath}`] === "remote:origin/main", "Repository defaults must persist");
    check(JSON.parse(storage[taskStorageKey(repo.rootPath)])[0].worktreeStart === null, "Existing tasks must remain unchanged");
    document.getElementById("result")!.textContent = "PASS: task settings placement and persistence";
  } else if (!new URLSearchParams(location.search).has("visual")) {
  await click(control("Settings"));
  check(active()?.dataset.settingsPage === "general", "Settings must start on General");
  check(active()?.textContent?.includes("System notifications") && !active()?.textContent?.includes("Provider ID"), "General must contain its own controls");
  check(nav("General")?.getAttribute("aria-current") === "page", "Selected page missing accessible state");
  check(document.querySelectorAll('.settings-nav-group').length === 4, "Settings must have meaningful navigation groups");
  await click(nav("Usage"));
  check(active()?.textContent?.includes("Product Owner") && active()?.textContent?.includes("model runs"), "Usage must display the stored run breakdown");
  await click([...active()!.querySelectorAll<HTMLButtonElement>("button")].find((button) => button.textContent === "Playbooks"));
  check(active()?.querySelector("tbody")?.textContent?.includes("Review"), "Playbook breakdown must be selectable");
  const usagePeriod = active()!.querySelector<HTMLSelectElement>("select")!;
  await act(async () => { usagePeriod.value = "7"; usagePeriod.dispatchEvent(new Event("change", { bubbles: true })); }); await settle();
  check(active()?.querySelectorAll(".usage-card strong")[0].textContent === "1", "Period must filter the overview");
  await click(nav("Providers and Credentials"));
  check(active()?.querySelector<HTMLInputElement>("#voice-key")?.placeholder === "Key configured", "Providers and Credentials must show the existing shared Voice and Jev key without revealing it");
  const provider = control("Provider display name") as HTMLInputElement;
  await change(provider, "Draft provider");
  await click(nav("General"));
  await click(nav("Providers and Credentials"));
  check(provider.value === "Draft provider", "Provider draft lost during navigation");
  check(document.activeElement === document.querySelector('.settings-page-title'), "Page navigation must focus its heading");
  const search = control("Search settings") as HTMLInputElement;
  await change(search, "  KEYCHAIN  ");
  check(document.querySelectorAll('.settings-nav button').length === 1 && nav("Website credentials"), "Search must match setting keywords, ignoring case and whitespace");
  check(websiteCredentialReads.length === 0, "Opening or searching Settings must not read website credentials");
  await click(nav("Website credentials"));
  check(active()?.querySelector('form[aria-label="Website credential editor"]'), "Website credentials must be reachable");
  check(websiteCredentialReads.length > 0, "Opening Website credentials must load entries");
  await change(search, "no-matching-setting");
  check(document.querySelector('.settings-search-empty')?.textContent === "No settings found.", "Empty search must explain missing results");
  await change(search, "");
  await change(search, "playbooks");
  check(nav("Playbooks"), "Playbooks must be searchable in settings");
  await click(nav("Playbooks"));
  await change(search, "");
  const playbookManager = () => control("Playbook manager")!;
  const agentManager = () => control("Agent manager")!;
  const managerButton = (manager: HTMLElement, text: string) => [...manager.querySelectorAll<HTMLButtonElement>("button")].find((item) => item.textContent?.trim() === text);
  await change(playbookManager().querySelector<HTMLInputElement>("input")!, "Review plan");
  await change(playbookManager().querySelector<HTMLTextAreaElement>("textarea")!, "Review {{GOAL}}");
  await click(managerButton(playbookManager(), "+ Variable"));
  await change(playbookManager().querySelector<HTMLInputElement>('input[placeholder="GOAL"]')!, "GOAL");
  await change(playbookManager().querySelector<HTMLInputElement>('input[placeholder="What should the agent focus on?"]')!, "Goal");
  await click(nav("Agents"));
  check(active()?.dataset.settingsPage === "agents", "Agents settings page must be reachable");
  await change(agentManager().querySelector<HTMLInputElement>("input")!, "Draft role");
  await click(nav("Playbooks"));
  check(playbookManager().querySelector<HTMLInputElement>("input")!.value === "Review plan", "Navigation must preserve the playbook draft");
  await click(control("Close settings"));
  check(document.querySelector('[role="alertdialog"]'), "Closing with drafts must request confirmation");
  await click([...document.querySelectorAll<HTMLButtonElement>('[role="alertdialog"] button')].find((item) => item.textContent?.trim() === "Cancel"));
  check(playbookManager().querySelector<HTMLInputElement>("input")!.value === "Review plan", "Cancel must retain the draft");
  await click(managerButton(playbookManager(), "Save"));
  await fileStore.flush();
  check(JSON.parse(storage["chaoticreview.review-playbooks"])[0].variables[0].name === "GOAL", "Saving must preserve playbook variables");
  await click(managerButton(playbookManager(), "New playbook"));
  await change(playbookManager().querySelector<HTMLInputElement>("input")!, "Second plan");
  await click(managerButton(playbookManager(), "Save"));
  check(playbookManager().querySelector('[role="alert"]'), "An empty playbook prompt must be rejected");
  await change(playbookManager().querySelector<HTMLTextAreaElement>("textarea")!, "Check the result");
  await click(managerButton(playbookManager(), "Save"));
  await click(control("Move Second plan up"));
  await fileStore.flush();
  check(JSON.parse(storage["chaoticreview.review-playbooks"])[0].title === "Second plan", "Playbook ordering must persist");
  await click(managerButton(playbookManager(), "Delete"));
  await click([...document.querySelectorAll<HTMLButtonElement>('[role="alertdialog"] button')].find((item) => item.textContent?.trim() === "Delete"));
  await fileStore.flush();
  check(JSON.parse(storage["chaoticreview.review-playbooks"]).length === 1, "Deleting a playbook must persist");
  await click(nav("Agents"));
  check(agentManager().querySelector<HTMLInputElement>("input")!.value === "Draft role", "Navigation must preserve the agent draft");
  await click(control("Close settings"));
  await click([...document.querySelectorAll<HTMLButtonElement>('[role="alertdialog"] button')].find((item) => item.textContent?.trim() === "Discard"));
  await click(control("Settings"));
  await click(nav("Agents"));
  check(agentManager().querySelector<HTMLInputElement>("input")!.value === agent.title, "Discard must restore the saved agent");
  await click(nav("Playbooks"));
  check(playbookManager().querySelector<HTMLInputElement>("input")!.value === "Review plan", "Saved playbooks must survive closing settings");
  for (const [name, id] of [["Tasks", "tasks"], ["Agent preferences", "agent"], ["MCP servers", "mcp"], ["GitHub", "github"], ["Repository", "repository"], ["Diagnostics", "diagnostics"]]) {
    await click(nav(name));
    check(active()?.dataset.settingsPage === id, `${name} page is not reachable`);
  }
  await click(nav("Agent preferences"));
  for (const label of ["Default task comment order", "Default task location", "Default new branch start", "New branch prefix"]) {
    check(!active()?.querySelector(`[aria-label="${label}"]`), `${label} must not be in Agent preferences`);
  }
  await click(nav("Tasks"));
  const tasksPage = active()!;
  const sectionFor = (label: string) => tasksPage.querySelector<HTMLElement>(`[aria-label="${label}"]`)?.closest("section");
  check(sectionFor("Default task comment order")?.querySelector("h2")?.textContent === "Display", "Comment order belongs in Display");
  for (const label of ["Default task location", "Default new branch start", "New branch prefix"]) {
    check(sectionFor(label)?.querySelector("h2")?.textContent === "New task defaults", `${label} belongs in New task defaults`);
  }
  check(control("Default task comment order")?.textContent?.includes("Newest first"), "Saved global comment order must remain selected");
  check(control("Default task location")?.textContent?.includes("Workspace"), "Saved global task location must remain selected");
  check((control("New branch prefix") as HTMLInputElement).value === "saved/", "Saved repository branch prefix must remain selected");
  check(sectionFor("Default task comment order")?.textContent?.includes("Global default"), "Comment order scope must be clear");
  check(sectionFor("Default task location")?.textContent?.includes("Global default") && sectionFor("Default task location")?.textContent?.includes("Repository default"), "Task default scopes must be clear");
  await click(control("Default task comment order"));
  await click([...document.querySelectorAll<HTMLElement>('[role="option"]')].find((item) => item.textContent === "Oldest first"));
  await click(control("Default task location"));
  await click([...document.querySelectorAll<HTMLElement>('[role="option"]')].find((item) => item.textContent === "New Branch"));
  await change(control("New branch prefix") as HTMLInputElement, "feature/");
  check(control("Default new branch start")?.textContent?.includes("Choose for each task"), "New branch start must initially be unset");
  await click(control("Default new branch start"));
  await click([...document.querySelectorAll<HTMLElement>('[role="option"]')].find((item) => item.textContent === "origin/main (remote)"));
  await fileStore.flush();
  check(storage["chaoticreview.task-comment-sort-default"] === "oldest" && storage["chaoticreview.task-location-default"] === "worktree", "Global defaults must persist under existing keys");
  check(storage[`chaoticreview.branch-prefix:${repo.rootPath}`] === "feature/" && !storage["chaoticreview.branch-prefix:/another-repository"], "Branch prefix must persist per repository");
  check(storage[`chaoticreview.default-branch-start:${repo.rootPath}`] === "remote:origin/main", "Remote branch default must persist per repository");
  check(JSON.parse(storage[taskStorageKey(repo.rootPath)])[0].worktreeStart === null, "Changing the default must not modify existing tasks");
  await click(nav("Tasks"));
  const statusNames = () => [...document.querySelectorAll<HTMLInputElement>('.task-status-settings-name')].map((input) => input.value);
  check(statusNames().join(",") === "Inbox,Planning,In development,In review,Done", "Existing statuses must appear in board order");
  check(!document.querySelector('.task-status-settings-card [aria-label^="Type"]'), "Status settings must not expose type controls");
  await click([...active()!.querySelectorAll<HTMLButtonElement>('button')].find((button) => button.textContent?.trim() === "Add status"));
  const statusName = control("Status name: New status") as HTMLInputElement;
  await change(statusName, "Quality assurance");
  await act(async () => statusName.blur()); await settle();
  const dragHandle = control("Status name: Quality assurance")!.closest('.task-status-settings-row')!.querySelector<HTMLElement>('[draggable]')!;
  const dropRow = control("Status name: Done")!.closest('.task-status-settings-row')!;
  const dataTransfer = new DataTransfer();
  await act(async () => dragHandle.dispatchEvent(new DragEvent("dragstart", { bubbles: true, dataTransfer }))); await settle();
  await act(async () => dropRow.dispatchEvent(new DragEvent("dragover", { bubbles: true, cancelable: true, dataTransfer }))); await settle();
  await act(async () => dropRow.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer }))); await settle();
  check(statusNames()[4] === "Quality assurance", "Dragging must reorder custom statuses");
  await click(control("Move Quality assurance up"));
  check(statusNames()[3] === "Quality assurance", "Arrow controls must move custom statuses up");
  await click(control("Move Quality assurance down"));
  check(statusNames()[4] === "Quality assurance", "Arrow controls must reorder custom statuses");
  await click(control("Default status"));
  await click([...document.querySelectorAll<HTMLElement>('[role="option"]')].find((item) => item.textContent === "Quality assurance"));
  await fileStore.flush();
  const workflow = JSON.parse(storage[taskStatusStorageKey(repo.rootPath)]);
  const qa = workflow.statuses.find((status: any) => status.label === "Quality assurance");
  check(workflow.defaultStatus === qa.id && loadTaskStatuses("/another-repository").defaultStatus === "inbox", "Default and ordering must persist per repository");
  await click(control("Close settings"));
  await click([...document.querySelectorAll<HTMLElement>('button')].find((item) => item.textContent?.trim() === "Tasks"));
  await click(control("New task"));
  check(control("Status")?.textContent?.includes("Quality assurance"), "New tasks must use the configured default");
  await change(document.querySelector<HTMLInputElement>('input[placeholder="Task title"]')!, "Custom workflow task");
  await click(document.querySelector<HTMLElement>('[role="dialog"] button[type="submit"]'));
  await fileStore.flush();
  const createdTask = JSON.parse(storage[taskStorageKey(repo.rootPath)]).find((task: any) => task.title === "Custom workflow task");
  check(createdTask?.manualStatus === qa.id, "New tasks must keep their custom status");
  check(createdTask?.worktreeStart?.kind === "remote" && createdTask.worktreeStart.branch === "origin/main", "New tasks must inherit the configured branch start");
  await click(control("Settings")); await click(nav("Tasks"));
  check(statusNames()[4] === "Quality assurance", "Reopening settings must preserve custom status order");
  await click(control("Delete Quality assurance"));
  await click([...document.querySelectorAll<HTMLElement>('[role="dialog"] button')].find((button) => button.textContent?.trim() === "Delete status"));
  await fileStore.flush();
  check(!statusNames().includes("Quality assurance"), "Deleted status must disappear");
  check(JSON.parse(storage[taskStorageKey(repo.rootPath)]).find((task: any) => task.title === "Custom workflow task")?.manualStatus === "inbox", "Deleting a status must move its tasks to the chosen replacement");
  check(loadTaskStatuses(repo.rootPath).defaultStatus === "inbox", "Deleting the default must replace it");
  check((control("Delete Done") as HTMLButtonElement)?.disabled, "Completion status must remain available for completed tasks");
  const chooseApprovalOption = async (label: string, value: string) => {
    await click(control(label));
    await click([...document.querySelectorAll<HTMLElement>('[role="option"]')].find((item) => item.textContent === value));
  };
  const approvalsButton = (text: string) => [...active()!.querySelectorAll<HTMLButtonElement>("button")].find((button) => button.textContent?.trim() === text);
  await click(nav("Approvals & Access"));
  await chooseApprovalOption("Approval prompts", "Don’t request approval");
  check(active()?.textContent?.includes("does not grant more access"), "Never ask must explain that it does not grant access");
  await chooseApprovalOption("File access", "Custom profile");
  await click(approvalsButton("Add path"));
  await change(control("Path 1") as HTMLInputElement, "/tmp/work");
  await chooseApprovalOption("Access for path 1", "Read and write");
  await click(approvalsButton("Add path"));
  await change(control("Path 2") as HTMLInputElement, "/tmp/work/private");
  await chooseApprovalOption("Access for path 2", "Block access");
  await chooseApprovalOption("Network access", "Allow network access");
  await click(active()?.querySelector<HTMLElement>("summary"));
  await chooseApprovalOption("Approval rule for get_task_sandbox", "Pre-allow");
  await chooseApprovalOption("Approval rule for update_task_sandbox", "Require confirmation");
  check(approvalDiscoveries === 0, "Opening approvals must not discover external tools automatically");
  await chooseApprovalOption("docs server default", "Pre-allow");
  await click(approvalsButton("Load tools"));
  const toolRules = (name: string) => [...active()!.querySelectorAll<HTMLElement>("summary")].find((item) => item.textContent?.startsWith(`${name} tool rules`));
  await click(toolRules("docs"));
  const approvalValue = (label: string) => control(label)?.querySelector('[data-slot="select-value"]')?.textContent;
  check(approvalValue("Approval rule for docs: search") === "Pre-allow" && approvalValue("Approval rule for docs: read") === "Pre-allow", "Tools must show the inherited server default");
  await chooseApprovalOption("Approval rule for docs: search", "Disable tool");
  await chooseApprovalOption("docs server default", "Require confirmation");
  check(approvalValue("Approval rule for docs: search") === "Disable tool" && approvalValue("Approval rule for docs: read") === "Require confirmation", "Changing the default must update inherited tools without replacing exceptions");
  await chooseApprovalOption("Approval rule for docs: search", "Use server default");
  check(approvalValue("Approval rule for docs: search") === "Require confirmation", "Resetting a tool must display the inherited default again");
  await chooseApprovalOption("Approval rule for docs: search", "Disable tool");
  await click(toolRules("issues"));
  await chooseApprovalOption("Approval rule for issues: search", "Pre-allow");
  await click(approvalsButton("Save settings"));
  check(approvalSettings.prompts === "never" && approvalSettings.network && approvalSettings.paths.length === 2, "Central settings must save both path rules and independent network access");
  check(JSON.stringify(approvalSettings.tools) === JSON.stringify({ get_task_sandbox: "approve", update_task_sandbox: "prompt" }), `The two tool rules must save independently: ${JSON.stringify(approvalSettings.tools)}`);
  const external = approvalSettings.externalServers as Record<string, { serverDefault: string | null; tools: Record<string, string>; binding: string }>;
  check(external.docs?.serverDefault === "prompt" && external.docs.tools.search === "disabled" && !("read" in external.docs.tools) && external.docs.binding === "docs-binding"
    && external.issues?.serverDefault === null && external.issues.tools.search === "approve" && external.issues.binding === "issues-binding",
  `External defaults and same-name tool rules must save per server: ${JSON.stringify(external)}`);
  await click(nav("Agents"));
  await click(nav("Approvals & Access"));
  await click(toolRules("docs"));
  check(control("Approval rule for docs: search")?.textContent?.includes("Disable tool"), "Saved disabled tools must remain editable without discovery");
  await click(nav("Agents"));
  check(!control("Agent approval mode"), "Agents must not have a separate approval control");
  await click(control("Close settings"));
  check(!control("Approval mode"), "Composer must not have a separate approval control");
  await click(control("Settings"));
  await click(nav("General"));
  const diff = control("Default diff view");
  await click(diff);
  await click([...document.querySelectorAll<HTMLElement>('[role="option"]')].find((item) => item.textContent === "Unified"));
  check(diff?.textContent?.includes("Unified"), "Existing setting controls must still work");
  await click(control("Close settings"));
  check(!document.querySelector('.settings-layout'), "Close settings must return to workspace");
  await click(control("GitHub Inbox (0)"));
  await click([...document.querySelectorAll<HTMLElement>('.github-inbox-popover button')].find((item) => item.textContent === "Connect GitHub"));
  check(active()?.dataset.settingsPage === "github", "Inbox shortcut must open GitHub directly");
  check(document.documentElement.scrollWidth <= innerWidth, "Settings must fit the viewport");
  await change(control("Search settings") as HTMLInputElement, "default agent");
  await click(nav("Agent preferences"));
  const defaultAgentLabel = () => control("Default agent")?.querySelector('[data-slot="select-value"]')?.textContent;
  check(defaultAgentLabel() === "None", "Default agent must start at None");
  const chooseAgent = async (name: string) => {
    await click(control("Default agent"));
    await click([...document.querySelectorAll<HTMLElement>('[role="option"]')].find((item) => item.textContent === name));
    await fileStore.flush();
  };
  await chooseAgent(agent.title);
  check(storage[defaultAgentStorageKey] === agent.id, "Default agent selection must persist");
  await click(control("Close settings"));
  check(control("Agent role")?.textContent === "None", "Changing defaults must preserve the current review role");
  await click([...document.querySelectorAll<HTMLElement>('button')].find((item) => item.textContent?.trim() === "Tasks"));
  await click(control("New task"));
  await change(document.querySelector<HTMLInputElement>('input[placeholder="Task title"]')!, "With default agent");
  await click(document.querySelector<HTMLElement>('[role="dialog"] button[type="submit"]'));
  await act(async () => { await emit("task-control-request", { repositoryRoot: repo.rootPath, operationId: "default-agent-task", callerTaskId: null, name: "create_task", arguments: { title: "From MCP" } }); });
  await settle(); await fileStore.flush();
  const taskControlAck = taskControlAcknowledgements.find((entry) => entry.operationId === "default-agent-task");
  check(taskControlAck && !taskControlAck.error && taskControlAck.result?.id, `MCP task creation must succeed: ${taskControlAck?.error ?? "no acknowledgement"}`);
  const tasks = JSON.parse(storage[taskStorageKey(repo.rootPath)]);
  check(tasks.find((task: any) => task.id === taskControlAck?.result?.id)?.title === "From MCP", "Acknowledged MCP task must be persisted");
  check(tasks.find((task: any) => task.id === "existing").chatAgent === null, "Existing tasks must keep their role");
  for (const title of ["With default agent", "From MCP"]) {
    check(tasks.find((task: any) => task.title === title)?.chatAgent?.prompt === agent.prompt, "New tasks must inherit the default agent prompt");
  }
  await act(async () => root.render(null));
  await act(async () => root.render(<App />)); await settle();
  check(control("Agent role")?.textContent === agent.title, "New reviews must inherit the saved default after remounting");
  check(!control("Approval mode"), "Composer must not restore a legacy control after remounting");
  await click(control("Settings")); await click(nav("Approvals & Access"));
  check((control("Path 2") as HTMLInputElement).value === "/tmp/work/private", "Both custom paths must survive remounting");
  await click(control("Remove path 2"));
  check(!control("Path 2"), "A path rule can be removed independently");
  await click(approvalsButton("Restore defaults")); await click(approvalsButton("Save settings"));
  check(approvalSettings.paths.length === 0 && !approvalSettings.network && Object.keys(approvalSettings.tools).length === 0, "Restoring defaults must clear all exceptions");
  await click(nav("Agent preferences"));
  check(defaultAgentLabel() === agent.title, "Settings must restore the saved default");
  await chooseAgent("None");
  check(storage[defaultAgentStorageKey] === "", "None must clear the default");
  await chooseAgent(agent.title);
  await act(async () => {
    fileStore.setItem(agentsStorageKey, "[]");
    window.dispatchEvent(new StorageEvent("storage", { key: agentsStorageKey, newValue: "[]" }));
  }); await settle();
  check(defaultAgentLabel() === "None", "Missing or deleted default agents must fall back to None");
  await click(control("Close settings"));
  check(control("Agent role")?.textContent === agent.title, "Deleting a saved agent must preserve existing review roles");
  await act(async () => root.render(null));
  await act(async () => root.render(<App />)); await settle();
  check(control("Agent role")?.textContent === "None", "New reviews must fall back to None when the default agent is missing");
  await click(control("Settings"));
  if (new URLSearchParams(location.search).has("preview")) await click(nav("General"));
  document.getElementById("result")!.textContent = "PASS: task status management, settings navigation, central approvals and access, agent defaults and persistence.";
  }
} catch (error) {
  document.getElementById("result")!.textContent = `FAIL: ${error instanceof Error ? error.stack : error}`;
} finally {
  if (!new URLSearchParams(location.search).has("preview") && !new URLSearchParams(location.search).has("visual")) await act(async () => root.unmount());
}
