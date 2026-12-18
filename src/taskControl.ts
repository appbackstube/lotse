import type { RepositoryTask, TaskCustomField } from "./types.ts";
import {
  moveTask,
  reparentTask,
  taskBoardStatus,
  taskColors,
  taskSubtreeIds,
  taskLocationFields,
} from "./tasks.ts";
import {
  defaultTaskStatuses,
  deleteTaskStatus,
  taskStatusFields,
  validateTaskStatuses,
  type TaskStatusSettings,
} from "./taskStatuses.ts";
import { normalizeTaskDate } from "./taskSchedule.ts";
import { normalizeAgent, switchChatAgent, type ChatAgent } from "./agents.ts";
import type { Playbook } from "./playbooks.ts";

export const metadataKeys = [
  "title",
  "description",
  "status",
  "parentId",
  "position",
  "color",
  "startDate",
  "deadline",
  "customFields",
  "agentId",
  "location",
  "startPoint",
  "newBranchName",
];
export function argumentsFor(value: unknown, keys: string[]): Record<string, unknown> {
  const allowedKeys = new Set(keys);
  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value) ||
    Object.keys(value).some((key) => !allowedKeys.has(key))
  )
    throw new Error("Invalid or unknown tool arguments.");
  return value as Record<string, unknown>;
}
export function requiredText(value: unknown, name: string, maximum = 20_000): string {
  if (typeof value !== "string" || !value.trim() || value.length > maximum)
    throw new Error(`${name} must be nonempty and at most ${maximum} characters.`);
  return value.trim();
}

export function taskStatusSettingsChange(
  settings: TaskStatusSettings,
  tool: "create_task_status" | "update_task_status" | "delete_task_status",
  args: Record<string, unknown>,
) {
  const statusId =
    tool === "create_task_status"
      ? crypto.randomUUID()
      : requiredText(args.statusId, "Status ID", 100);
  if (tool !== "create_task_status" && !settings.statuses.some((status) => status.id === statusId))
    throw new Error("Task status not found.");
  if (tool === "delete_task_status") {
    const replacementStatusId = requiredText(
      args.replacementStatusId,
      "Replacement status ID",
      100,
    );
    return {
      settings: deleteTaskStatus(settings, statusId, replacementStatusId),
      statusId,
      replacementStatusId,
    };
  }
  const status = { id: statusId, label: requiredText(args.label, "Status name", 80) };
  const statuses =
    tool === "create_task_status"
      ? [...settings.statuses, status]
      : settings.statuses.map((entry) => (entry.id === statusId ? status : entry));
  const next = { ...settings, statuses };
  validateTaskStatuses(next);
  return { settings: next, statusId };
}
export function agentMetadata(original: ChatAgent, args: Record<string, unknown>): ChatAgent {
  const title = requiredText("title" in args ? args.title : original.title, "Title", 200);
  const prompt = requiredText("prompt" in args ? args.prompt : original.prompt, "Prompt");
  if (args.modelConfig !== undefined && args.modelConfig !== null)
    argumentsFor(args.modelConfig, ["model", "effort"]);
  const candidate = {
    ...original,
    title: "title" in args ? title : original.title,
    prompt: "prompt" in args ? prompt : original.prompt,
    ...("modelConfig" in args ? { modelConfig: args.modelConfig } : {}),
  };
  const agent = normalizeAgent(candidate);
  if (!agent) throw new Error("Invalid agent or model configuration.");
  return agent;
}
export function playbookMetadata(original: Playbook, args: Record<string, unknown>): Playbook {
  const saved = { ...original, ...agentMetadata(original, args) };
  if ("description" in args) {
    if (typeof args.description !== "string" || args.description.length > 20_000)
      throw new Error("Description must be at most 20,000 characters.");
    saved.description = args.description;
  }
  if ("variables" in args) {
    if (!Array.isArray(args.variables) || args.variables.length > 100)
      throw new Error("Provide up to 100 playbook variables.");
    saved.variables = args.variables.map((value) => {
      const variable = argumentsFor(value, ["id", "name", "label", "type"]);
      const name = requiredText(variable.name, "Variable name", 200);
      if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(name)) throw new Error("Invalid playbook variable name.");
      if (variable.type !== "singleLine" && variable.type !== "multiLine")
        throw new Error("Invalid playbook variable type.");
      return {
        id:
          "id" in variable
            ? requiredText(variable.id, "Variable ID", 200)
            : (original.variables.find((entry) => entry.name === name)?.id ?? crypto.randomUUID()),
        name,
        label: requiredText(variable.label, "Variable label", 500),
        type: variable.type,
      };
    });
    if (
      new Set(saved.variables.map(({ name }) => name)).size !== saved.variables.length ||
      new Set(saved.variables.map(({ id }) => id)).size !== saved.variables.length
    )
      throw new Error("Playbook variable names and IDs must be unique.");
  }
  return saved;
}
export function getTask(tasks: RepositoryTask[], id: unknown): RepositoryTask {
  const task = tasks.find((task) => task.id === id);
  if (!task) throw new Error("Task not found. Read tasks again.");
  return task;
}
const isTaskNumber = (value: string) => /^#\d+$/.test(value);
const matchesTaskNumber = (task: RepositoryTask, value: string) =>
  task.number !== undefined && `#${task.number}` === value;

export function getTaskByReference(tasks: RepositoryTask[], reference: unknown): RepositoryTask {
  if (typeof reference === "string" && isTaskNumber(reference)) {
    const task = tasks.find((task) => matchesTaskNumber(task, reference));
    if (!task) throw new Error("Task not found. Read tasks again.");
    return task;
  }
  return getTask(tasks, reference);
}

export function searchTasks(tasks: RepositoryTask[], query: string, status: unknown) {
  const numberQuery = query.trim();
  const text = query.toLowerCase();
  return tasks.filter(
    (task) =>
      (!status || taskBoardStatus(task) === status) &&
      (isTaskNumber(numberQuery)
        ? matchesTaskNumber(task, numberQuery)
        : `${task.title}\n${task.description}`.toLowerCase().includes(text)),
  );
}
export function taskMetadata(
  tasks: RepositoryTask[],
  original: RepositoryTask,
  args: Record<string, unknown>,
  fields: TaskCustomField[],
  agents: ChatAgent[] = [],
  statuses: TaskStatusSettings = defaultTaskStatuses,
): RepositoryTask[] {
  let task = { ...original, customFields: { ...original.customFields } };
  if ("agentId" in args) {
    const agentId = args.agentId === null ? null : requiredText(args.agentId, "Agent ID");
    const agent = agentId === null ? null : agents.find((agent) => agent.id === agentId);
    if (agent === undefined) throw new Error("Agent not found. Read agents again.");
    if (JSON.stringify(task.chatAgent ?? null) !== JSON.stringify(agent)) {
      if (task.chatMessages.length || task.agentThreadId)
        throw new Error(
          "Changing the agent role would clear this task's conversation. Ask the human to switch roles or clear the chat first.",
        );
      task = { ...switchChatAgent(task, agent), planReady: false, unreadAgentResult: false };
    }
  }
  if ("title" in args) task.title = requiredText(args.title, "Title", 500);
  if ("description" in args) {
    if (typeof args.description !== "string" || args.description.length > 20_000)
      throw new Error("Description must be at most 20,000 characters.");
    task.description = args.description;
  }
  if ("color" in args) {
    if (!taskColors.some((color) => color.value === args.color))
      throw new Error("Invalid task color.");
    task.color = args.color as RepositoryTask["color"];
  }
  if ("status" in args) {
    if (!statuses.statuses.some((status) => status.id === args.status))
      throw new Error("Invalid task status. Read get_task_start_context for available statuses.");
    task = { ...task, ...taskStatusFields(args.status as string), planReady: false };
  }
  for (const key of ["startDate", "deadline"] as const)
    if (key in args) {
      if (args[key] !== null && !normalizeTaskDate(args[key]))
        throw new Error("Dates must be valid YYYY-MM-DD values or null.");
      task[key] = args[key] as string | null;
    }
  if (task.startDate && task.deadline && task.startDate > task.deadline)
    throw new Error("Deadline must be on or after the start date.");
  if ("customFields" in args) {
    const fieldsById = new Map(fields.map((field) => [field.id, field]));
    const values = argumentsFor(args.customFields, [...fieldsById.keys()]);
    for (const [id, value] of Object.entries(values)) {
      const field = fieldsById.get(id);
      if (!field) throw new Error("Invalid or unknown tool arguments.");
      if (value === null) delete task.customFields[id];
      else {
        if (
          typeof value !== "string" ||
          !value.trim() ||
          value.length > 5000 ||
          (field.type === "select" && !field.options.some((option) => option.id === value)) ||
          (field.type === "text" && !field.multiline && /[\r\n\u2028\u2029]/.test(value))
        )
          throw new Error(`Invalid value for ${field.name}.`);
        task.customFields[id] = value;
      }
    }
  }
  let next = tasks.map((entry) => (entry.id === task.id ? task : entry));
  if ("parentId" in args) {
    if (
      args.parentId !== null &&
      (typeof args.parentId !== "string" ||
        !next.some((entry) => entry.id === args.parentId) ||
        taskSubtreeIds(next, [task.id]).has(args.parentId))
    )
      throw new Error("Invalid parent or cyclic task hierarchy.");
    next = reparentTask(next, task.id, args.parentId as string | null);
  }
  if ("position" in args) {
    const current = getTask(next, task.id);
    const siblings = next.filter(
      (entry) => entry.id !== task.id && entry.parentId === current.parentId,
    );
    const position = args.position as number;
    if (!Number.isSafeInteger(position) || position < 0 || position > siblings.length)
      throw new Error("Position is outside the sibling list.");
    const target = siblings[Math.min(position, siblings.length - 1)];
    if (target)
      next = moveTask(next, task.id, target.id, position === siblings.length ? "after" : "before");
  }
  return next;
}
export function taskSummary(task: RepositoryTask) {
  return {
    id: task.id,
    number: task.number ?? null,
    url: `#task=${task.id}`,
    createdAt: task.createdAt,
    updatedAt: task.updatedAt,
    title: task.title,
    description: task.description,
    status: taskBoardStatus(task),
    parentId: task.parentId,
    color: task.color,
    startDate: task.startDate,
    deadline: task.deadline,
    customFields: task.customFields,
    agent: task.chatAgent ? { id: task.chatAgent.id, title: task.chatAgent.title } : null,
    location: task.location,
    newBranchName: task.newBranchName ?? null,
    worktreeStart: task.worktreeStart,
    started: task.started,
  };
}
export function taskObservation(
  task: RepositoryTask,
  state: {
    starting?: boolean;
    running?: boolean;
    approvalId?: number;
    inputId?: number;
    queueIds: string[];
    queuePaused?: boolean;
  },
) {
  const user = [...task.chatMessages].reverse().find((entry) => entry.role === "user");
  const userIndex = user ? task.chatMessages.indexOf(user) : -1;
  const result = task.chatMessages
    .slice(userIndex + 1)
    .filter((entry) => entry.role === "assistant")
    .map((entry) => entry.body)
    .join("\n");
  const messageId = user?.id ?? state.queueIds[state.queueIds.length - 1] ?? null;
  const status =
    state.approvalId !== undefined
      ? "needsApproval"
      : state.inputId !== undefined
        ? "needsInput"
        : state.running
          ? "running"
          : state.starting
            ? "starting"
            : user?.runStatus
              ? user.runStatus === "running"
                ? "interrupted"
                : user.runStatus
              : result
                ? "completed"
                : user
                  ? "interrupted"
                  : "idle";
  const outcomes = task.chatMessages.flatMap((entry, index) => {
    if (
      entry.role !== "user" ||
      entry.id === messageId ||
      !entry.runStatus ||
      entry.runStatus === "running"
    )
      return [];
    const next = task.chatMessages.findIndex(
      (candidate, position) => position > index && candidate.role === "user",
    );
    const result =
      entry.runError ??
      task.chatMessages
        .slice(index + 1, next < 0 ? undefined : next)
        .filter((candidate) => candidate.role === "assistant")
        .map((candidate) => candidate.body)
        .join("\n");
    return [
      {
        messageId: entry.id,
        status: entry.runStatus,
        startedAt: Date.parse(entry.createdAt),
        result: result.slice(-20_000),
      },
    ];
  });
  return {
    taskId: task.id,
    title: task.title,
    messageId,
    outcomes,
    startedAt: user ? Date.parse(user.createdAt) : 0,
    queuedMessageIds: state.queueIds,
    queuePaused: state.queuePaused === true,
    status,
    attentionId: state.approvalId ?? state.inputId ?? null,
    result: (user?.runError ?? result).slice(-20_000),
  };
}

export function taskStartPoint(
  value: unknown,
  branches: string[],
  remoteBranches: string[],
): NonNullable<RepositoryTask["worktreeStart"]> {
  const args = argumentsFor(value, ["kind", "branch", "remote"]);
  if ("remote" in args && (args.kind !== "existing" || typeof args.remote !== "boolean"))
    throw new Error("Only existing branches accept a remote flag.");
  if (args.kind === "workspace") {
    if ("branch" in args) throw new Error("Workspace start does not accept a branch.");
    return { kind: "workspace" };
  }
  if (args.kind !== "branch" && args.kind !== "remote" && args.kind !== "existing")
    throw new Error("Invalid task start kind.");
  const branch = requiredText(args.branch, "Start branch", 500);
  if (
    !(args.kind === "remote" || args.remote === true ? remoteBranches : branches).includes(branch)
  )
    throw new Error("Choose an available local or remote branch.");
  return { kind: args.kind, branch, ...(args.remote === true ? { remote: true } : {}) };
}

export function taskExecutionConfig(
  task: RepositoryTask,
  args: Record<string, unknown>,
  branches: string[],
  remoteBranches: string[],
  defaultStart: Parameters<typeof taskLocationFields>[1],
): RepositoryTask {
  if (!["location", "startPoint", "newBranchName"].some((key) => key in args)) return task;
  const location =
    args.location ??
    (task.location === "workspace"
      ? "workspace"
      : task.worktreeStart?.kind === "existing"
        ? "existing"
        : "worktree");
  if (location !== "workspace" && location !== "worktree" && location !== "existing")
    throw new Error("Invalid task location.");
  const currentLocation =
    task.location === "workspace"
      ? "workspace"
      : task.worktreeStart?.kind === "existing"
        ? "existing"
        : "worktree";
  let result =
    "location" in args && location !== currentLocation
      ? { ...task, ...taskLocationFields(location, defaultStart), worktree: null }
      : { ...task };
  if ("startPoint" in args)
    result.worktreeStart = taskStartPoint(args.startPoint, branches, remoteBranches);
  if (location === "workspace" && ("startPoint" in args || "newBranchName" in args))
    throw new Error("Workspace location does not accept a start point or branch name.");
  if (
    location === "existing" &&
    (result.worktreeStart?.kind !== "existing" ||
      !result.worktreeStart.branch ||
      "newBranchName" in args)
  )
    throw new Error("Existing location requires an existing branch and no new branch name.");
  if (location === "worktree" && result.worktreeStart?.kind === "existing")
    throw new Error("Worktree location cannot use an existing branch.");
  if ("newBranchName" in args) {
    const name = requiredText(args.newBranchName, "New branch name", 500);
    result.newBranchName = name;
  }
  if (location !== "worktree" && location !== currentLocation) delete result.newBranchName;
  return result;
}
