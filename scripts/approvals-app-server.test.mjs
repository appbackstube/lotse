import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";

const binary = process.env.LOTSE_TEST_APP_SERVER;
if (!binary) throw new Error("Set LOTSE_TEST_APP_SERVER to the pinned Codex App Server binary.");
const home = mkdtempSync(join(tmpdir(), "lotse-approvals-"));
const config = join(home, "config.toml");
const approval = { granular: { sandbox_approval: true, rules: true, skill_approval: false, request_permissions: false, mcp_elicitations: true } };

async function withServer(run) {
  const server = spawn(binary, ["--strict-config"], { env: { ...process.env, CODEX_HOME: home }, stdio: ["pipe", "pipe", "inherit"] });
  const replies = createInterface({ input: server.stdout });
  let nextId = 0;
  const pending = new Map();
  const exited = new Promise((resolve) => server.once("close", resolve));
  server.once("error", (error) => { for (const waiter of pending.values()) waiter.reject(error); });
  replies.on("line", (line) => {
    const response = JSON.parse(line);
    if (!pending.has(response.id)) return;
    const { resolve, reject } = pending.get(response.id);
    pending.delete(response.id);
    if (response.error) reject(new Error(JSON.stringify(response.error)));
    else resolve(response.result);
  });
  const request = (method, params) => {
    const id = ++nextId;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { pending.delete(id); reject(new Error(`Timed out in ${method}`)); }, 15_000);
      pending.set(id, { resolve: (value) => { clearTimeout(timer); resolve(value); }, reject: (error) => { clearTimeout(timer); reject(error); } });
      server.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id, method, params })}\n`);
    });
  };
  try {
    await request("initialize", { clientInfo: { name: "Lotse-approval-test", version: "0.1.0" }, capabilities: { experimentalApi: true } });
    server.stdin.write('{"jsonrpc":"2.0","method":"initialized"}\n');
    return await run(request);
  } finally {
    server.stdin.end();
    const timer = setTimeout(() => server.kill("SIGKILL"), 3000);
    await exited;
    clearTimeout(timer);
  }
}

try {
  writeFileSync(config, `
default_permissions = ":read-only"
[permissions.lotse-chat-access]
[permissions.lotse-chat-access.filesystem]
":minimal" = "read"
"/tmp/work" = "write"
"/tmp/work/private" = "deny"
"/tmp/reference" = "read"
[permissions.lotse-chat-access.network]
enabled = true
[permissions.lotse-plan-access]
extends = ":read-only"
[permissions.lotse-plan-access.network]
enabled = true
`);
  const threadId = await withServer(async (request) => {
    const result = await request("thread/start", { cwd: home, approvalPolicy: approval, approvalsReviewer: "user", permissions: "lotse-chat-access" });
    assert.deepEqual(result.approvalPolicy, approval);
    assert.equal(result.activePermissionProfile.id, "lotse-chat-access");
    await request("thread/inject_items", { threadId: result.thread.id, items: [{ type: "message", role: "user", content: [{ type: "input_text", text: "Approval test" }] }] });
    return result.thread.id;
  });
  writeFileSync(config, "");
  await withServer(async (request) => {
    const result = await request("thread/resume", { threadId, cwd: home, approvalPolicy: "on-request", approvalsReviewer: "user", permissions: ":workspace" });
    assert.equal(result.thread.id, threadId);
    assert.equal(result.approvalPolicy, "on-request");
    assert.equal(result.activePermissionProfile.id, ":workspace");
  });
  console.log("PASS: pinned App Server accepts custom profiles and applies reset on a cold resume");
} finally {
  rmSync(home, { recursive: true, force: true });
}
