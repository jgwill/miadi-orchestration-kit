import importlib
import sys
import tempfile
import unittest
from dataclasses import replace
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))


def module(name):
    return importlib.import_module(f"github-participation.{name}")


class ParticipationTests(unittest.TestCase):
    def setUp(self):
        self.home = tempfile.TemporaryDirectory()
        self.addCleanup(self.home.cleanup)
        self.state = Path(self.home.name)

    def flow(self):
        core = module("core")
        self.policy = core.Policy(True, 20, "seat", core.instant("2026-12-20T00:00:00Z"),
                                  {"example/kit": 5}, {10: {"example/kit"}})
        self.source = core.Comment(5, "example/kit", 3, 100, 10, "User", "open", False,
                                   "2026-12-21T00:00:00Z", "2026-12-21T00:00:00Z", "@seat Hi")
        self.calls = []
        self.posts = []
        self.response_lost = False
        self.run_hook = lambda: None
        self.readback_hook = lambda post: post

        def run(source, session):
            self.calls.append(session)
            self.run_hook()
            return core.Turn(session or "session-a", "Hello from the issue session.")

        def publish(source, body):
            self.posts.append(core.Reply(len(self.posts) + 200, 20, body))
            if self.response_lost:
                raise core.BoundaryError("network unavailable")
            return self.posts[-1].id

        return core.Engine(self.state, lambda: self.policy, lambda pointer, policy: self.source,
                           run, lambda source, policy: None, publish,
                           lambda source, reply_id: self.readback_hook(self.posts[reply_id - 200]),
                           lambda source: iter(self.posts), lambda text: text, lambda: False)

    def test_invited_comment_then_unmentioned_followup_resumes_after_restart(self):
        engine = self.flow()
        core = module("core")
        pointer = core.Pointer("example/kit", 3, 100)
        self.assertEqual(engine.handle(pointer, apply=True)["status"], "complete")
        self.assertEqual(engine.handle(pointer, apply=True)["status"], "complete")
        self.source = replace(self.source, id=101, body="Follow-up")
        self.assertEqual(replace(engine).handle(replace(pointer, comment=101), apply=True)["status"], "complete")
        self.assertEqual(self.calls, [None, "session-a"])
        self.assertEqual(len(self.posts), 2)

    def test_preview_never_creates_runtime_state_or_runs_a_turn(self):
        engine = self.flow()
        core = module("core")
        self.assertEqual(engine.handle(core.Pointer("example/kit", 3, 100))["status"], "eligible")
        self.assertEqual(list(self.state.iterdir()), [])
        self.assertEqual(self.calls, [])

    def test_second_apply_cannot_take_worker_ownership(self):
        engine = self.flow()
        core = module("core")
        pointer = core.Pointer("example/kit", 3, 100)

        def contend():
            with self.assertRaises(BlockingIOError):
                replace(engine).handle(pointer, apply=True)

        self.run_hook = contend
        self.assertEqual(engine.handle(pointer, apply=True)["status"], "complete")
        self.assertEqual(self.calls, [None])

    def test_wrong_author_with_matching_marker_blocks_new_publication(self):
        engine = self.flow()
        core = module("core")
        self.posts.append(core.Reply(200, 10, "<!-- github-participation:20:5:3:100 -->"))
        self.assertEqual(engine.handle(core.Pointer("example/kit", 3, 100), apply=True)["status"], "held")
        self.assertEqual(len(self.posts), 1)

    def test_only_unquoted_direct_mentions_activate_a_new_issue(self):
        engine = self.flow()
        core = module("core")
        for body in ("```\n@seat\n```", "> @seat", "`@seat`", "example@seat.com", "@seat-other",
                     "[@seat](https://example.org)", "<!--\n@seat\n-->", r"\@seat", "    @seat",
                     "&#64;seat", "&#x40;seat", "&commat;seat", "@se&#97;t"):
            with self.subTest(body=body):
                self.source = replace(self.source, body=body)
                self.assertEqual(engine.handle(core.Pointer("example/kit", 3, 100))["status"], "denied")
        self.assertEqual(self.calls, [])

    def test_unapproved_self_bot_closed_pr_and_stale_fail_before_generation(self):
        engine = self.flow()
        core = module("core")
        original = self.source
        for fields in ({"actor": 999}, {"actor": 20}, {"actor_type": "Bot"}, {"state": "closed"},
                       {"pull_request": True}, {"repo_id": 6}, {"created": "2026-12-19T00:00:00Z"},
                       {"id": 123}):
            with self.subTest(fields=fields):
                self.source = replace(original, **fields)
                self.assertEqual(engine.handle(core.Pointer("example/kit", 3, 100))["status"], "denied")
        self.assertEqual(self.calls, [])

    def test_edit_or_revocation_during_generation_cannot_publish(self):
        for change in ("edit", "revoke"):
            with self.subTest(change=change):
                engine = replace(self.flow(), directory=self.state / change)
                core = module("core")
                if change == "edit":
                    self.run_hook = lambda: setattr(self, "source", replace(self.source, body="@seat changed"))
                else:
                    self.run_hook = lambda: setattr(self, "policy", replace(self.policy, grants={}))
                self.assertEqual(engine.handle(core.Pointer("example/kit", 3, 100), apply=True)["status"], "cancelled")
                self.assertEqual(self.posts, [])

    def test_uncertain_post_reconciles_by_exact_readback_without_resend(self):
        engine = self.flow()
        core = module("core")
        pointer = core.Pointer("example/kit", 3, 100)
        self.response_lost = True
        first = engine.handle(pointer, apply=True)
        self.assertEqual(first["status"], "publication_unknown")
        self.assertEqual(replace(engine).handle(pointer, apply=True)["status"], "publication_unknown")
        self.assertEqual(replace(engine).reconcile(pointer)["status"], "complete")
        self.assertEqual(self.calls, [None])
        self.assertEqual(len(self.posts), 1)

    def test_followup_cannot_generate_while_prior_publication_unresolved(self):
        engine = self.flow()
        core = module("core")
        self.response_lost = True
        engine.handle(core.Pointer("example/kit", 3, 100), apply=True)
        self.source = replace(self.source, id=101, body="@seat another comment")
        self.assertEqual(engine.handle(core.Pointer("example/kit", 3, 101), apply=True)["status"], "held")
        self.assertEqual(self.calls, [None])

    def test_emergency_pause_during_generation_prevents_post(self):
        engine = self.flow()
        core = module("core")
        paused = []
        self.run_hook = lambda: paused.append(True)
        result = replace(engine, paused=lambda: bool(paused)).handle(core.Pointer("example/kit", 3, 100), apply=True)
        self.assertEqual(result["status"], "cancelled")
        self.assertEqual(self.posts, [])

    def test_old_comment_does_not_gain_authority_after_engagement(self):
        engine = self.flow()
        core = module("core")
        engine.handle(core.Pointer("example/kit", 3, 100), apply=True)
        self.source = replace(self.source, id=99, body="@seat An older invitation")
        self.assertEqual(engine.handle(core.Pointer("example/kit", 3, 99), apply=True)["status"], "denied")
        self.assertEqual(self.calls, [None])

    def test_wrong_readback_stays_uncertain_and_never_reposts(self):
        engine = self.flow()
        core = module("core")
        pointer = core.Pointer("example/kit", 3, 100)
        self.readback_hook = lambda post: replace(post, actor=90)
        self.assertEqual(engine.handle(pointer, apply=True)["status"], "publication_unknown")
        self.assertEqual(engine.reconcile(pointer)["status"], "publication_unknown")
        self.assertEqual(len(self.posts), 1)

    def test_uncertain_generation_is_not_retried_or_replaced(self):
        engine = self.flow()
        core = module("core")
        pointer = core.Pointer("example/kit", 3, 100)

        def interrupt():
            raise core.BoundaryError("runner timed out")

        self.run_hook = interrupt
        self.assertEqual(engine.handle(pointer, apply=True)["status"], "generation_unknown")
        self.assertEqual(engine.handle(pointer, apply=True)["status"], "generation_unknown")
        self.assertEqual(self.calls, [None])
        self.assertEqual(self.posts, [])
