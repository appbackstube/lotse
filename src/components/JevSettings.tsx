import { useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { fileStore } from "../fileStore";
import {
  completionCriteriaKey,
  completionThresholdKey,
  defaultCompletionThreshold,
  loadCompletionDefault,
  maxCompletionCriteriaLength,
  parseCompletionThreshold,
  saveCompletionDefault,
  taskCompletionContext,
  taskCompletionOutcome,
  type CompletionDecision,
} from "../taskCompletion";
import { Input } from "./ui/input";
import { Switch } from "./ui/switch";
import { Textarea } from "./ui/textarea";

const exampleObjective = "Fix keyboard navigation in the task list and verify the relevant tests.";
const exampleReport =
  "I fixed keyboard navigation and updated the regression test. I have not run the tests yet.";
const cardClass = "space-y-4 rounded-xl border border-[#294536] bg-[#111A15] p-5";
const previewAction = {
  completed: "Confirm completion",
  continue: "Continue the task",
  failed: "Stop without confirming completion",
};

export function JevSettings({ onOpenCredentials }: { onOpenCredentials: () => void }) {
  const [enabled, setEnabled] = useState(loadCompletionDefault);
  const [threshold, setThreshold] = useState(() =>
    String(
      parseCompletionThreshold(fileStore.getItem(completionThresholdKey)) ??
        defaultCompletionThreshold,
    ),
  );
  const [criteria, setCriteria] = useState(() => fileStore.getItem(completionCriteriaKey) ?? "");
  const [busy, setBusy] = useState<"default" | "save" | "preview" | null>(null);
  const [status, setStatus] = useState<{ text: string; error?: boolean } | null>(null);
  const [preview, setPreview] = useState<ReturnType<typeof taskCompletionOutcome> | null>(null);
  const parsedThreshold = parseCompletionThreshold(threshold);

  const run = async (action: NonNullable<typeof busy>, work: () => Promise<void>) => {
    setBusy(action);
    setStatus(null);
    try {
      await work();
    } catch (reason) {
      setStatus({ text: String(reason), error: true });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-[#7C9B88]">
        When Work until complete is on, Jev checks the agent’s result before stopping or continuing.
        It cannot approve tools or expand the task. Checks share request and result excerpts and any
        saved criteria with OpenRouter and Jev.
      </p>
      <div className={cardClass}>
        <label className="flex items-center justify-between gap-5">
          <span>
            <span className="block font-semibold">Enable Jev by default</span>
            <span id="jev-default-help" className="mt-1 block text-sm text-[#7C9B88]">
              For new tasks and Workspace chats without their own setting.
            </span>
          </span>
          <Switch
            aria-label="Enable Jev by default"
            aria-describedby="jev-default-help"
            checked={enabled}
            disabled={busy !== null}
            onCheckedChange={(next) =>
              void run("default", async () => {
                saveCompletionDefault(next);
                await fileStore.flush();
                setEnabled(next);
              })
            }
          />
        </label>
      </div>
      <form
        className={cardClass}
        onSubmit={(event) => {
          event.preventDefault();
          if (parsedThreshold === null || busy) return;
          void run("save", async () => {
            fileStore.setItem(completionThresholdKey, String(parsedThreshold));
            fileStore.setItem(completionCriteriaKey, criteria.trim());
            await fileStore.flush();
            setStatus({ text: "Jev settings saved." });
          });
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <label className="font-semibold" htmlFor="jev-confidence-threshold">
              Jev confidence threshold
            </label>
            <p id="jev-threshold-help" className="mt-1 text-sm text-[#7C9B88]">
              Below this minimum, Jev stops without confirming completion. Default: 80%.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Input
              id="jev-confidence-threshold"
              type="number"
              min={1}
              max={100}
              step={1}
              required
              aria-describedby="jev-threshold-help"
              className="w-24"
              value={threshold}
              disabled={busy !== null}
              onChange={(event) => {
                setThreshold(event.currentTarget.value);
                setPreview(null);
                setStatus(null);
              }}
            />
            <span aria-hidden="true">%</span>
          </div>
        </div>
        <div className="space-y-2">
          <label className="font-semibold" htmlFor="jev-criteria">
            What counts as done?
          </label>
          <p id="jev-criteria-help" className="text-sm text-[#7C9B88]">
            Optional. Describe the evidence you expect. These criteria apply only when relevant to
            the original request.
          </p>
          <Textarea
            id="jev-criteria"
            aria-describedby="jev-criteria-help"
            rows={4}
            maxLength={maxCompletionCriteriaLength}
            placeholder="For code changes, report which relevant tests actually ran and what passed."
            value={criteria}
            disabled={busy !== null}
            onChange={(event) => {
              setCriteria(event.currentTarget.value);
              setPreview(null);
              setStatus(null);
            }}
          />
        </div>
        <button
          type="submit"
          className="accent-button"
          disabled={busy !== null || parsedThreshold === null}
        >
          {busy === "save" ? "Saving…" : "Save Jev settings"}
        </button>
      </form>
      <section className={cardClass} aria-labelledby="jev-preview-title">
        <h3 id="jev-preview-title" className="font-semibold">
          Preview a decision
        </h3>
        <p className="text-sm text-[#7C9B88]">
          Uses your current, even unsaved, settings. Sends this example and your criteria to
          OpenRouter with your shared key, which may use credits. No agent runs and no settings are
          saved.
        </p>
        <div className="space-y-2 text-sm">
          <p>
            <strong>Task:</strong> {exampleObjective}
          </p>
          <p>
            <strong>Agent report:</strong> {exampleReport}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            className="quiet-button"
            disabled={busy !== null || parsedThreshold === null}
            onClick={() => {
              if (parsedThreshold === null || busy) return;
              setPreview(null);
              void run("preview", async () => {
                const state = taskCompletionContext(
                  exampleObjective,
                  "",
                  exampleReport,
                  2,
                  1,
                  criteria,
                );
                const decision = await invoke<CompletionDecision>("check_task_completion", {
                  state,
                  context: { source: "preview", threshold: parsedThreshold, round: 0 },
                });
                setPreview(taskCompletionOutcome(decision, parsedThreshold, 0, exampleReport));
              });
            }}
          >
            {busy === "preview" ? "Checking…" : "Run preview"}
          </button>
          <button type="button" className="quiet-button" onClick={onOpenCredentials}>
            OpenRouter credentials
          </button>
        </div>
        {preview && (
          <div role="status" className="space-y-1 text-sm">
            <p className="font-semibold">Would: {previewAction[preview.kind]}</p>
            <p className="text-[#7C9B88]">{preview.text}</p>
          </div>
        )}
      </section>
      {status && (
        <p
          role={status.error ? "alert" : "status"}
          className={status.error ? "text-sm text-[#FB7185]" : "text-sm"}
        >
          {status.text}
        </p>
      )}
    </div>
  );
}
