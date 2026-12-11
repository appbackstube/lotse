import { useState } from "react";
import { invoke } from "@tauri-apps/api/core";

export function PerformanceDiagnostics() {
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState("");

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
        <div><h3 className="font-semibold text-[#E8FFF0]">Agent diagnostics</h3><p className="mt-1 text-sm text-[#7C9B88]">View troubleshooting information for the bundled Codex agent.</p></div>
        <button type="button" onClick={() => void invoke("agent_open_diagnostics")} className="secondary-button mt-4 sm:mt-0">Open diagnostics</button>
      </div>
      <div className="mt-3 overflow-hidden rounded-xl border border-[#294536] bg-[#111A15] px-5 py-5">
        <div className="sm:flex sm:items-center sm:justify-between sm:gap-5">
          <div>
            <h3 className="font-semibold text-[#E8FFF0]">Performance report</h3>
            <p className="mt-1 text-sm text-[#7C9B88]">Save up to 10 minutes of timings and process stats before restarting Lotse. No chat content is recorded and nothing is uploaded.</p>
          </div>
          <button type="button" className="secondary-button mt-4 shrink-0 sm:mt-0" onClick={() => void saveReport()} disabled={saving}>{saving ? "Saving…" : "Save performance report"}</button>
        </div>
        {status && <p role="status" className="mt-3 text-sm text-[#E8FFF0]">{status}</p>}
      </div>
    </section>
  );
}
