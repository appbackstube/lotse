import type { RepositoryTask, TaskCustomField } from "./types";
import type { TaskStatus } from "./taskStatuses";
import { taskBoardStatus } from "./tasks";

export type TaskFilterField = { key: string; label: string; values?: string[]; field?: TaskCustomField };
type Condition = { field?: TaskFilterField; value: string; negative: boolean };

export function taskFilterFields(statuses: TaskStatus[], agentNames: string[], customFields: TaskCustomField[]): TaskFilterField[] {
  return [
    { key: "status", label: "Status", values: statuses.map((status) => status.label) },
    { key: "agent", label: "Agent", values: [...new Set(agentNames)].sort() },
    ...customFields.map((field) => ({ key: `field.${field.name}`, label: field.name, values: field.type === "select" ? field.options.map((option) => option.label) : undefined, field })),
  ];
}

export function taskFilterKey(key: string): string {
  return key.startsWith("field.") && /\s/.test(key.slice(6)) ? `field."${key.slice(6)}"` : key;
}

export function taskFilterToken(query: string, cursor: number): { start: number; token: string } {
  const prefix = query.slice(0, cursor);
  let start = 0;
  let quoted = false;
  for (let index = 0; index < prefix.length; index++) {
    if (prefix[index] === '"') quoted = !quoted;
    if (!quoted && /\s/.test(prefix[index])) start = index + 1;
  }
  return { start, token: prefix.slice(start) };
}

export function parseTaskFilter(query: string, fields: TaskFilterField[]): { conditions: Condition[]; error?: string } {
  if ((query.match(/"/g)?.length ?? 0) % 2) return { conditions: [], error: "Close the quotation mark." };
  const tokens = query.match(/(?:[^\s"]|"[^"]*")+/g) ?? [];
  const conditions: Condition[] = [];
  for (const token of tokens) {
    const negative = token.startsWith("-");
    const text = negative ? token.slice(1) : token;
    const colon = text.indexOf(":");
    if (!text) return { conditions: [], error: "Enter a term after - ." };
    if (colon === -1) { conditions.push({ value: text.replace(/"/g, "").toLowerCase(), negative }); continue; }
    const key = text.slice(0, colon).replace(/"/g, "").toLowerCase();
    const matches = fields.filter((field) => field.key.toLowerCase() === key);
    if (matches.length !== 1) return { conditions: [], error: matches.length ? `Ambiguous filter: ${key}` : `Unknown filter: ${key}` };
    const value = text.slice(colon + 1).replace(/"/g, "").toLowerCase();
    if (!value) return { conditions: [], error: `Enter a value for ${key}.` };
    conditions.push({ field: matches[0], value, negative });
  }
  return { conditions };
}

export function matchesTaskFilter(task: RepositoryTask, conditions: Condition[], statuses: TaskStatus[]): boolean {
  return conditions.every(({ field, value, negative }) => {
    let actual: string;
    if (!field) actual = `${task.title}\n${task.description}`;
    else if (field.key === "status") actual = statuses.find((status) => status.id === taskBoardStatus(task))?.label ?? "";
    else if (field.key === "agent") actual = task.chatAgent?.title ?? "";
    else {
      const custom = field.field!;
      const stored = task.customFields[custom.id] ?? "";
      actual = custom.type === "select" ? custom.options.find((option) => option.id === stored)?.label ?? "" : stored;
    }
    const matched = field && (!field.field || field.field.type === "select") ? actual.toLowerCase() === value : actual.toLowerCase().includes(value);
    return negative ? !matched : matched;
  });
}
