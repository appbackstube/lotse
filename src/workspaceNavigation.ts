export const workspaceModes = ["workspace", "tasks", "memory", "feed"] as const;
export type WorkspaceMode = (typeof workspaceModes)[number];
export type WorkspaceNavigation = { order: WorkspaceMode[]; start: WorkspaceMode };

export const workspaceNavigationStorageKey = "chaoticreview.workspace-navigation";
export const workspaceLabels = {
  workspace: "Workspace",
  tasks: "Tasks",
  memory: "Memory",
  feed: "Feed",
} satisfies Record<WorkspaceMode, string>;

function isWorkspaceMode(value: unknown): value is WorkspaceMode {
  return workspaceModes.some((mode) => mode === value);
}

export function parseWorkspaceNavigation(value: string | null): WorkspaceNavigation {
  try {
    const saved = value ? JSON.parse(value) : null;
    const order: unknown[] = Array.isArray(saved?.order) ? saved.order : [];
    return {
      order: [...new Set([...order.filter(isWorkspaceMode), ...workspaceModes])],
      start: isWorkspaceMode(saved?.start) ? saved.start : "workspace",
    };
  } catch {
    return { order: [...workspaceModes], start: "workspace" };
  }
}

export function moveWorkspaceTab(
  order: WorkspaceMode[],
  index: number,
  direction: -1 | 1,
): WorkspaceMode[] {
  const destination = index + direction;
  if (index < 0 || index >= order.length || destination < 0 || destination >= order.length)
    return order;
  const next = [...order];
  [next[index], next[destination]] = [next[destination], next[index]];
  return next;
}
