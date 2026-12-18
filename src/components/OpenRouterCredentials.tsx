import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Input } from "./ui/input";

export function OpenRouterCredentials() {
  const [key, setKey] = useState("");
  const [configured, setConfigured] = useState(false);
  const [busy, setBusy] = useState(true);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    void invoke<boolean>("voice_key_configured")
      .then((result) => {
        if (active) setConfigured(result);
      })
      .catch((reason) => {
        if (active) setError(String(reason));
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const save = async () => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await invoke("save_voice_key", { key });
      setKey("");
      setConfigured(true);
      setNotice("Shared OpenRouter key saved.");
    } catch (reason) {
      setError(String(reason));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="mt-10">
      <h2 className="mb-4 text-[17px] font-semibold">OpenRouter for app features</h2>
      <div className="flex flex-wrap items-center justify-between gap-5 rounded-xl border border-[#294536] bg-[#111A15] px-5 py-5">
        <div>
          <label className="font-semibold" htmlFor="voice-key">
            Shared OpenRouter API key
          </label>
          <p className="mt-1 text-sm text-[#7C9B88]">
            Used by Voice and Jev completion checks. Stored in ~/.lotse/credentials.json. Does not
            change your agent provider.
          </p>
        </div>
        <div className="flex gap-2">
          <Input
            id="voice-key"
            type="password"
            autoComplete="off"
            value={key}
            placeholder={configured ? "Key configured" : "Enter API key"}
            onChange={(event) => setKey(event.currentTarget.value)}
          />
          <button
            type="button"
            className="quiet-button"
            disabled={busy || !key.trim()}
            onClick={() => void save()}
          >
            Save
          </button>
        </div>
      </div>
      {notice && (
        <p role="status" className="mt-2 text-xs">
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-2 text-xs text-[#FB7185]">
          {error}
        </p>
      )}
    </section>
  );
}
