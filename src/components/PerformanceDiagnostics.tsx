import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { fileStore } from "../fileStore";
import { Switch } from "./ui/switch";

const debugEventsKey = "chaoticreview.debug-events";

export function PerformanceDiagnostics() {
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState("");
  const [debugEnabled, setDebugEnabled] = useState(
    () => fileStore.getItem(debugEventsKey) === "true",
  );
  const [savingDebug, setSavingDebug] = useState(false);
  const [debugError, setDebugError] = useState("");

  useEffect(() => {
    function sync(event: StorageEvent) {
      if (event.key === debugEventsKey) setDebugEnabled(event.newValue === "true");
    }
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);

  async function saveDebugEvents(enabled: boolean) {
    setSavingDebug(true);
    setDebugError("");
    const previous = fileStore.getItem(debugEventsKey);
    fileStore.setItem(debugEventsKey, String(enabled));
    try {
      await fileStore.flush();
      setDebugEnabled(fileStore.getItem(debugEventsKey) === "true");
    } catch (reason) {
      if (previous === null) fileStore.removeItem(debugEventsKey);
      else fileStore.setItem(debugEventsKey, previous);
      setDebugError(`Could not save debug events setting: ${String(reason)}`);
    } finally {
      setSavingDebug(false);
    }
  }

  async function saveReport() {
    setSaving(true);
    setStatus("");
    try {
      if (await invoke<boolean>("save_performance_report")) setStatus("Performance report saved.");
    } catch (reason) {
      setStatus(`Could not save the performance report: ${String(reason)}`);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="mt-10 pb-8">
      <h2 className="mb-4 text-[17px] font-semibold text-[#E8FFF0]">Troubleshooting</h2>
      <div className="overflow-hidden rounded-xl border border-[#294536] bg-[#111A15] px-5 py-5 sm:flex sm:items-center sm:justify-between sm:gap-5">
        <div>
          <h3 className="font-semibold text-[#E8FFF0]">Agent diagnostics</h3>
          <p className="mt-1 text-sm text-[#7C9B88]">
            View troubleshooting information for the bundled Codex agent.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void invoke("agent_open_diagnostics")}
          className="secondary-button mt-4 sm:mt-0"
        >
          Open diagnostics
        </button>
      </div>
      <div className="mt-3 overflow-hidden rounded-xl border border-[#294536] bg-[#111A15] px-5 py-5">
        <div className="sm:flex sm:items-center sm:justify-between sm:gap-5">
          <div>
            <h3 className="font-semibold text-[#E8FFF0]">Performance report</h3>
            <p className="mt-1 text-sm text-[#7C9B88]">
              Save up to 10 minutes of timings and process stats before restarting Lotse. No chat
              content is recorded and nothing is uploaded.
            </p>
          </div>
          <button
            type="button"
            className="secondary-button mt-4 shrink-0 sm:mt-0"
            onClick={() => void saveReport()}
            disabled={saving}
          >
            {saving ? "Saving…" : "Save performance report"}
          </button>
        </div>
        {status && (
          <p role="status" className="mt-3 text-sm text-[#E8FFF0]">
            {status}
          </p>
        )}
      </div>
      <div className="mt-3 overflow-hidden rounded-xl border border-[#294536] bg-[#111A15] px-5 py-5">
        <div className="flex items-center justify-between gap-5">
          <div>
            <h3 id="debug-events-label" className="font-semibold text-[#E8FFF0]">
              Activate Debug Events
            </h3>
            <p id="debug-events-description" className="mt-1 text-sm text-[#7C9B88]">
              Send chat messages and Jev request metadata to the local collector at localhost:3001.
              Jev events exclude prompts and raw responses. Use only with non-sensitive chats.
            </p>
          </div>
          <Switch
            aria-labelledby="debug-events-label"
            aria-describedby="debug-events-description"
            checked={debugEnabled}
            disabled={savingDebug}
            onCheckedChange={(enabled) => void saveDebugEvents(enabled)}
          />
        </div>
        {debugError && (
          <p role="alert" className="mt-3 text-sm text-[#FB7185]">
            {debugError}
          </p>
        )}
      </div>
    </section>
  );
}
