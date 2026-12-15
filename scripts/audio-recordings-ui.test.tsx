import { act } from "react";
import { createRoot } from "react-dom/client";
import { mockConvertFileSrc, mockWindows } from "@tauri-apps/api/mocks";
import { mockIPC } from "./mockTauri";
import { fileStore, initializeFileStore } from "../src/fileStore";
import { normalizeTask, taskStorageKey } from "../src/tasks";
import App from "../src/App";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
const repo = { rootPath: "/synthetic-audio", name: "Audio fixture", currentBranch: "main", hasOrigin: true };
const comparison = { mode: "workingCopy", baseRef: null, compareRef: null, baseOid: "a".repeat(40), baseCommitOid: "a".repeat(40), compareCommitOid: "a".repeat(40), snapshotId: "snapshot", files: [] };
const task = normalizeTask({ id: "12345678-1234-1234-1234-123456789abc", title: "Audio test task", manualStatus: "inbox", location: "workspace" })!;
const storage: Record<string, string> = { "chaoticreview.auth-onboarding-v1": "complete", "chaoticreview.task-view": JSON.stringify({ [repo.rootPath]: "kanban" }), [taskStorageKey(repo.rootPath)]: JSON.stringify([task]) };
const recording = { id: "agent-1-2-3", title: "Planung des nächsten Releases", startedAt: Date.now(), durationMs: 12000, language: "de-DE", hasTranscript: true, summary: "Das Team prüft das nächste Release." };
const muteMarker = { startMs: 0, endMs: 2000, source: "System audio", muted: true, text: "Not recorded (source muted)." };
const transcript = { segments: [
  { startMs: 0, source: "Microphone", text: "Was prüfen wir als Nächstes?" },
  muteMarker,
  { startMs: 3000, source: "System audio", text: "Wir prüfen das nächste Release." },
] };
const regenerated = "Nächster Schritt: Das Release prüfen.";
let history: Array<Omit<typeof recording, "summary"> & { summary: string | null }> = [];
let complete: (failed: boolean) => void;
let copied = "";
let downloaded: unknown;
let deny = false;
let starts = 0;
let stops = 0;
const muted = { microphone: false, systemAudio: false };
let lastStart: { microphoneMuted: boolean; systemAudioMuted: boolean } | undefined;
let acknowledgeMute: (() => void) | undefined;
const permissionError = "Allow microphone access in System Settings.";
const summaryError = "Audio saved, but the summary could not be generated.";
Object.defineProperty(navigator, "clipboard", { value: { writeText: async (text: string) => { copied = text; } } });

mockWindows("main"); mockConvertFileSrc("macos");
mockIPC(async (command, args: any) => {
  if (command === "load_frontend_storage") return storage;
  if (command === "set_frontend_storage") {
    if (!args.key.startsWith("chaoticreview.")) throw new Error("Invalid frontend storage key");
    storage[args.key] = args.value;
    return;
  }
  if (command === "list_audio_recordings") return history;
  if (command === "audio_recording_languages") return ["de-DE", "en-US"];
  if (command === "live_audio_transcript") return muted.systemAudio ? { segments: [transcript.segments[0], { ...muteMarker, endMs: undefined }] } : transcript;
  if (command === "audio_recording_levels") return { microphone: muted.microphone ? 0 : 0.25, systemAudio: muted.systemAudio ? 0 : 0.36 };
  if (command === "set_audio_recording_muted") {
    const source = args.source as keyof typeof muted;
    check(source === "microphone" || source === "systemAudio", "Unknown source in mute request");
    return new Promise<void>((resolve) => {
      acknowledgeMute = () => { muted[source] = args.muted; resolve(); };
    });
  }
  if (command === "get_audio_transcript") { check(args.id === recording.id, "Requested the wrong transcript"); return transcript; }
  if (command === "regenerate_audio_summary") {
    check(args.id === recording.id, "Regeneration must target the saved transcript");
    history = [{ ...recording, title: "Release-Termin und nächste Schritte", summary: regenerated }];
    return;
  }
  if (command === "start_audio_recording") {
    if (deny) throw permissionError;
    check(args.language === "de-DE" && !args.model, "Recording must use the selected Apple Speech locale without a cloud model");
    lastStart = args;
    muted.microphone = args.microphoneMuted;
    muted.systemAudio = args.systemAudioMuted;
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
const focused = new URLSearchParams(location.search).has("focused");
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
  const trigger = button("Meeting Notes");
  check(trigger?.nextElementSibling?.classList.contains("ios-nav-divider") && trigger.nextElementSibling.nextElementSibling?.getAttribute("title") === "Pomodoro timer", "Widget and divider must be immediately before the main Pomodoro");
  await click("Meeting Notes");
  await click("Meeting Notes settings");
  const language = document.querySelector<HTMLSelectElement>("#meeting-language");
  check(language, "Missing transcription language selector");
  await act(async () => {
    language.value = "de-DE";
    language.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await fileStore.flush();
  check(storage["chaoticreview.audio-recording-language"] === "de-DE", "The selected transcription language must be saved");
  await click("Close settings");
  await click("Meeting Notes");
  await click("Mute system audio");
  check(button("Mute system audio")?.getAttribute("aria-pressed") === "true", "System audio can be muted before starting");
  check(button("Mute system audio")?.nextElementSibling?.getAttribute("role") === "meter", "The source meter must follow its mute button");
  await click("Start recording");
  check(lastStart?.systemAudioMuted === true && lastStart.microphoneMuted === false, "Native capture must start with the requested independent mute states");
  const level = (source: string) => document.querySelector(`[aria-label="${source} level"]`)?.getAttribute("aria-valuenow");
  check(level("Microphone") === "50" && level("System audio") === "0", "The unmuted microphone must meter independently");
  check(document.querySelector('[aria-label="Transcript segments"]')?.textContent?.includes("Not recorded (source muted)."), "The live transcript must show the muted interval");
  await hold();
  await click("Mute microphone");
  check(button("Mute microphone")?.getAttribute("aria-pressed") === "false", "Do not show muted until native capture confirms");
  await act(async () => acknowledgeMute?.());
  check(level("Microphone") === "0" && button("Mute system audio")?.getAttribute("aria-pressed") === "true", "Muting microphone must not unmute system audio");
  for (const label of ["Mute system audio", "Mute microphone"]) {
    await click(label);
    await act(async () => acknowledgeMute?.());
  }
  await act(async () => { await wait(1100); });
  const liveText = document.querySelector('[aria-label="Transcript segments"]')?.textContent;
  check(liveText?.includes("Microphone") && liveText.includes("System audio"), "Live transcript must show both sources");
  if (!focused) {
    await hold();
    await click("Meeting Notes: recording in progress");
    await click("Tasks");
    const taskEntry = [...document.querySelectorAll<HTMLElement>("[role=button],button")].find(item => item.offsetWidth && item.textContent?.includes(task.title));
    check(taskEntry, "Missing test task");
    await act(async () => taskEntry.click());
    await act(async () => { await wait(300); });
    await hold();
    await click("Close task modal");
    await click("Meeting Notes: recording in progress");
    check(starts === 1 && stops === 0, "Opening a task must not restart or stop capture");
  }
  await click("Stop recording");
  check(button("Saving recording and generating summary…")?.disabled, "Processing label must be in the disabled recording button");
  await hold();
  await act(async () => complete(false));
  const row = () => [...document.querySelectorAll<HTMLButtonElement>("button")].find(item => item.offsetWidth && item.querySelector("strong")?.textContent === recording.title);
  check(row(), "Missing saved recording");
  await act(async () => row()!.click());
  const panel = document.querySelector('[data-slot="popover-content"]');
  if (!focused) {
    await click("Copy summary");
    await click("Download audio");
    check(copied === recording.summary && downloaded === recording.id && panel?.textContent?.includes("Summary copied."), "Summary copy and audio download must target the selected recording");
    await click("Copy transcript");
    check(copied.includes("00:00 · Microphone") && copied.includes("00:03 · System audio"), "Copied transcript must keep both timestamps and sources");
  }
  const savedText = panel?.querySelector('[aria-label="Transcript segments"]')?.textContent;
  check(savedText?.includes(transcript.segments[0].text) && savedText.includes(transcript.segments[2].text), "Both sources must be present in the saved transcript");
  check(savedText.includes("00:00–00:02 · System audio"), "The saved transcript must show the exact muted source and interval");
  await click("Regenerate summary");
  check(panel?.textContent?.includes("Release-Termin und nächste Schritte"), "Regeneration must display the new meeting title");
  check(panel?.querySelector('[aria-label="Saved summary"]')?.textContent?.includes(regenerated), "Regeneration must display the new saved summary in the summary section");
  check(panel?.querySelector('[aria-label="Transcript segments"]')?.textContent === savedText, "Regeneration must not change the saved transcript");
  if (!focused) {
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
    check(button("Copy summary")?.disabled && !button("Download audio")?.disabled && button("Copy transcript") && button("Generate summary"), "Audio and transcript must remain available when summarization fails");
  }
  await hold();
  result.textContent = focused ? "PASS: Independent mute controls, confirmed states, source meters, and saved mute interval after summary regeneration" : "PASS: language selection, source mute controls, recording across task modal, saved transcript, regeneration, download and errors";
} catch (error) {
  result.textContent = `FAIL: ${error}`;
} finally {
  if (!evidence || result.textContent?.startsWith("FAIL")) await act(async () => root.unmount());
}
