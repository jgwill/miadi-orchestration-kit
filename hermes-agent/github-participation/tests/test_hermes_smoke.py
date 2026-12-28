"""Opt-in smoke: real Hermes CLI, clean worker home, loopback inference fixture only."""

import json
import os
import tempfile
import threading
import unittest
from dataclasses import replace
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from test_participation import module


@unittest.skipUnless(os.environ.get("GITHUB_PARTICIPATION_HERMES_SMOKE") == "1", "requires installed Hermes CLI")
class HermesSmoke(unittest.TestCase):
    def test_worker_sends_no_tools_or_private_context_and_resumes_exact_session(self):
        calls = []

        class Provider(BaseHTTPRequestHandler):
            def log_message(self, *_):
                pass

            def do_GET(self):
                self.reply({"data": [{"id": "fixture-chat", "object": "model"}], "object": "list"})

            def do_POST(self):
                data = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
                calls.append((self.path, data))
                text = "Fixture reply: continuity confirmed."
                common = {"id": "chatcmpl-fixture", "model": "fixture-chat", "created": 1}
                if not data.get("stream"):
                    self.reply({**common, "object": "chat.completion", "choices": [
                        {"index": 0, "message": {"role": "assistant", "content": text}, "finish_reason": "stop"}]})
                    return
                chunks = [{**common, "object": "chat.completion.chunk", "choices": [
                    {"index": 0, "delta": delta, "finish_reason": stop}]}
                    for delta, stop in [({"role": "assistant", "content": text}, None), ({}, "stop")]]
                data = ("".join(f"data: {json.dumps(row)}\n\n" for row in chunks) + "data: [DONE]\n\n").encode()
                self.send_response(200)
                self.send_header("Content-Type", "text/event-stream")
                self.send_header("Content-Length", str(len(data)))
                self.end_headers()
                self.wfile.write(data)

            def reply(self, response):
                data = json.dumps(response).encode()
                self.send_response(200)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(data)))
                self.end_headers()
                self.wfile.write(data)

        core, worker = module("core"), module("worker")
        with tempfile.TemporaryDirectory() as temp, ThreadingHTTPServer(("127.0.0.1", 0), Provider) as server:
            path = Path(temp)
            (path / "SOUL.md").write_text("PRIVATE_SENTINEL_MUST_NOT_REACH_PROVIDER")
            (path / "MEMORY.md").write_text("PRIVATE_SENTINEL_MUST_NOT_REACH_PROVIDER")
            (path / "AGENTS.md").write_text("PRIVATE_SENTINEL_MUST_NOT_REACH_PROVIDER")
            (path / ".env").write_text("OPENAI_API_KEY=fixture-placeholder\n")  # disposable fixture, not a credential
            (path / ".env").chmod(0o600)
            thread = threading.Thread(target=server.serve_forever, daemon=True)
            thread.start()
            try:
                runner = worker.HermesRunner(path, "custom", "fixture-chat", lambda v: v,
                                             f"http://127.0.0.1:{server.server_port}/v1")
                source = core.Comment(5, "example/kit", 3, 100, 10, "User", "open", False,
                                      "2026-12-21T00:00:00Z", "2026-12-21T00:00:00Z", "@seat first message")
                first = runner.run(source, None)
                second = runner.run(replace(source, id=101, body="second message"), first.session)
                self.assertEqual(first.session, second.session)
                self.assertEqual(second.body, "Fixture reply: continuity confirmed.")
                turns = [body for url, body in calls if url.endswith("/chat/completions")
                         and str((body.get("messages") or [{}])[-1].get("content", "")).startswith(
                             "You are a conversational participant in this GitHub issue.")]
                self.assertTrue(any("first message" in json.dumps(turn) for turn in turns))
                self.assertTrue(any("second message" in json.dumps(turn) for turn in turns))
                for turn in turns:
                    self.assertFalse(turn.get("tools"), "effective provider request must have no tool schemas")
                self.assertNotIn("PRIVATE_SENTINEL_MUST_NOT_REACH_PROVIDER", json.dumps(calls))
                self.assertIn("first message", json.dumps(turns[-1]))
                self.assertIn("second message", json.dumps(turns[-1]))
            finally:
                server.shutdown()
                thread.join(timeout=2)
