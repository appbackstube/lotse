import type { RepositoryTask, TaskCustomField } from "./types";
import type { TaskStatus } from "./taskStatuses";
import { taskBoardStatus } from "./tasks";

export type TaskFilterField = {
  key: string;
  label: string;
  values?: string[];
  field?: TaskCustomField;
};
type Condition = { field?: TaskFilterField; value: string; negative: boolean };

export function taskFilterFields(
  statuses: TaskStatus[],
  agentNames: string[],
  customFields: TaskCustomField[],
): TaskFilterField[] {
  return [
    { key: "status", label: "Status", values: statuses.map((status) => status.label) },
    { key: "agent", label: "Agent", values: [...new Set(agentNames)].sort() },
    ...customFields.map((field) => ({
      key: `field.${field.name}`,
      label: field.name,
      values: field.type === "select" ? field.options.map((option) => option.label) : undefined,
      field,
    })),
  ];
}

export function taskFilterKey(key: string): string {
  return key.startsWith("field.") ? `field.${formatTaskFilterText(key.slice(6))}` : key;
}

export function formatTaskFilterText(text: string): string {
  return /[\s:"\\]/.test(text) ? `"${text.replace(/["\\]/g, "\\$&")}"` : text;
}

export function decodeTaskFilterText(text: string): string {
  let decoded = "";
  let start = 0;
  for (const { index, character, escaped } of taskFilterSyntax(text)) {
    if (!escaped && character !== '"') continue;
    decoded += text.slice(start, index) + escaped;
    start = index + (escaped ? 2 : 1);
  }
  return decoded + text.slice(start);
}

function* taskFilterSyntax(text: string) {
  let quoted = false;
  for (let index = 0; index < text.length; index++) {
    const character = text[index];
    const next = text[index + 1];
    const escaped = quoted && character === "\\" && (next === '"' || next === "\\") ? next : "";
    if (character === '"') quoted = !quoted;
    if (escaped || /["\s:]/.test(character)) yield { index, character, escaped, quoted };
    if (escaped) index++;
  }
}

function scanTaskFilter(query: string) {
  const tokens: { start: number; end: number; separator: number }[] = [];
  let start = 0;
  let separator = -1;
  let quoted = false;
  for (const { character, index, quoted: inQuotes } of taskFilterSyntax(query)) {
    quoted = inQuotes;
    if (!quoted && character === ":" && separator < 0) separator = index;
    else if (!quoted && /\s/.test(character)) {
      if (start < index) tokens.push({ start, end: index, separator });
      start = index + 1;
      separator = -1;
    }
  }
  if (start < query.length) tokens.push({ start, end: query.length, separator });
  return { tokens, quoted };
}

export function taskFilterToken(query: string, cursor: number) {
  const span = scanTaskFilter(query).tokens.find(
    ({ start, end }) => start <= cursor && cursor <= end,
  );
  if (!span) return { start: cursor, end: cursor, token: "", separator: -1 };
  const { start, end, separator } = span;
  return {
    start,
    end,
    token: query.slice(start, cursor),
    separator: separator >= start && separator < cursor ? separator - start : -1,
  };
}

export function parseTaskFilter(
  query: string,
  fields: TaskFilterField[],
): { conditions: Condition[]; error?: string } {
  const { tokens, quoted } = scanTaskFilter(query);
  if (quoted) return { conditions: [], error: "Close the quotation mark." };
  const conditions: Condition[] = [];
  for (const { start, end, separator } of tokens) {
    const negative = query[start] === "-";
    const textStart = negative ? start + 1 : start;
    const text = query.slice(textStart, end);
    if (!text) return { conditions: [], error: "Enter a term after - ." };
    if (separator === -1) {
      conditions.push({ value: decodeTaskFilterText(text).toLowerCase(), negative });
      continue;
    }
    const key = decodeTaskFilterText(query.slice(textStart, separator)).toLowerCase();
    const matches = fields.filter((field) => field.key.toLowerCase() === key);
    if (matches.length !== 1)
      return {
        conditions: [],
        error: matches.length ? `Ambiguous filter: ${key}` : `Unknown filter: ${key}`,
      };
    const value = decodeTaskFilterText(query.slice(separator + 1, end)).toLowerCase();
    if (!value) return { conditions: [], error: `Enter a value for ${key}.` };
    conditions.push({ field: matches[0], value, negative });
  }
  return { conditions };
}

export function matchesTaskFilter(
  task: RepositoryTask,
  conditions: Condition[],
  statuses: TaskStatus[],
): boolean {
  return conditions.every(({ field, value, negative }) => {
    let actual: string;
    if (!field) actual = `${task.title}\n${task.description}`;
    else if (field.key === "status")
      actual = statuses.find((status) => status.id === taskBoardStatus(task))?.label ?? "";
    else if (field.key === "agent") actual = task.chatAgent?.title ?? "";
    else {
      const custom = field.field!;
      const stored = task.customFields[custom.id] ?? "";
      actual =
        custom.type === "select"
          ? (custom.options.find((option) => option.id === stored)?.label ?? "")
          : stored;
    }
    const matched =
      field && (!field.field || field.field.type === "select")
        ? actual.toLowerCase() === value
        : actual.toLowerCase().includes(value);
    return negative ? !matched : matched;
  });
}
