import assert from "node:assert/strict";
import { approvalForAgent, newAgent, normalizeAgent, normalizeAgents, switchChatAgent } from "../src/agents.ts";
import { normalizeTask } from "../src/tasks.ts";
import { carryReviewChat } from "../src/chatTimeline.ts";
import type { ReviewSession } from "../src/types.ts";

const agent = { id: "product-owner", title: "Agile Product Owner", prompt: "Act as an Agile Product Owner." };
assert.deepEqual(normalizeAgents([agent, agent, null, {}, { ...agent, id: "", prompt: "" }]), [agent]);
for (const value of [null, "role", [], {}, { ...agent, title: " " }, { ...agent, prompt: " " }, { ...agent, title: "x".repeat(201) }, { ...agent, prompt: "x".repeat(20_001) }]) {
  assert.equal(normalizeAgent(value), null);
}
assert.deepEqual(normalizeAgents(null), []);
assert.equal(normalizeAgent({ ...agent, prompt: "x".repeat(20_000) })?.prompt.length, 20_000);
assert.equal(newAgent().prompt, "");
assert.notEqual(newAgent().id, newAgent().id);
const agentWithMessage = { ...agent, switchMessage: "Review the changes.\nReport findings." };
assert.deepEqual(normalizeAgent(JSON.parse(JSON.stringify(agentWithMessage))), agentWithMessage);
assert.deepEqual(normalizeAgent({ ...agent, switchMessage: " \n " }), agent);
assert.equal(normalizeAgent({ ...agent, switchMessage: "x".repeat(20_001) }), null);
assert.equal(normalizeAgent({ ...agent, switchMessage: 123 }), null);

const task = normalizeTask({ id: "task", title: "Plan", chatAgent: agent, chatMessages: [{ body: "Old chat" }], agentThreadId: "old-thread" })!;
assert.deepEqual(task.chatAgent, agent);
assert.equal(normalizeTask({ id: "legacy", title: "Legacy" })?.chatAgent, null);
assert.equal(normalizeTask({ ...task, chatAgent: { ...agent, prompt: 123 } })?.chatAgent, null);
assert.deepEqual(normalizeTask(JSON.parse(JSON.stringify(task)))?.chatAgent, agent);
const switched = switchChatAgent(task, agent);
assert.equal(switched.agentThreadId, null);
assert.deepEqual(switched.chatMessages, []);
assert.deepEqual(switched.chatAgent, agent);
assert.equal(switched.title, task.title);
assert.equal(task.chatMessages.length, 1);
assert.equal(switchChatAgent(switched, null).chatAgent, null);

const configuredRole = { ...agent, modelConfig: { model: "provider/model-a", effort: "high" as const } };
for (const mode of ["user", "auto_review", "yolo"] as const) {
  const role = { ...configuredRole, approvalMode: mode };
  assert.deepEqual(normalizeAgent(JSON.parse(JSON.stringify(role))), role);
  assert.equal(approvalForAgent(role, undefined, "user"), mode);
  assert.equal(approvalForAgent(role, { agent: role, mode: "user" }, "auto_review"), "user");
  assert.equal(approvalForAgent(role, { agent: role, mode: "user" }, "auto_review", true), mode);
}
assert.equal(normalizeAgent({ ...agent, approvalMode: "invalid" }), null);
assert.deepEqual(normalizeAgent({ ...agent, approvalMode: null }), agent);
assert.equal(approvalForAgent(agent, undefined, "auto_review"), "auto_review");
assert.equal(approvalForAgent(configuredRole, { agent: { ...agent, approvalMode: "yolo" }, mode: "yolo" }, "user"), "user");
assert.deepEqual(normalizeAgent(JSON.parse(JSON.stringify(configuredRole))), configuredRole);
assert.deepEqual(normalizeAgent({ ...configuredRole, modelConfig: null }), agent);
assert.equal(normalizeAgent({ ...configuredRole, modelConfig: { model: "bad model", effort: "high" } }), null);
assert.equal(normalizeAgent({ ...configuredRole, modelConfig: { model: "model-a", effort: "unsupported" } }), null);
const configuredTask = switchChatAgent(task, configuredRole);
assert.equal(configuredTask.chatModel, "provider/model-a");
assert.equal(configuredTask.chatEffort, "high");
assert.equal(switchChatAgent(configuredTask, null).chatModel, "provider/model-a");
assert.equal(switchChatAgent(configuredTask, agent).chatEffort, "high");

const review: ReviewSession = { repoPath: "/repo", baseOid: "old", mode: "workingCopy", baseRef: null, compareRef: null, compareCommitOid: null, comments: [], chatMessages: [], agentThreadId: "thread", chatAgent: agent, approvedFiles: [], approvedFileSnapshots: {}, approvedSnapshotId: null };
assert.deepEqual(carryReviewChat(review, { ...review, baseOid: "new", chatAgent: null }).chatAgent, agent);
assert.equal(switchChatAgent(review, null).agentThreadId, null);
console.log("PASS: agent validation, task persistence, role changes, and review carry-over.");
