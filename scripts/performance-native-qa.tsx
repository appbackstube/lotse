import { createRoot } from "react-dom/client";
import { invoke } from "@tauri-apps/api/core";
import App from "../src/App";
import { initializeFileStore, fileStore } from "../src/fileStore";
import { normalizeTask, saveTasks, saveTaskView } from "../src/tasks";

const rootPath = import.meta.env.VITE_PERFORMANCE_QA_REPO;
const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
const report = (stage: string) => invoke("set_frontend_storage", { key: "chaoticreview.lotse-performance-qa", value: stage });
const visible = (el: HTMLElement) => el.getBoundingClientRect().width > 0 && el.getBoundingClientRect().height > 0;
const label = (text: string) => [...document.querySelectorAll<HTMLButtonElement>("button")].find(el => visible(el) && (el.getAttribute("aria-label") === text || el.textContent?.trim().replace(/\s*#\d+$/, "") === text));
async function waitFor<T>(read: () => T, hint: string, attempts = 160): Promise<NonNullable<T>> {
  for (let attempt = 0; attempt < attempts; attempt++) {
    const value = read();
    if (value) return value;
    await sleep(100);
  }
  throw new Error(hint);
}
const click = async (text: string) => { (await waitFor(() => label(text), text)).click(); await sleep(450); };

async function run() {
  await initializeFileStore();
  await report("initializing");
  await invoke("open_repository", { path: rootPath, initialize: false });
  saveTaskView(rootPath, "list");
  saveTasks(rootPath, ["Fixture task Alpha", "Fixture task Beta"].map((title, index) => normalizeTask({ id: crypto.randomUUID(), number: index + 1, title, chatModel: "gpt-5.4", chatEffort: "low", location: "workspace" })!));
  await fileStore.flush();
  createRoot(document.getElementById("root")!).render(<App />);
  await click("Tasks");
  await click("Fixture task Alpha");
  await click("Fixture task Beta");
  const field = await waitFor(() => [...document.querySelectorAll<HTMLTextAreaElement>('textarea[aria-label="Review Agent message"]')].find(visible), "agent composer");
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(field, "QA prompt marker: reply with Fixture answer.");
  field.dispatchEvent(new Event("input", { bubbles: true }));
  await sleep(150);
  await click("Send Review Agent message");
  await report("sent");
  await waitFor(() => document.querySelector(".chat-markdown") && [...document.querySelectorAll(".chat-markdown")].some(el => el.textContent?.includes("Fixture answer from local model.")), "reply missing");
  await report("answered");
  await sleep(5500);
  await click("Settings");
  await click("Diagnostics");
  const save = await waitFor(() => label("Save performance report"), "report button missing");
  await report("saving");
  save.click();
  await waitFor(() => document.body.textContent?.includes("Performance report saved."), "save acknowledgement missing", 3100);
  await report("done");
}

void run().catch(error => report(`error: ${String(error)} / ${document.body.innerText.slice(-1300)}`));
