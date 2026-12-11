import assert from "node:assert/strict";
import { mockIPC } from "@tauri-apps/api/mocks";
import { measureCodexResponse } from "../src/performance";
import type { AgentTurnEvent } from "../src/types";

Object.assign(globalThis, { window: globalThis });
const operations: unknown[] = [];
mockIPC((command, args) => {
  assert.equal(command, "record_performance");
  const { operation, elapsedMs } = args as { operation: string; elapsedMs: number };
  assert.ok(Number.isFinite(elapsedMs) && elapsedMs >= 0);
  operations.push(operation);
});

const text: AgentTurnEvent = {
  type: "chat",
  payload: { kind: "assistantDelta", requestId: "request", threadId: "thread", turnId: "turn", delta: "text" },
};
const received: AgentTurnEvent[] = [];
const forward = (event: AgentTurnEvent) => received.push(event);

const rejected = measureCodexResponse(forward);
rejected.startFailed();
rejected.onEvent(text);

const streamed = measureCodexResponse(forward);
streamed.onEvent(text);
streamed.startFailed();

const ended = measureCodexResponse(forward);
ended.onEvent({ type: "chat", payload: { ...text.payload, kind: "failed" } });
ended.startFailed();

assert.deepEqual(operations, ["codexStartFailed", "codexFirstText", "codexNoText"]);
assert.equal(received.length, 3);
