import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import type { ChatModel } from "../chatDefaults";
import { fileStore } from "../fileStore";
import {
  meetingLanguage,
  meetingLanguageName,
  meetingLanguagePreference as languageKey,
} from "../meetingLanguage";
import { ModelPicker } from "./ModelPicker";

export function MeetingNotesSettings({
  provider,
  providerName,
  models,
}: {
  provider: string;
  providerName?: string;
  models: ChatModel[];
}) {
  const modelKey = `chaoticreview.recording-summary-model.${provider}`;
  const [languages, setLanguages] = useState<string[]>();
  const [languageError, setLanguageError] = useState("");
  const [model, setModel] = useState(() => fileStore.getItem(modelKey) ?? "");
  const [language, setLanguage] = useState(() => fileStore.getItem(languageKey) ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    void invoke<string[]>("audio_recording_languages")
      .then((locales) => {
        if (active) {
          setLanguages(locales);
          if (!locales.length) setLanguageError("No Apple Speech languages are available.");
        }
      })
      .catch((reason) => {
        if (active) setLanguageError(String(reason));
      });
    const sync = (event: StorageEvent) => {
      if (event.key === languageKey) setLanguage(event.newValue ?? "");
      if (event.key === modelKey) setModel(event.newValue ?? "");
    };
    window.addEventListener("storage", sync);
    return () => {
      active = false;
      window.removeEventListener("storage", sync);
    };
  }, [modelKey]);

  const save = async (key: string, value: string, update: (value: string) => void) => {
    const previous = fileStore.getItem(key) ?? "";
    update(value);
    setSaving(true);
    setError("");
    fileStore.setItem(key, value);
    try {
      await fileStore.flush();
    } catch (reason) {
      fileStore.setItem(key, previous);
      update(previous);
      setError(`Could not save Meeting Notes settings: ${String(reason)}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="mt-10">
      <h2 className="mb-4 text-[17px] font-semibold">Meeting Notes</h2>
      <div className="divide-y divide-[var(--ios-separator)] rounded-xl border border-[#294536] bg-[#111A15] px-5">
        <div className="flex flex-wrap items-center justify-between gap-5 py-5">
          <div>
            <label htmlFor="meeting-language" className="font-semibold">
              Transcription language
            </label>
            <p className="mt-1 text-sm text-[#7C9B88]">
              Apple Speech transcribes meetings on this Mac.
            </p>
          </div>
          <select
            id="meeting-language"
            className="h-9 w-56 rounded-lg border border-[#294536] bg-[#050807] px-3"
            value={languages?.includes(language) ? language : meetingLanguage(languages ?? [])}
            disabled={saving || !languages?.length}
            onChange={(event) => void save(languageKey, event.currentTarget.value, setLanguage)}
          >
            {!languages?.length && (
              <option value="">{languageError ? "Unavailable" : "Loading languages…"}</option>
            )}
            {languages?.map((locale) => (
              <option key={locale} value={locale}>
                {meetingLanguageName(locale)}
              </option>
            ))}
          </select>
          {languageError && (
            <p role="alert" className="w-full text-xs text-[#FB7185]">
              {languageError}
            </p>
          )}
        </div>
        <div className="py-5">
          <h3 className="font-semibold">Summary model</h3>
          <p className="mt-1 text-sm text-[#7C9B88]">
            {providerName
              ? `Choosing a model sends the transcript to ${providerName} for titles and summaries. Audio stays on this Mac. Charges may apply.`
              : "Configure a model provider to generate meeting titles and summaries."}
          </p>
          {providerName && (
            <div className="mt-3 flex max-w-sm items-center gap-2">
              <ModelPicker
                value={model}
                models={models}
                onChange={(value) => void save(modelKey, value, setModel)}
                disabled={saving || !models.length}
                className="h-9 min-w-0 flex-1 truncate rounded-md border border-[#294536] bg-[#050807] px-3"
                ariaLabel="Meeting summary model"
              />
              {model && (
                <button
                  type="button"
                  className="quiet-button"
                  disabled={saving}
                  onClick={() => void save(modelKey, "", setModel)}
                >
                  Turn off
                </button>
              )}
            </div>
          )}
        </div>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-xs text-[#FB7185]">
          {error}
        </p>
      )}
    </section>
  );
}
