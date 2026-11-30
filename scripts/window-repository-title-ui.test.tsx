import { act } from "react";
import { createRoot } from "react-dom/client";
import { emit } from "@tauri-apps/api/event";
import { mockWindows } from "@tauri-apps/api/mocks";
import { mockIPC } from "./mockTauri";
import { initializeFileStore } from "../src/fileStore";
import type { RepositoryInfo } from "../src/types";
import App from "../src/App";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
const firstFolder = "/synthetic/first";
const secondFolder = "/synthetic/second";
let selectedFolder = firstFolder;
let repository: RepositoryInfo | null = null;
const oid = "a".repeat(40);
const comparison = { mode: "workingCopy", baseRef: null, compareRef: null, baseOid: oid, baseCommitOid: oid, compareCommitOid: oid, snapshotId: "snapshot", files: [] };
function check(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

mockWindows("main");
mockIPC((command, args) => {
  if (command === "plugin:dialog|open") return selectedFolder;
  if (command === "open_repository") {
    check(args?.path === selectedFolder, "Open repository must use the selected folder");
    repository = { rootPath: selectedFolder, name: selectedFolder.split("/").at(-1)!, currentBranch: "main", hasOrigin: false };
    return { status: "opened", repository, focusedExisting: false };
  }
  if (command === "current_repository" || command === "refresh_repository") return repository;
  if (command === "load_frontend_storage") return { "chaoticreview.auth-onboarding-v1": "complete" };
  if (command === "list_branch_refs") return { refs: ["main"], remoteRefs: [], defaultBase: "main" };
  if (command === "compare_working_copy") return comparison;
  if (command === "load_ai_settings") return { activeProvider: "synthetic", providers: [{ id: "synthetic", name: "Synthetic", baseUrl: "http://127.0.0.1:1", envKey: "SYNTHETIC_KEY" }], repositoryProviders: {}, ripgrepAvailable: true, mcpUrl: "" };
  if (["agent_models", "list_memory", "scheduler_list"].includes(command)) return [];
  if (["load_review", "github_connection"].includes(command)) return null;
  if (["task_browser_supported", "task_sandbox_supported"].includes(command) || command.startsWith("plugin:notification|")) return false;
  if (["set_frontend_storage", "set_mcp_context", "save_review"].includes(command) || command.startsWith("plugin:window|")) return;
  throw new Error(`Unexpected IPC command: ${command}`);
}, { shouldMockEvents: true });

const visible = (element: Element) => element.getClientRects().length > 0;
const visibleTitle = (name: string, path: string, header: string) => {
  const titles = [...document.querySelectorAll(".window-repository-title")].filter(visible);
  check(titles.length === 1, "Exactly one repository title must be visible");
  check(titles[0].textContent === name && titles[0].getAttribute("title") === path, `Expected title for ${path}`);
  check(titles[0].closest(header), `Expected the title in ${header}`);
};
const click = async (label: string) => {
  const button = [...document.querySelectorAll("button")].find((item) => visible(item) && (item.getAttribute("aria-label") ?? item.textContent?.trim()) === label);
  check(button, `Missing button: ${label}`);
  check(!button.closest("[inert]"), `Button is not interactive: ${label}`);
  await act(async () => button.click());
};

const result = document.getElementById("result")!;
const root = createRoot(document.getElementById("root")!);
const evidence = new URLSearchParams(location.search).has("evidence");
const holdFrame = async () => {
  if (evidence) await new Promise((resolve) => setTimeout(resolve, 1800));
};
try {
  await initializeFileStore();
  await act(async () => root.render(<App />));
  visibleTitle("Open repository", "No repository open", ".ios-navigation-bar");
  await holdFrame();
  await click("Open repository");
  visibleTitle("first", firstFolder, ".ios-navigation-bar");
  await holdFrame();
  await click("Enter Zen Mode");
  visibleTitle("first", firstFolder, ".ios-chat-header");
  check(![...document.querySelectorAll(".ios-navigation-bar")].some(visible), "Zen Mode must not reserve space for the main header");
  await holdFrame();
  selectedFolder = secondFolder;
  await act(async () => emit("open-repository-requested"));
  visibleTitle("second", secondFolder, ".ios-chat-header");
  await holdFrame();
  await click("Exit Zen Mode");
  visibleTitle("second", secondFolder, ".ios-navigation-bar");
  result.textContent = "PASS: window title follows repository opens and switches; Zen Mode uses the existing chat header.";
} catch (error) {
  result.textContent = `FAIL: ${error instanceof Error ? error.stack : error}`;
} finally {
  if (!evidence) await act(async () => root.unmount());
}
