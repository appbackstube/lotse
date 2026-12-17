import { invoke } from "@tauri-apps/api/core";

let presentationRevision = Date.now() * 1000;
export const nextPresentationRevision = () => ++presentationRevision;

export function hideTaskBrowsers() {
  return invoke<void>("task_browser_hide", { revision: nextPresentationRevision() });
}
