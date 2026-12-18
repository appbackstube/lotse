import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";

export const taskStoragePrefix = "chaoticreview.repository-tasks:";
type StoredValue = string | (() => string);
type SavedTasks = { value: string; revision: number };
const values = new Map<string, StoredValue>();
const pending = new Map<string, StoredValue | null>();
const written = new Map<string, string | null>();
const failed = new Map<string, unknown>();
const taskBases = new Map<string, StoredValue | null>();
const taskRevisions = new Map<string, number>();
const deferredTasks = new Map<string, SavedTasks>();
let saveTimer: ReturnType<typeof setTimeout> | undefined;
let flushing = false;
let inFlightKey: string | undefined;
const flushWaiters: { resolve: () => void; reject: (error: unknown) => void }[] = [];

export const fileStore = {
  acceptRepositoryTasks(key: string, saved: SavedTasks): void {
    deferSavedTasks(key, saved);
    adoptDeferredTasks(key);
  },
  flush(): Promise<void> {
    clearTimeout(saveTimer);
    saveTimer = undefined;
    if (pending.size && !flushing) void flush();
    if (flushing) return new Promise((resolve, reject) => flushWaiters.push({ resolve, reject }));
    return failed.size ? Promise.reject(failed.values().next().value) : Promise.resolve();
  },
  getItem(key: string): string | null {
    const value = values.get(key);
    return typeof value === "function" ? value() : (value ?? null);
  },
  setItem(key: string, value: string): void {
    if (values.get(key) === value && !failed.has(key)) return;
    rememberTaskBase(key);
    values.set(key, value);
    persist(key, value);
  },
  setJSON(key: string, value: unknown): void {
    let serialized: string | undefined;
    const serialize = () => (serialized ??= JSON.stringify(value));
    rememberTaskBase(key);
    values.set(key, serialize);
    pending.set(key, serialize);
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      saveTimer = undefined;
      if (!flushing) void flush();
    }, 300);
  },
  keys(): string[] {
    return [...values.keys()];
  },
  removeItem(key: string): void {
    if (!values.has(key) && !failed.has(key)) return;
    rememberTaskBase(key);
    values.delete(key);
    persist(key, null);
  },
};

function rememberTaskBase(key: string) {
  if (key.startsWith(taskStoragePrefix) && !taskBases.has(key))
    taskBases.set(key, values.get(key) ?? null);
}

function acceptSavedTasks(key: string, saved: SavedTasks) {
  if (saved.revision <= (taskRevisions.get(key) ?? -1)) return;
  taskRevisions.set(key, saved.revision);
  written.set(key, saved.value);
  values.set(key, saved.value);
  window.dispatchEvent(new StorageEvent("storage", { key, newValue: saved.value }));
}

function persist(key: string, value: string | null) {
  pending.set(key, value);
  if (!flushing) void flush();
}

async function flush() {
  flushing = true;
  let failure: unknown;
  while (pending.size) {
    const [key, value] = pending.entries().next().value as [string, StoredValue | null];
    pending.delete(key);
    const repositoryTasks = key.startsWith(taskStoragePrefix);
    const base = taskBases.get(key);
    taskBases.delete(key);
    inFlightKey = key;
    try {
      const serialized = typeof value === "function" ? value() : value;
      const expectedValue = typeof base === "function" ? base() : (base ?? null);
      const saved =
        (repositoryTasks ? serialized !== expectedValue : written.get(key) !== serialized) ||
        failed.has(key)
          ? await invoke<SavedTasks | null>("set_frontend_storage", {
              key,
              value: serialized,
              ...(repositoryTasks
                ? { expectedValue }
                : key === "chaoticreview.chat-queues"
                  ? { conditional: true, expectedValue: written.get(key) ?? null }
                  : {}),
            })
          : null;
      if (saved && repositoryTasks) deferSavedTasks(key, saved);
      if (!saved) {
        if (serialized === null) written.delete(key);
        else written.set(key, serialized);
        if (values.get(key) === value && serialized !== null) values.set(key, serialized);
      }
      failed.delete(key);
    } catch (error) {
      if (repositoryTasks) taskBases.set(key, base ?? null);
      failed.set(key, error);
      failure = error;
      window.dispatchEvent(new CustomEvent("frontend-storage-error", { detail: String(error) }));
    }
    inFlightKey = undefined;
    adoptDeferredTasks(key);
  }
  flushing = false;
  for (const waiter of flushWaiters.splice(0)) {
    if (failure !== undefined || failed.size)
      waiter.reject(failure ?? failed.values().next().value);
    else waiter.resolve();
  }
}

function deferSavedTasks(key: string, saved: SavedTasks) {
  if (saved.revision > (deferredTasks.get(key)?.revision ?? -1)) deferredTasks.set(key, saved);
}

function adoptDeferredTasks(key: string) {
  if (pending.has(key) || inFlightKey === key || failed.has(key)) return;
  const saved = deferredTasks.get(key);
  if (!saved) return;
  deferredTasks.delete(key);
  acceptSavedTasks(key, saved);
}

export async function initializeFileStore(): Promise<void> {
  const legacy: Record<string, string> = {};
  try {
    for (let index = localStorage.length - 1; index >= 0; index--) {
      const key = localStorage.key(index);
      if (key?.startsWith("chaoticreview.lane-automation:")) {
        localStorage.removeItem(key);
      } else if (key?.startsWith("chaoticreview.")) {
        const value = localStorage.getItem(key);
        if (value !== null) legacy[key] = value;
      }
    }
  } catch {
    /* Existing webview storage may be unavailable. */
  }

  let initializing = true;
  await listen<{ key: string; value: string | null; source: string; revision?: number }>(
    "frontend-storage-changed",
    (event) => {
      const { key, value, source, revision } = event.payload;
      if (key.startsWith(taskStoragePrefix) && value !== null && revision !== undefined) {
        deferSavedTasks(key, { value, revision });
        if (!initializing) adoptDeferredTasks(key);
        return;
      }
      if (source === getCurrentWindow().label) return;
      if (
        key.startsWith(taskStoragePrefix) &&
        (pending.has(key) || inFlightKey === key || failed.has(key))
      )
        return;
      if (key === "chaoticreview.chat-queues" && (pending.has(key) || inFlightKey === key)) return;
      pending.delete(key);
      if (value === null) written.delete(key);
      else written.set(key, value);
      failed.delete(key);
      if (value === null) values.delete(key);
      else values.set(key, value);
      window.dispatchEvent(new StorageEvent("storage", { key, newValue: value }));
    },
  );
  const saved = await invoke<{
    values: Record<string, string>;
    taskRevisions: Record<string, number>;
  }>("load_frontend_storage", { origin: location.origin, legacy });
  for (const [key, value] of Object.entries(saved.values)) {
    values.set(key, value);
    written.set(key, value);
  }
  for (const [key, revision] of Object.entries(saved.taskRevisions))
    taskRevisions.set(key, revision);
  initializing = false;
  for (const key of deferredTasks.keys()) adoptDeferredTasks(key);
  // Retire lane configuration for every repository without parsing obsolete values.
  for (const key of fileStore.keys()) {
    if (key.startsWith("chaoticreview.lane-automation:")) fileStore.removeItem(key);
  }
  await fileStore.flush();
}
