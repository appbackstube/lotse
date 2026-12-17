export const maxTaskContinuations = 3;

export type CompletionVerdict = "complete" | "continue" | "blocked" | "uncertain";

export function taskCompletionContext(objective: string, description: string, report: string, changedFiles: number, unfinishedSteps: number) {
  const excerpt = (text: string, size: number) => text.length > size ? `${text.slice(0, size)}\n[truncated]` : text;
  return JSON.stringify({
    objective: excerpt(objective, 2400),
    taskDescription: excerpt(description, 1600),
    agentReport: excerpt(report, 3600),
    observed: { changedFiles, unfinishedSteps },
  });
}

export function taskCompletionOutcome(verdict: CompletionVerdict, rounds: number, report: string, lastReport?: string) {
  if (verdict === "complete") return { kind: "completed", text: "Jev: Task completion confirmed." } as const;
  if (verdict === "blocked") return { kind: "failed", text: "Jev: Completion not verified. Further work needs human input or access." } as const;
  if (verdict !== "continue") return { kind: "failed", text: "Jev: Completion not verified. There is not enough evidence to continue automatically." } as const;
  if (report === lastReport) return { kind: "failed", text: "Jev: Completion not verified. The agent repeated its previous report without showing progress." } as const;
  if (rounds >= maxTaskContinuations) return { kind: "failed", text: "Jev: Completion not verified. The automatic continuation limit was reached." } as const;
  return { kind: "continue", text: "Jev: Work remains. The agent is continuing automatically." } as const;
}
