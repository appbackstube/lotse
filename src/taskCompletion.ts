import { fileStore } from "./fileStore";

export const maxTaskContinuations = 3;
export const completionThresholdKey = "chaoticreview.jev-confidence-threshold";
export const defaultCompletionThreshold = 80;
export const completionCriteriaKey = "chaoticreview.jev-completion-criteria";
export const maxCompletionCriteriaLength = 1200;
const completionDefaultKey = "chaoticreview.jev-enabled-by-default";

export function loadCompletionDefault(): boolean {
  return fileStore.getItem(completionDefaultKey) === "true";
}

export function saveCompletionDefault(enabled: boolean): void {
  fileStore.setItem(completionDefaultKey, String(enabled));
}

const choiceLabels = {
  complete: "Complete",
  continue: "Work remains",
  blocked: "Blocked",
  uncertain: "Unclear",
};
export type CompletionDecision = { choice: keyof typeof choiceLabels; confidence: number | null };

export function parseCompletionThreshold(value: string | null) {
  if (!value?.trim()) return null;
  const threshold = Number(value);
  return Number.isInteger(threshold) && threshold >= 1 && threshold <= 100 ? threshold : null;
}

export function taskCompletionContext(
  objective: string,
  description: string,
  report: string,
  changedFiles: number,
  unfinishedSteps: number,
  criteria = "",
) {
  const excerpt = (text: string, size: number) =>
    text.length > size ? `${text.slice(0, size)}\n[truncated]` : text;
  return JSON.stringify({
    objective: excerpt(objective, 2400),
    taskDescription: excerpt(description, 1600),
    agentReport: excerpt(report, 3600),
    observed: { changedFiles, unfinishedSteps },
    ...(criteria.trim()
      ? { completionCriteria: criteria.trim().slice(0, maxCompletionCriteriaLength) }
      : {}),
  });
}

export function taskCompletionOutcome(
  decision: CompletionDecision | null,
  threshold: number,
  rounds: number,
  report: string,
  lastReport?: string,
) {
  const stopped = (reason: string) =>
    ({ kind: "failed", text: `Jev: Completion not verified. ${reason}` }) as const;
  if (!decision) return stopped("There is no agent report to check.");
  const { choice, confidence } = decision;
  const details = `Jev’s choice: ${choiceLabels[choice]}. Minimum: ${threshold}%.`;
  if (confidence === null) return stopped(`No confidence score was reported. ${details}`);
  const percent = `${Number((confidence * 100).toPrecision(12))}%`;
  const score = `Confidence: ${percent}. ${details}`;
  if (choice === "uncertain")
    return stopped(`Jev could not determine whether actionable work remains. ${score}`);
  if (confidence < threshold / 100) return stopped(`Confidence below the minimum. ${score}`);
  if (choice === "complete")
    return { kind: "completed", text: `Jev: Task completion confirmed. ${score}` } as const;
  if (choice === "blocked") return stopped(`Further work needs human input or access. ${score}`);
  if (report === lastReport)
    return stopped(`The agent repeated its previous report without showing progress. ${score}`);
  if (rounds >= maxTaskContinuations)
    return stopped(`The automatic continuation limit was reached. ${score}`);
  return {
    kind: "continue",
    text: `Jev: Work remains. The agent is continuing automatically. ${score}`,
  } as const;
}
