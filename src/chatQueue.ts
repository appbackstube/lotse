import { validPipelineMessage, type PipelineMessage } from "./pipelines.ts";
import { fileStore } from "./fileStore.ts";
import type { AiChatMode, ChatRequestContext, CodeSelection } from "./types.ts";
import type { ChatEffort } from "./chatDefaults.ts";

export type QueuedChatMessage = {
  id: string;
  telegram?: { connectionId: string; journalId: string; updateId: number; repositoryRoot: string };
  pipeline?: PipelineMessage;
  playbook?: { id: string; title: string };
  body: string;
  coordinationPath?: string[];
  context: ChatRequestContext;
  selection: CodeSelection | null;
  mode: AiChatMode;
  model: string;
  effort: ChatEffort;
};

export type ChatQueues = Record<string, QueuedChatMessage[]>;
export const chatQueueStorageKey = "chaoticreview.chat-queues";

export function loadChatQueues(): ChatQueues {
  try {
    const value: unknown = JSON.parse(fileStore.getItem(chatQueueStorageKey) ?? "{}");
    if (!value || typeof value !== "object" || Array.isArray(value)) return {};
    return Object.fromEntries(
      Object.entries(value).map(([key, items]) => [
        key,
        Array.isArray(items)
          ? items.filter(
              (item): item is QueuedChatMessage =>
                !!item &&
                typeof item.id === "string" &&
                typeof item.body === "string" &&
                item.context?.mode === "auto" &&
                Array.isArray(item.context.attachments) &&
                (item.telegram === undefined ||
                  (typeof item.telegram.connectionId === "string" &&
                    typeof item.telegram.journalId === "string" &&
                    Number.isSafeInteger(item.telegram.updateId) &&
                    item.telegram.updateId >= 0 &&
                    typeof item.telegram.repositoryRoot === "string")) &&
                (item.coordinationPath === undefined ||
                  (Array.isArray(item.coordinationPath) &&
                    item.coordinationPath.every((id: unknown) => typeof id === "string"))) &&
                (item.pipeline === undefined || validPipelineMessage(item.pipeline)) &&
                (item.playbook === undefined ||
                  (!!item.playbook &&
                    typeof item.playbook.id === "string" &&
                    typeof item.playbook.title === "string")) &&
                (item.mode === "default" || item.mode === "plan") &&
                typeof item.model === "string" &&
                typeof item.effort === "string",
            )
          : [],
      ]),
    );
  } catch {
    return {};
  }
}

export function saveChatQueues(queues: ChatQueues): void {
  fileStore.setItem(chatQueueStorageKey, JSON.stringify(queues));
}

export function pauseRestoredChatQueues(
  paused: Set<string>,
  queues: ChatQueues,
  repositoryRoot: string | null,
  previousQueues: ChatQueues,
): Set<string> {
  const ownedPrefix = `[${JSON.stringify(repositoryRoot)},`;
  const restored = Object.keys(queues).filter(
    (key) =>
      queues[key].length &&
      !paused.has(key) &&
      (!repositoryRoot || !key.startsWith(ownedPrefix) || !previousQueues[key]?.length),
  );
  return restored.length ? new Set([...paused, ...restored]) : paused;
}

export function moveQueuedMessage(
  items: QueuedChatMessage[],
  id: string,
  offset: -1 | 1,
): QueuedChatMessage[] {
  const index = items.findIndex((item) => item.id === id);
  if (
    index < 0 ||
    index + offset < 0 ||
    index + offset >= items.length ||
    items[index].pipeline ||
    items[index + offset].pipeline
  )
    return items;
  const next = [...items];
  [next[index], next[index + offset]] = [next[index + offset], next[index]];
  return next;
}
