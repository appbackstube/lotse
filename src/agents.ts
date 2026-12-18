import { chatEfforts, validChatModel, type ChatEffort } from "./chatDefaults.ts";

export type AgentModelConfig = { model: string; effort: ChatEffort };
export type ChatAgent = {
  id: string;
  title: string;
  prompt: string;
  switchMessage?: string;
  modelConfig?: AgentModelConfig;
};
export const agentsStorageKey = "chaoticreview.agents";
export const defaultAgentStorageKey = "chaoticreview.default-agent";

export function normalizeAgent(value: unknown): ChatAgent | null {
  if (!value || typeof value !== "object") return null;
  const agent = value as Record<string, unknown>;
  if (
    typeof agent.id !== "string" ||
    !agent.id ||
    typeof agent.title !== "string" ||
    !agent.title.trim() ||
    agent.title.length > 200 ||
    typeof agent.prompt !== "string" ||
    !agent.prompt.trim() ||
    agent.prompt.length > 20_000
  )
    return null;
  const modelConfig = agent.modelConfig;
  if (
    agent.switchMessage != null &&
    (typeof agent.switchMessage !== "string" || agent.switchMessage.length > 20_000)
  )
    return null;
  const switchMessage = (agent.switchMessage as string | undefined)?.trim();
  const identity = {
    id: agent.id,
    title: agent.title,
    prompt: agent.prompt,
    ...(switchMessage ? { switchMessage } : {}),
  };
  if (modelConfig !== undefined && modelConfig !== null) {
    if (typeof modelConfig !== "object" || Array.isArray(modelConfig)) return null;
    const config = modelConfig as Record<string, unknown>;
    if (!validChatModel(config.model) || !chatEfforts.some((effort) => effort === config.effort))
      return null;
    return {
      ...identity,
      modelConfig: { model: config.model, effort: config.effort as ChatEffort },
    };
  }
  return identity;
}

export function normalizeAgents(value: unknown): ChatAgent[] {
  if (!Array.isArray(value)) return [];
  const ids = new Set<string>();
  return value.flatMap((value) => {
    const agent = normalizeAgent(value);
    if (!agent || ids.has(agent.id)) return [];
    ids.add(agent.id);
    return [agent];
  });
}

export function newAgent(): ChatAgent {
  return { id: crypto.randomUUID(), title: "Untitled agent", prompt: "" };
}

export function switchChatAgent<
  T extends { chatMessages: unknown[]; agentThreadId: string | null },
>(chat: T, agent: ChatAgent | null) {
  return {
    ...chat,
    chatAgent: agent,
    chatMessages: [],
    agentThreadId: null,
    ...agentChatConfig(agent),
  };
}

export function agentChatConfig(agent: ChatAgent | null | undefined) {
  return agent?.modelConfig
    ? { chatModel: agent.modelConfig.model, chatEffort: agent.modelConfig.effort }
    : {};
}
