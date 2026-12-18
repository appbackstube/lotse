import type { AiChatEvent, AiChatMode, ChatMessage, ChatTool, ReviewSession } from "./types";

export function carryReviewChat(
  previous: ReviewSession | null,
  next: ReviewSession,
): ReviewSession {
  if (
    !previous ||
    previous.repoPath !== next.repoPath ||
    previous.mode !== "workingCopy" ||
    next.mode !== "workingCopy" ||
    previous.baseOid === next.baseOid
  )
    return next;
  return {
    ...next,
    chatMessages: previous.chatMessages,
    agentThreadId: previous.agentThreadId,
    chatAgent: previous.chatAgent,
    chatConfig: previous.chatConfig,
    chatGoal: previous.chatGoal,
    verifyCompletion: previous.verifyCompletion,
  };
}

const assistantEntry = (body = ""): ChatMessage => ({
  id: crypto.randomUUID(),
  role: "assistant",
  body,
  createdAt: new Date().toISOString(),
  selection: null,
  snapshotId: null,
  suggestions: [],
  contexts: [],
});

export type ChatTimelineEvent = AiChatEvent & { discardAssistantDraft?: true };

export function applyChatEvent(timeline: ChatMessage[], event: ChatTimelineEvent): ChatMessage[] {
  if (event.kind === "assistantMessageCompleted" && event.discardAssistantDraft) {
    return timeline.filter(
      (entry) => entry.role !== "assistant" || entry.appliedDiffs?.length || entry.tool,
    );
  }
  const next = [...timeline];
  if (event.kind === "toolStarted" || event.kind === "toolFinished") {
    let tool: Pick<ChatTool, "id" | "name" | "status" | "exitCode">;
    try {
      tool = JSON.parse(event.message ?? "null");
    } catch {
      return next;
    }
    if (
      !tool ||
      typeof tool.id !== "string" ||
      typeof tool.name !== "string" ||
      !["running", "completed", "failed", "finished"].includes(tool.status)
    )
      return next;
    const safeTool: ChatTool = {
      id: tool.id,
      name: tool.name,
      status: tool.status,
      ...(tool.status === "failed" && Number.isSafeInteger(tool.exitCode)
        ? { exitCode: tool.exitCode }
        : {}),
    };
    if (event.kind === "toolStarted") {
      if (!next.some((entry) => entry.tool?.id === tool.id))
        next.push({ ...assistantEntry(), tool: safeTool });
    } else {
      const index = next.findIndex((entry) => entry.tool?.id === tool.id);
      if (index >= 0) {
        const previous = next[index];
        const elapsed = Date.now() - Date.parse(previous.createdAt);
        next[index] = {
          ...previous,
          tool: {
            ...previous.tool!,
            status: tool.status,
            name:
              ["Shell command", "Edit files", "Read files", "wait_task_runs", "Tool"].includes(
                previous.tool!.name,
              ) &&
              !["Shell command", "Edit files", "Read files", "wait_task_runs", "Tool"].includes(
                tool.name,
              )
                ? tool.name
                : previous.tool!.name,
            ...(safeTool.exitCode !== undefined ? { exitCode: safeTool.exitCode } : {}),
            ...(Number.isFinite(elapsed) && elapsed >= 0 ? { durationMs: elapsed } : {}),
          },
        };
      } else next.push({ ...assistantEntry(), tool: safeTool });
    }
    return next;
  }
  if (event.kind === "completed" || event.kind === "cancelled" || event.kind === "failed") {
    return next.map((entry) =>
      entry.tool?.status === "running"
        ? { ...entry, tool: { ...entry.tool, status: "interrupted" } }
        : entry,
    );
  }
  if (event.kind === "assistantMessageStarted") return [...next, assistantEntry()];
  if (event.kind === "assistantDelta") {
    const last = next[next.length - 1];
    if (last?.role === "assistant" && !last.appliedDiffs?.length && !last.tool)
      next[next.length - 1] = { ...last, body: `${last.body}${event.delta ?? ""}` };
    else next.push(assistantEntry(event.delta ?? ""));
  }
  if (event.kind === "assistantMessageCompleted") {
    const body = event.finalText?.trim();
    if (!body) return next;
    const last = next[next.length - 1];
    if (last?.role === "assistant" && !last.appliedDiffs?.length && !last.tool)
      next[next.length - 1] = { ...last, body };
    else next.push(assistantEntry(body));
  }
  if (event.kind === "fileChanged") {
    const changes = (event.changes ?? []).filter(
      (change) =>
        !next.some((entry) =>
          entry.appliedDiffs?.some(
            (known) =>
              known.path === change.path &&
              known.kind === change.kind &&
              known.patch === change.patch,
          ),
        ),
    );
    if (changes.length) next.push({ ...assistantEntry(), appliedDiffs: changes });
  }
  return next;
}

export function persistedChatEntries(timeline: ChatMessage[]): ChatMessage[] {
  return timeline.filter(
    (entry) =>
      entry.body.trim() || entry.appliedDiffs?.length || entry.attachments?.length || entry.tool,
  );
}

export function mergeChatEntries(history: ChatMessage[], entries: ChatMessage[]): ChatMessage[] {
  const updates = new Map(entries.map((entry) => [entry.id, entry]));
  const existing = new Set(history.map((entry) => entry.id));
  return [
    ...history.map((entry) => updates.get(entry.id) ?? entry),
    ...entries.filter((entry) => !existing.has(entry.id)),
  ];
}

const proposedPlanPattern = /^<proposed_plan>\s*([\s\S]+?)\s*<\/proposed_plan>$/;

type SteeredPlan = { body: string; hasLiveText: boolean; savedEntry?: ChatMessage };

function lastAssistantTextIndex(timeline: ChatMessage[]): number {
  for (let index = timeline.length - 1; index >= 0; index--) {
    if (timeline[index].role === "assistant" && timeline[index].body.trim()) return index;
  }
  return -1;
}

export class AssistantSteerBoundary {
  private streamedText = "";
  private completedText = "";
  private savedPrefix = "";
  private hasSteered = false;
  steeredPlan: SteeredPlan | undefined;

  getSteeredResponse(mode: AiChatMode): string | undefined {
    if (!this.hasSteered) return undefined;
    const text = this.streamedText.trim() || this.completedText;
    return mode === "plan" ? (text.match(proposedPlanPattern)?.[1].trim() ?? text) : text;
  }

  markSteered(timeline: ChatMessage[]) {
    this.hasSteered = true;
    this.savedPrefix = this.streamedText;
    const entry = timeline[lastAssistantTextIndex(timeline)];
    if (!entry) return;
    const body = this.steeredPlan?.hasLiveText
      ? this.steeredPlan.body
      : entry.body.trim().match(proposedPlanPattern)?.[1].trim();
    if (body !== undefined) this.steeredPlan = { body, hasLiveText: false, savedEntry: entry };
  }

  update(event: AiChatEvent): ChatTimelineEvent {
    if (event.kind === "assistantDelta" && event.delta) {
      this.streamedText += event.delta;
      if (event.delta.trim()) this.steeredPlan = undefined;
    }
    if (event.kind === "assistantMessageStarted" || event.kind === "assistantMessageCompleted") {
      const prefix = this.savedPrefix;
      if (event.kind === "assistantMessageCompleted") {
        this.completedText =
          event.finalText?.trim() || this.streamedText.trim() || this.completedText;
      }
      this.streamedText = "";
      this.savedPrefix = "";
      if (event.kind === "assistantMessageCompleted" && event.finalText?.trim()) {
        this.steeredPlan = undefined;
        if (prefix) {
          const fullText = event.finalText;
          const matchesPrefix = fullText.startsWith(prefix);
          const finalText = matchesPrefix ? fullText.slice(prefix.length) : fullText;
          const hasLiveText = !!finalText.trim();
          const planBody = fullText.trim().match(proposedPlanPattern)?.[1];
          if (planBody !== undefined) {
            const body = matchesPrefix
              ? fullText.slice(
                  Math.max(prefix.length, fullText.indexOf(">") + 1),
                  fullText.lastIndexOf("</proposed_plan>"),
                )
              : planBody;
            this.steeredPlan = { body: body.trim(), hasLiveText };
          }
          return hasLiveText
            ? { ...event, finalText }
            : { ...event, finalText, discardAssistantDraft: true };
        }
      }
    }
    return event;
  }
}

export function finalizePlanOutput(
  timeline: ChatMessage[],
  steeredPlan?: SteeredPlan,
): { timeline: ChatMessage[]; isPlan: boolean; savedPlan?: ChatMessage } {
  const next = [...timeline];
  const index = !steeredPlan || steeredPlan.hasLiveText ? lastAssistantTextIndex(next) : -1;
  const entry = next[index];
  const body = steeredPlan?.body ?? entry?.body.trim().match(proposedPlanPattern)?.[1].trim();
  if (body === undefined) return { timeline: next, isPlan: false };
  const planEntry = {
    ...(steeredPlan?.savedEntry ?? entry ?? assistantEntry()),
    body: body || "See the plan above.",
    final: true,
    plan: true,
    canImplementPlan: true,
  };
  if (steeredPlan?.savedEntry) return { timeline: next, isPlan: true, savedPlan: planEntry };
  if (index < 0) next.push(planEntry);
  else next[index] = planEntry;
  return { timeline: next, isPlan: true };
}
