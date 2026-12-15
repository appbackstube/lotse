import { build } from "vite";
import { spawn, execFileSync } from "node:child_process";
import { createServer } from "node:http";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { once } from "node:events";

if (process.platform !== "darwin") throw new Error("Native feed checks require macOS.");
const root = fileURLToPath(new URL("../", import.meta.url));
const temporary = mkdtempSync(join(tmpdir(), "lotse-feed-native-"));
const identifier = `com.lotse.feedcheck.p${process.pid}`;
const dataDirectory = join(homedir(), "Library/Application Support", identifier);
const dataPath = join(dataDirectory, "frontend-storage.json");
if (existsSync(dataDirectory)) throw new Error("Native fixture data directory already exists.");
mkdirSync(dataDirectory, { recursive: true });
const repository = join(temporary, "repository");
mkdirSync(repository);
const git = (...args) => execFileSync("git", ["-C", repository, ...args], { stdio: "ignore" });
git("init"); git("-c", "user.name=Feed QA", "-c", "user.email=feed-qa@example.invalid", "commit", "--allow-empty", "-m", "Feed fixture");
let modelRequests = 0;
const discoveries = [];
let armed = false;
let releaseHeld;
let disabledResult = false;
const server = createServer((request, response) => {
  response.setHeader("Access-Control-Allow-Origin", "*");
  if (request.url === "/qa/arm") { armed = true; response.end("ok"); return; }
  if (request.url === "/qa/state") { response.end(releaseHeld ? "held" : "waiting"); return; }
  if (request.url === "/qa/release") { const release = releaseHeld; releaseHeld = undefined; release?.(); response.end("ok"); return; }
  if (!request.url?.startsWith("/v1/responses")) { response.writeHead(404).end(); return; }
  const chunks = [];
  request.on("data", (chunk) => chunks.push(chunk));
  request.on("end", () => {
    const body = JSON.parse(Buffer.concat(chunks).toString());
    const namespace = body.tools?.find((item) => item.type === "namespace" && item.name === "mcp__chaoticreview");
    const tool = namespace?.tools?.find((item) => item.name === "post_feed_entry");
    const alreadyCalled = body.input?.some((item) => item.type === "function_call_output");
    if (JSON.stringify(body.input).includes("Feed is disabled")) disabledResult = true;
    if (discoveries.at(-1) !== Boolean(tool)) discoveries.push(Boolean(tool));
    const hold = armed && tool;
    if (hold) armed = false;
    const output = tool && (!alreadyCalled || hold)
      ? [{ id: `fc_${modelRequests}`, type: "function_call", call_id: `call_${modelRequests}`, namespace: namespace.name, name: tool.name, arguments: JSON.stringify({ markdown: "**Native status**" }), status: "completed" }]
      : [{ id: `msg_${modelRequests}`, type: "message", role: "assistant", status: "completed", content: [{ type: "output_text", text: "Done", annotations: [] }] }];
    modelRequests++;
    const result = { id: `resp_${modelRequests}`, object: "response", created_at: 1, status: "completed", model: "gpt-5.1-codex-mini", output, usage: { input_tokens: 1, output_tokens: 1, total_tokens: 2 } };
    const events = [{ type: "response.created", response: { ...result, status: "in_progress", output: [] } }, { type: "response.output_item.added", output_index: 0, item: output[0] }, { type: "response.output_item.done", output_index: 0, item: output[0] }, { type: "response.completed", response: result }];
    const send = () => { response.writeHead(200, { "Content-Type": "text/event-stream" }); response.end(events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join("")); };
    if (hold) releaseHeld = send; else send();
  });
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
process.env.VITE_FEED_NATIVE_REPO = repository;
process.env.VITE_FEED_NATIVE_PROVIDER = `http://127.0.0.1:${server.address().port}/v1`;
process.env.VITE_FEED_NATIVE_CONTROL = `http://127.0.0.1:${server.address().port}/qa`;
let app;
try {
  const assets = join(temporary, "assets");
  await build({ build: { outDir: assets, emptyOutDir: true, rollupOptions: { input: fileURLToPath(new URL("./feed-native-ui.html", import.meta.url)) } }, logLevel: "warn" });
  const config = { identifier, productName: "Lotse Feed Check", build: { frontendDist: assets, beforeBuildCommand: "true" }, app: { security: { csp: `default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self' ipc: http://ipc.localhost http://127.0.0.1:${server.address().port}` }, windows: [{ label: "main", title: "Feed QA", url: "scripts/feed-native-ui.html", width: 1100, height: 850 }] }, bundle: { resources: [] } };
  const configPath = join(temporary, "tauri-qa.json");
  writeFileSync(configPath, JSON.stringify(config));
  const target = join(temporary, "target");
  await new Promise((resolve, reject) => {
    const child = spawn(join(root, "node_modules/.bin/tauri"), ["build", "--debug", "--bundles", "app", "--config", configPath, "--ci"], { cwd: root, stdio: "inherit", env: { ...process.env, CARGO_TARGET_DIR: target } });
    child.on("error", reject); child.on("exit", (code) => code === 0 ? resolve() : reject(new Error(`Native build exited ${code}`)));
  });
  const appPath = join(target, "debug/bundle/macos/Lotse Feed Check.app");
  execFileSync("codesign", ["--force", "--deep", "--sign", "-", appPath], { stdio: "inherit" });
  execFileSync("codesign", ["--verify", "--deep", "--strict", appPath], { stdio: "inherit" });
  for (const phase of ["initial", "restart", "deleted"]) {
    const appServer = process.env.CHAOTICREVIEW_APP_SERVER_BIN || `/Applications/Lotse.app/Contents/Resources/binaries/codex-runtime-${process.arch === "arm64" ? "aarch64" : "x86_64"}-apple-darwin/bin/codex-app-server`;
    app = spawn(join(appPath, "Contents/MacOS/chaoticreview"), [], { stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, LOTSE_FEED_NATIVE_KEY: "synthetic", CHAOTICREVIEW_APP_SERVER_BIN: appServer } });
    let log = ""; app.stdout.on("data", (data) => { log += data; }); app.stderr.on("data", (data) => { log += data; });
    const deadline = Date.now() + 120000;
    let report;
    while (Date.now() < deadline) {
      if (existsSync(dataPath)) {
        const storage = JSON.parse(readFileSync(dataPath, "utf8"));
        const raw = storage.values?.["chaoticreview.feed-native-report"];
        if (raw && JSON.parse(raw).phase === phase) { report = JSON.parse(raw); break; }
      }
      if (app.exitCode !== null) throw new Error(`Native fixture exited: ${log}`);
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
    if (!report) throw new Error(`Native fixture timed out: ${log}`);
    if (!report.passed) throw new Error(`Native fixture ${phase}: ${report.error}\n${report.stack}\n${log}`);
    if (phase === "initial" && (JSON.stringify(discoveries) !== JSON.stringify([false, true, false, true]) || !disabledResult)) throw new Error(`Unexpected tool discovery or cached-call result: ${JSON.stringify(discoveries)}, disabled=${disabledResult}`);
    console.log(`PASS: native feed ${phase}: ${report.checks.join("; ")}`);
    const exited = once(app, "exit"); app.kill(); await exited; app = undefined;
  }
} finally {
  if (app && app.exitCode === null) { const exited = once(app, "exit"); app.kill(); await exited; }
  server.closeAllConnections(); await new Promise((resolve) => server.close(resolve));
  rmSync(dataDirectory, { recursive: true, force: true });
  rmSync(temporary, { recursive: true, force: true });
}
