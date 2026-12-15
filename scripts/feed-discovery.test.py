"""Exercise task MCP discovery against a local synthetic model and MCP server."""

import importlib.util
import http.server
import json
import os
import queue
import tempfile
import threading
import time
from pathlib import Path

os.environ["FAKE_FEED_TEST_KEY"] = "synthetic"
spec = importlib.util.spec_from_file_location("fixture", Path(__file__).with_name("mcpOAuth.test.py"))
fixture = importlib.util.module_from_spec(spec)
spec.loader.exec_module(fixture)


class Handler(http.server.BaseHTTPRequestHandler):
    def log_message(self, *_args):
        pass

    def do_GET(self):
        self.send_response(405)
        self.end_headers()

    def do_POST(self):
        request = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        if self.path.startswith("/v1/responses"):
            self.server.model_requests.append(request)
            response = {"id": "resp_synthetic", "object": "response", "created_at": 1, "status": "completed", "model": "gpt-5.1-codex-mini", "output": [{"id": "msg_synthetic", "type": "message", "role": "assistant", "status": "completed", "content": [{"type": "output_text", "text": "ok", "annotations": []}]}], "usage": {"input_tokens": 1, "output_tokens": 1, "total_tokens": 2}}
            events = [{"type": "response.created", "response": {**response, "status": "in_progress", "output": []}}, {"type": "response.completed", "response": response}]
            data = "".join("data: " + json.dumps(event) + "\n\n" for event in events).encode()
            self.send_response(200)
            self.send_header("Content-Type", "text/event-stream")
        else:
            method = request.get("method")
            self.server.calls.append((self.path, method))
            if "id" not in request:
                self.send_response(202)
                self.end_headers()
                return
            result = {"tools": ([{"name": "synthetic_feed", "description": "Synthetic feed", "inputSchema": {"type": "object", "properties": {}}}] if self.server.enabled else [])}
            if method == "initialize":
                result = {"protocolVersion": "2025-06-18", "capabilities": {"tools": {"listChanged": False}}, "serverInfo": {"name": "test", "version": "1"}}
            data = json.dumps({"jsonrpc": "2.0", "id": request["id"], "result": result}).encode()
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)


def turn(runtime, thread_id):
    runtime.request("turn/start", {"threadId": thread_id, "input": [{"type": "text", "text": "hello", "text_elements": []}]})
    deadline = time.monotonic() + 20
    while time.monotonic() < deadline:
        try:
            message = runtime.messages.get(timeout=deadline - time.monotonic())
        except queue.Empty as error:
            raise AssertionError("Turn did not finish") from error
        if message.get("method") == "turn/completed":
            assert message["params"]["turn"]["status"] == "completed", message
            return
    raise AssertionError("Turn did not finish")


def main():
    binary = Path(os.environ.get("LOTSE_TEST_APP_SERVER", "/Applications/Lotse.app/Contents/Resources/binaries/codex-runtime-aarch64-apple-darwin/bin/codex-app-server"))
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    server.calls = []
    server.model_requests = []
    server.enabled = False
    threading.Thread(target=server.serve_forever, daemon=True).start()
    try:
        with tempfile.TemporaryDirectory(prefix="lotse-feed-discovery-") as temporary:
            runtime = fixture.Runtime(binary, Path(temporary))
            try:
                base = f"http://127.0.0.1:{server.server_port}"
                config = {"model": "gpt-5.1-codex-mini", "cwd": temporary, "approvalPolicy": "never", "sandbox": "read-only", "config": {"model_provider": "fixture", "model_providers": {"fixture": {"name": "fixture", "base_url": base + "/v1", "env_key": "FAKE_FEED_TEST_KEY", "wire_api": "responses"}}, "mcp_servers": {"chaoticreview": {"url": base + "/old", "enabled": True}}}}
                thread_id = runtime.request("thread/start", config)["thread"]["id"]
                turn(runtime, thread_id)
                assert ("/old", "tools/list") in server.calls, server.calls
                server.calls.clear()
                server.enabled = True
                runtime.request("config/mcpServer/reload", {})
                runtime.request("thread/unsubscribe", {"threadId": thread_id})
                config["config"]["mcp_servers"]["chaoticreview"]["url"] = base + "/new"
                runtime.request("thread/resume", {"threadId": thread_id, **config})
                turn(runtime, thread_id)
                assert ("/new", "tools/list") in server.calls, server.calls
                assert "synthetic_feed" in json.dumps(server.model_requests[-1]["tools"]), server.model_requests[-1]["tools"]
                history = runtime.request("thread/read", {"threadId": thread_id, "includeTurns": True})
                assert len(history["thread"]["turns"]) >= 2, history
                server.enabled = False
                server.calls.clear()
                runtime.request("thread/unsubscribe", {"threadId": thread_id})
                runtime.request("thread/resume", {"threadId": thread_id, **config})
                turn(runtime, thread_id)
                assert ("/new", "tools/list") in server.calls, server.calls
                assert "synthetic_feed" not in json.dumps(server.model_requests[-1]["tools"])
                runtime.close()
                runtime = fixture.Runtime(binary, Path(temporary))
                server.calls.clear()
                runtime.request("thread/unsubscribe", {"threadId": thread_id})
                runtime.request("thread/resume", {"threadId": thread_id, **config})
                turn(runtime, thread_id)
                assert ("/new", "tools/list") in server.calls, server.calls
                print("PASS: a persisted thread rediscovers the task MCP after unsubscribe and resume")
            finally:
                runtime.close()
    finally:
        server.shutdown()
        server.server_close()


if __name__ == "__main__":
    main()
