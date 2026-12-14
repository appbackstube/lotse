import { act } from "react";
import { createRoot } from "react-dom/client";
import { mockConvertFileSrc, mockWindows } from "@tauri-apps/api/mocks";
import { mockIPC } from "./mockTauri";
import { initializeFileStore } from "../src/fileStore";
import { voiceModelKey } from "../src/components/VoiceSettings";
import { normalizeTask, taskStorageKey } from "../src/tasks";
import App from "../src/App";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
const repo = { rootPath: "/synthetic-audio", name: "Audio fixture", currentBranch: "main", hasOrigin: true };
const comparison = { mode: "workingCopy", baseRef: null, compareRef: null, baseOid: "a".repeat(40), baseCommitOid: "a".repeat(40), compareCommitOid: "a".repeat(40), snapshotId: "snapshot", files: [] };
const task = normalizeTask({ id: "12345678-1234-1234-1234-123456789abc", title: "Audio test task", manualStatus: "inbox", location: "workspace" })!;
const storage: Record<string, string> = { "chaoticreview.auth-onboarding-v1": "complete", "chaoticreview.task-view": JSON.stringify({ [repo.rootPath]: "kanban" }), [voiceModelKey]: "openai/whisper-1", [taskStorageKey(repo.rootPath)]: JSON.stringify([task]) };
const recording = { id: "agent-1-2-3", title: "Audio recording", startedAt: Date.now(), durationMs: 12000, summary: "The team agreed to review the next release." };
let history: Array<Omit<typeof recording, "summary"> & { summary: string | null }> = [];
let complete: (failed: boolean) => void;
let copied = "";
let downloaded: unknown;
let deny = false;
let starts = 0;
let stops = 0;
const permissionError = "Allow microphone access in System Settings.";
const summaryError = "Audio saved, but the summary could not be generated.";
Object.defineProperty(navigator, "clipboard", { value: { writeText: async (text: string) => { copied = text; } } });

mockWindows("main"); mockConvertFileSrc("macos");
mockIPC(async (command, args: any) => {
  if (command === "load_frontend_storage") return storage;
  if (command === "set_frontend_storage") { storage[args.key] = args.value; return; }
  if (command === "list_audio_recordings") return history;
  if (command === "start_audio_recording") {
    if (deny) throw permissionError;
    check(args.model === storage[voiceModelKey], "Widget must use the Composer model");
    starts++;
    return Date.now() - 12_000;
  }
  if (command === "stop_audio_recording") {
    stops++;
    return new Promise<void>((resolve, reject) => {
      complete = (failed: boolean) => {
        history = [{ ...recording, summary: failed ? null : recording.summary }];
        if (failed) reject(summaryError);
        else resolve();
      };
    });
  }
  if (command === "download_audio_recording") { downloaded = args.id; return; }
  if (command === "current_repository" || command === "refresh_repository") return repo;
  if (command === "list_branch_refs") return { refs: ["main"], remoteRefs: [], defaultBase: "main", pullCount: 0, pushCount: 0 };
  if (command === "compare_working_copy") return comparison;
  if (command === "task_git_status") return { repository: repo, upstream: null, pullCount: 0, pushCount: 0, dirty: false };
  if (command === "load_ai_settings") return { activeProvider: "openrouter", providers: [{ id: "openrouter", name: "Fixture provider", baseUrl: "https://example.invalid", envKey: "FIXTURE_API_KEY" }], repositoryProviders: {}, ripgrepAvailable: true, mcpUrl: "" };
  if (command === "load_review" || command === "github_connection") return null;
  if (command === "agent_models") return [{ model: "synthetic", displayName: "Default" }];
  if (["scheduler_list", "load_mcp_servers", "list_memory", "list_task_assets", "list_task_file_diffs"].includes(command)) return [];
  if (["task_sandbox_supported", "task_browser_supported"].includes(command) || command.startsWith("plugin:notification|")) return false;
  if (["save_review", "set_mcp_context"].includes(command) || command.startsWith("plugin:window|")) return;
  throw new Error(`Unexpected IPC: ${command}`);
}, { shouldMockEvents: true });

function check(condition: unknown, message: string): asserts condition { if (!condition) throw new Error(message); }
const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
const evidence = new URLSearchParams(location.search).has("evidence");
const hold = () => evidence ? act(async () => { await wait(1400); }) : Promise.resolve();
const button = (label: string) => [...document.querySelectorAll<HTMLButtonElement>("button")].find(item => item.offsetWidth && (item.textContent?.trim() === label || item.getAttribute("aria-label") === label));
const click = async (label: string) => {
  const item = button(label);
  check(item, `Missing button: ${label}`);
  await act(async () => item.click());
  await act(async () => { await wait(200); });
};
const result = document.getElementById("result")!;
const root = createRoot(document.getElementById("root")!);
try {
  await initializeFileStore();
  await act(async () => root.render(<App />));
  await act(async () => { await wait(600); });
  const trigger = button("Audio recordings");
  check(trigger?.nextElementSibling?.classList.contains("ios-nav-divider") && trigger.nextElementSibling.nextElementSibling?.getAttribute("title") === "Pomodoro timer", "Widget and divider must be immediately before the main Pomodoro");
  await click("Audio recordings");
  await click("Start recording");
  await hold();
  await click("Audio recordings: recording in progress");
  await click("Tasks");
  const taskEntry = [...document.querySelectorAll<HTMLElement>("[role=button],button")].find(item => item.offsetWidth && item.textContent?.includes(task.title));
  check(taskEntry, "Missing test task");
  await act(async () => taskEntry.click());
  await act(async () => { await wait(300); });
  await hold();
  await click("Close task modal");
  await click("Audio recordings: recording in progress");
  check(starts === 1 && stops === 0, "Opening a task must not restart or stop capture");
  await click("Stop recording");
  check(button("Generating summary…")?.disabled, "Processing label must be in the disabled recording button");
  await hold();
  await act(async () => complete(false));
  const row = () => [...document.querySelectorAll<HTMLButtonElement>("button")].find(item => item.offsetWidth && item.querySelector("strong")?.textContent === recording.title);
  check(row(), "Missing saved recording");
  await act(async () => row()!.click());
  await click("Copy summary");
  await click("Download audio");
  const panel = document.querySelector('[data-slot="popover-content"]');
  check(copied === recording.summary && downloaded === recording.id && panel?.textContent?.includes("Summary copied.") && !button("Copy transcript"), "Summary copy and audio download must target the selected recording");
  await hold();
  await click("All recordings");
  deny = true;
  await click("Start recording");
  check(panel?.textContent?.includes(permissionError) && button("Start recording"), "Permission denial must restore the start control and explain the error");
  await hold();
  deny = false;
  await click("Start recording");
  await click("Stop recording");
  await act(async () => complete(true));
  check(panel?.textContent?.includes(summaryError), "Processing failure must be visible");
  await act(async () => row()!.click());
  check(button("Copy summary")?.disabled && !button("Download audio")?.disabled, "Audio must remain available when summarization fails");
  await hold();
  result.textContent = "PASS: toolbar placement, recording across task modal, processing state, copy, download, permission and summary errors";
} catch (error) {
  result.textContent = `FAIL: ${error}`;
} finally {
  if (!evidence || result.textContent?.startsWith("FAIL")) await act(async () => root.unmount());
}
