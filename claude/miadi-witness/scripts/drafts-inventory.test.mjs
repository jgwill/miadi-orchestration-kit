import { test } from "node:test";
import assert from "node:assert/strict";
import { draftRecord, evolutionOf, launchedFromScreen, paneSession, relatedOf, verdictOf } from "./drafts-inventory.mjs";

const versioned = {
  occurred_at: "2026-11-30T10:00:00Z",
  event_type: "tide.draft.versioned",
  payload: { pane: "mctgo-2611300553:0.0", chars: 1550, lines: 7, version: 2, reason: "out of view", text: "the words of the draft" },
};

test("the evolution keeps lengths, versions and states, never the words", () => {
  const ev = evolutionOf([versioned, { occurred_at: "2026-11-30T09:00:00Z", event_type: "tide.draft.opened", payload: { chars: 10 } }]);
  assert.deepEqual(ev.map((e) => e.state), ["opened", "versioned"]);
  assert.equal(ev[1].version, 2);
  assert.equal(ev[1].chars, 1550);
  assert.ok(!JSON.stringify(ev).includes("the words"));
});

test("a draft record joins the session it started and carries no text", () => {
  const r = draftRecord({
    id: "df1b7462220a", kind: "mctgo", state: "started", pane: "mctgo-2612010536-x:0.0", team: "T8",
    target_session: "t8-x-2612010536", started_session: "t8-x-2612010536", started_session_id: "077f7eea-c3c9-4095-a18f-d11cfa237278",
    labels: { paths: ["app/tide"], addresses: ["miadi-chronicle://548", "miadi-chronicle:019"], issues: ["jgwill/Miadi#691"], text: "never" },
    text: "never", opened_at: "2026-12-01T10:36:00Z",
  }, [versioned]);
  assert.equal(r.became, "077f7eea-c3c9-4095-a18f-d11cfa237278.json");
  assert.equal(r.tmux_session, "mctgo-2612010536-x");
  assert.deepEqual(r.related, { episodes: ["miadi-chronicle://548", "miadi-chronicle://19"], issues: ["jgwill/Miadi#691"] });
  assert.ok(!JSON.stringify(r).includes("never"));
  assert.ok(!JSON.stringify(r).includes("the words"));
});

test("the sessions mct new started are read from its Attach lines", () => {
  const screen = "x\nAttach: tmux attach -t t8-bug-teaching-can-be-asked-2611181122\n$ mctgo T8 y\nAttach: tmux attach -t t8-bug-teaching-can-be-asked-2611181122\n";
  assert.deepEqual(launchedFromScreen(screen), ["t8-bug-teaching-can-be-asked-2611181122"]);
  assert.deepEqual(launchedFromScreen("mctgo T9 t9-x \"<prompt>\" ^C"), []);
});

test("a drafting session may be closed only when it holds nothing unsent and what it started has ended", () => {
  assert.equal(verdictOf({ open: ["a"], launched: [{ state: "ended" }] }), "holds-unsent");
  assert.equal(verdictOf({ open: [], launched: [] }), "no-launch");
  assert.equal(verdictOf({ open: [], launched: [{ state: "ended" }, { state: "running" }] }), "launched-running");
  assert.equal(verdictOf({ open: [], launched: [{ state: "ended" }] }), "launched-ended");
});

test("a pane address gives its tmux session", () => {
  assert.equal(paneSession("mctgo-2611181122:0.0"), "mctgo-2611181122");
  assert.equal(paneSession(null), null);
  assert.deepEqual(relatedOf({}), { episodes: [], issues: [] });
});
