import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { fileStore } from "../fileStore";
import { completionThresholdKey, defaultCompletionThreshold, loadCompletionDefault, parseCompletionThreshold, saveCompletionDefault } from "../taskCompletion";
import { Input } from "./ui/input";
import { Switch } from "./ui/switch";

export function OpenRouterCredentials() {
  const [key, setKey] = useState("");
  const [configured, setConfigured] = useState(false);
  const [busy, setBusy] = useState(true);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [completionDefault, setCompletionDefault] = useState(loadCompletionDefault);
  const [completionDefaultError, setCompletionDefaultError] = useState("");
  const [savingCompletionDefault, setSavingCompletionDefault] = useState(false);
  const [threshold, setThreshold] = useState(() => String(parseCompletionThreshold(fileStore.getItem(completionThresholdKey)) ?? defaultCompletionThreshold));
  const [thresholdStatus, setThresholdStatus] = useState<{ text: string; error: boolean } | null>(null);
  const [savingThreshold, setSavingThreshold] = useState(false);
  const parsedThreshold = parseCompletionThreshold(threshold);

  useEffect(() => {
    let active = true;
    void invoke<boolean>("voice_key_configured").then((result) => { if (active) setConfigured(result); })
      .catch((reason) => { if (active) setError(String(reason)); })
      .finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, []);

  const save = async () => {
    setBusy(true); setError(""); setNotice("");
    try {
      await invoke("save_voice_key", { key });
      setKey(""); setConfigured(true); setNotice("Shared OpenRouter key saved.");
    } catch (reason) { setError(String(reason)); }
    finally { setBusy(false); }
  };

  return <section className="mt-10">
    <h2 className="mb-4 text-[17px] font-semibold">OpenRouter for app features</h2>
    <div className="flex flex-wrap items-center justify-between gap-5 rounded-xl border border-[#294536] bg-[#111A15] px-5 py-5">
      <div><label className="font-semibold" htmlFor="voice-key">Shared OpenRouter API key</label><p className="mt-1 text-sm text-[#7C9B88]">Used by Voice and Jev completion checks. Stored in ~/.lotse/credentials.json. Does not change your agent provider.</p></div>
      <div className="flex gap-2"><Input id="voice-key" type="password" autoComplete="off" value={key} placeholder={configured ? "Key configured" : "Enter API key"} onChange={(event) => setKey(event.currentTarget.value)} /><button type="button" className="quiet-button" disabled={busy || !key.trim()} onClick={() => void save()}>Save</button></div>
    </div>
    {notice && <p role="status" className="mt-2 text-xs">{notice}</p>}
    {error && <p role="alert" className="mt-2 text-xs text-[#FB7185]">{error}</p>}
    <div className="mt-4 rounded-xl border border-[#294536] bg-[#111A15] px-5 py-5">
      <label className="flex cursor-pointer items-center justify-between gap-5">
        <span><span className="block font-semibold">Enable Jev by default</span><span id="jev-default-help" className="mt-1 block text-sm text-[#7C9B88]">Turns on Work until complete for new tasks and Workspace chats without their own setting. Shares request and result excerpts with OpenRouter and Jev.</span></span>
        <Switch aria-label="Enable Jev by default" aria-describedby="jev-default-help" checked={completionDefault} disabled={savingCompletionDefault} onCheckedChange={async (enabled) => {
          setCompletionDefault(enabled);
          setCompletionDefaultError("");
          setSavingCompletionDefault(true);
          try {
            saveCompletionDefault(enabled);
            await fileStore.flush();
          } catch (reason) { setCompletionDefaultError(`Could not save the Jev default: ${String(reason)}`); }
          finally { setSavingCompletionDefault(false); }
        }} />
      </label>
      {completionDefaultError && <p role="alert" className="mt-2 text-xs text-[#FB7185]">{completionDefaultError}</p>}
    </div>
    <form className="mt-4 rounded-xl border border-[#294536] bg-[#111A15] px-5 py-5" onSubmit={async (event) => {
      event.preventDefault();
      if (parsedThreshold === null || savingThreshold) return;
      setSavingThreshold(true);
      setThresholdStatus(null);
      try {
        fileStore.setItem(completionThresholdKey, String(parsedThreshold));
        await fileStore.flush();
        setThresholdStatus({ text: `Jev confidence threshold saved: ${parsedThreshold}%.`, error: false });
      } catch (reason) { setThresholdStatus({ text: `Could not save the Jev threshold: ${String(reason)}`, error: true }); }
      finally { setSavingThreshold(false); }
    }}>
      <div className="flex flex-wrap items-center justify-between gap-5">
        <div><label className="font-semibold" htmlFor="jev-confidence-threshold">Jev confidence threshold</label><p id="jev-threshold-help" className="mt-1 text-sm text-[#7C9B88]">Minimum confidence to accept a Jev result. Enter 1–100%. Default: 80%.</p></div>
        <div className="flex items-center gap-2"><Input id="jev-confidence-threshold" type="number" min={1} max={100} step={1} required aria-describedby="jev-threshold-help" className="w-24" value={threshold} disabled={savingThreshold} onChange={(event) => { setThreshold(event.currentTarget.value); setThresholdStatus(null); }} /><span aria-hidden="true">%</span><button type="submit" className="quiet-button" disabled={savingThreshold || parsedThreshold === null}>Save threshold</button></div>
      </div>
      {thresholdStatus && <p role={thresholdStatus.error ? "alert" : "status"} className={thresholdStatus.error ? "mt-2 text-xs text-[#FB7185]" : "mt-2 text-xs"}>{thresholdStatus.text}</p>}
    </form>
  </section>;
}
