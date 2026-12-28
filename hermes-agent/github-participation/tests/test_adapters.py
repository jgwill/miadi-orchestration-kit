import argparse
import json
import tempfile
import unittest
from pathlib import Path

from test_participation import module


class AdapterTests(unittest.TestCase):
    def test_plugin_registers_only_the_operator_cli_and_skill(self):
        plugin = __import__("github-participation")

        class Context:
            def register_skill(self, name, path):
                self.skill = (name, path.is_file())

            def register_cli_command(self, name, help, setup_fn, handler_fn):
                self.parser = argparse.ArgumentParser(prog=name, description=help)
                setup_fn(self.parser)
                self.handler = handler_fn

        ctx = Context()
        plugin.register(ctx)
        self.assertEqual(ctx.skill, ("github-participation-operator", True))
        self.assertEqual(ctx.parser.parse_args(["status"]).operation, "status")
        self.assertFalse(ctx.parser.parse_args(["once", "example"]).apply)

    def test_policy_reloads_exact_repository_scope_and_fails_closed(self):
        core = module("core")
        config = module("config")
        with tempfile.TemporaryDirectory() as root:
            path = Path(root) / "policy.json"
            path.write_text(json.dumps({"enabled": True, "agent_id": 20, "agent_login": "seat",
                                        "activated_at": "2026-12-20T00:00:00Z",
                                        "repositories": {"Example/Kit": {"id": 5, "activated_at": "2026-12-21T00:00:00Z"}},
                                        "participants": {"10": ["example/kit"]}}))
            path.chmod(0o600)
            path.with_name("repositories.txt").touch(mode=0o600)
            repos = path.with_name("repositories.txt")
            repos.write_text("# Enabled by the operator\nexample/kit\n")
            self.assertEqual(config.load(path).repositories, {"example/kit": 5})
            repos.write_text("")
            self.assertEqual(config.load(path).repositories, {})
            repos.write_text("example/*\n")
            with self.assertRaises(core.BoundaryError):
                config.load(path)
            repos.unlink()
            with self.assertRaises(core.BoundaryError):
                config.load(path)

    def test_terminal_result_not_initialization_or_delta_is_authoritative(self):
        core = module("core")
        worker = module("worker")
        init = '{"type":"system","session_id":"not-the-session"}\n{"type":"text","text":"partial"}\n'
        result = '{"type":"result","session_id":"exact","text":"complete","exit_code":0}\n'
        self.assertEqual(worker.parse_result(init + result, 0, "exact"), core.Turn("exact", "complete"))
        for data, code, session in ((init, 0, None), (result + result, 0, None), (result, 2, None),
                                    (result, 0, "other"), (result.replace('"exit_code":0', '"exit_code":1'), 0, None),
                                    ('{"type":"tool_use"}\n' + result, 0, None)):
            with self.subTest(data=data, code=code, session=session), self.assertRaises(core.BoundaryError):
                worker.parse_result(data, code, session)

    def github(self):
        core = module("core")
        github = module("github")
        pointer = core.Pointer.parse("https://github.com/example/kit/issues/3#issuecomment-100")
        policy = core.Policy(True, 20, "seat", core.instant("2026-12-20T00:00:00Z"),
                             {"example/kit": 5}, {10: {"example/kit"}})
        issue = {"number": 3, "id": 33, "html_url": pointer.url.split("#")[0], "repository_url": "https://api.github.com/repos/example/kit",
                 "state": "open", "title": "Issue", "body": "Issue prose"}
        comment = {"id": 100, "issue_url": "https://api.github.com/repos/example/kit/issues/3", "html_url": pointer.url,
                   "user": {"id": 10, "type": "User"}, "created_at": "2026-12-21T00:00:00Z",
                   "updated_at": "2026-12-21T00:00:00Z", "body": "@seat Hi"}
        reads = {"/repos/example/kit": {"id": 5, "full_name": "example/kit", "visibility": "public", "private": False},
                 "/repos/example/kit/issues/3": issue, "/repos/example/kit/issues/comments/100": comment}
        writes = {**reads, "/user": {"id": 20, "login": "seat", "type": "User"}}
        return github.GitHub(lambda path, **_: (reads[path], {}), lambda path, **_: (writes[path], {})), pointer, policy, reads, writes

    def test_github_source_rejects_wrong_issue_and_private_destination(self):
        core = module("core")
        api, pointer, policy, reads, _ = self.github()
        self.assertEqual(api.fetch(pointer, policy).id, 100)
        comment = reads["/repos/example/kit/issues/comments/100"]
        for issue_url, private in (("https://api.github.com/repos/example/kit/issues/4", False), (comment["issue_url"], True)):
            comment["issue_url"] = issue_url
            reads["/repos/example/kit"]["private"] = private
            with self.assertRaises(core.BoundaryError):
                api.fetch(pointer, policy)

    def test_native_writer_identity_is_independent_of_read_access(self):
        core = module("core")
        api, pointer, policy, _, writes = self.github()
        source = api.fetch(pointer, policy)
        api.check_writer(source, policy)
        writes["/user"]["id"] = 91
        with self.assertRaises(core.BoundaryError):
            api.check_writer(source, policy)
