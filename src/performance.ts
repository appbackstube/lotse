import { invoke } from "@tauri-apps/api/core";
import type { AgentTurnEvent } from "./types";

type UiOperation = "taskSwitch" | "chatOpen";
type Operation = UiOperation | "codexFirstText" | "codexNoText" | "codexStartFailed";

function record(operation: Operation, started: number) {
  void invoke("record_performance", { operation, elapsedMs: performance.now() - started }).catch(
    () => {},
  );
}

const pendingFrames = new Map<UiOperation, number>();

export function measureUiFrame(operation: UiOperation) {
  const pending = pendingFrames.get(operation);
  if (pending !== undefined) cancelAnimationFrame(pending);
  pendingFrames.delete(operation);
  if (document.visibilityState !== "visible") return;
  const started = performance.now();
  pendingFrames.set(
    operation,
    requestAnimationFrame(() => {
      pendingFrames.set(
        operation,
        requestAnimationFrame(() => {
          pendingFrames.delete(operation);
          if (document.visibilityState === "visible") record(operation, started);
        }),
      );
    }),
  );
}

export function measureCodexResponse(onEvent: (event: AgentTurnEvent) => void) {
  const started = performance.now();
  let recorded = false;
  const recordOnce = (operation: Operation) => {
    if (recorded) return;
    recorded = true;
    record(operation, started);
  };
  return {
    onEvent(event: AgentTurnEvent) {
      if (!recorded && event.type === "chat") {
        const { kind, delta, finalText } = event.payload;
        const hasText =
          (kind === "assistantDelta" && !!delta) ||
          (kind === "assistantMessageCompleted" && !!finalText);
        if (hasText || kind === "completed" || kind === "cancelled" || kind === "failed") {
          recordOnce(hasText ? "codexFirstText" : "codexNoText");
        }
      }
      onEvent(event);
    },
    startFailed: () => recordOnce("codexStartFailed"),
  };
}
