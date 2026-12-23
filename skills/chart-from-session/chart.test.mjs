// node --test skills/chart-from-session/chart.test.mjs
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { SCHEMA, check, copied, facts, listItems, main, render, skeleton, unresolved } from "./chart.mjs";

const BRIEF = "Please make the readme of the parser package understandable for somebody who has never seen our repositories. Read docs/brief.md first.";
const view = () => ({
  session_id: "s1", agents: ["claude"], window: { first_at: "2026-12-23T10:00:00.000Z", last_at: "2026-12-23T11:00:00.000Z" },
  entries: [
    { kind: "prompt", ref: "P1", at: "2026-12-23T10:00:00.000Z", text: BRIEF, chars: BRIEF.length, clipped: false, prompt_id: "p-1", turn_id: null },
    { kind: "todo", list: "tasks", step: 1, changes: [{ kind: "added", id: "1", text: "Read" }] },
    { kind: "todo", list: "tasks", step: 2, changes: [{ kind: "status", id: "1", text: "Read" }] },
    { kind: "file", files: [{ path: "/w/packages/parser/README.md", writes: 1, kinds: ["changed"] }] },
    { kind: "commit", sha: "abcdef1234567", subject: "readme" },
    { kind: "steering", ref: "S1", at: "2026-12-23T10:50:00.000Z", text: "thanks", chars: 6, clipped: false, prompt_id: "p-2", turn_id: null }
  ],
  lists: [{ list: "tasks", harness: "claude", calls: 2, items: [{ id: "1", text: "Read the readme", status: "completed" }, { id: "2", text: "Rewrite it", status: "completed" }], deleted: [{ id: "3", text: "Publish", from: "pending", step: 2, at: null }], returns: [{ kind: "reopened", id: "1", text: "Read the readme", step: 2, at: null }] }],
  left_out: { by_limit: {}, by_filter: {} }
});
const chart = () => ({
  schema: SCHEMA, session: "s1", written_by: "a test", written_at: "2026-12-23T12:00:00.000Z", mode: { outcome: "restructure", decision_id: "sm-1" },
  charts: [{
    id: "C1", level_of: null,
    desired: { text: "An outside reader can use the parser from its readme alone.", from: ["P1", "brief:docs/brief.md"] },
    reality: [{ text: "The readme was changed and committed.", from: ["commit:abcdef1", "file:packages/parser/README.md"] }, { text: "It is on the main branch.", from: ["checked:git log origin/main"], checked_at: "2026-12-23T12:00:00Z" }],
    steps: [{ id: "C1.1", text: "Know what it says today.", status: "completed", from: ["item:tasks/1"] }, { id: "C1.2", text: "Write it for that reader.", status: "completed", from: ["item:tasks/2"] }, { id: "C1.3", text: "Release it.", status: "deleted", from: ["left:tasks/1"] }],
    went_back: [{ text: "The reading was taken up again after it was closed.", from: ["todo:tasks#2"] }]
  }],
  words_apart: [{ ref: "S1", why: "It asks for nothing." }], not_found: ["Who the outside reader is."]
});

test("a chart whose sources are in the record passes, and its page holds no typed text", () => {
  assert.deepEqual(check(chart(), view()), []);
  const page = render(chart(), view());
  assert.ok(!page.includes("never seen our repositories"));
  assert.match(page, /\[x\] \*\*C1\.1\*\* Know what it says today\. \(`item:tasks\/1`\)/);
  assert.match(page, /deleted: \*\*C1\.3\*\*/);
  assert.match(page, /checked 2026-12-23 12:00: git log origin\/main/);
  assert.match(page, /P1: opening prompt, 2026-12-23 10:00, \d+ characters, `p-1`/);
  assert.match(page, /## The list it was rebuilt from[\s\S]*1\. \[x\] Read the readme[\s\S]*deleted at call 2: Publish/);
});

test("the counts of the mode: open items, and what was typed after the list last changed", () => {
  assert.deepEqual(facts(view()), { items: 2, open_items: 0, words_after_last_change: 1, after: ["S1"] });
  const none = view(); none.lists = []; none.entries = none.entries.filter((e) => e.kind !== "todo");
  assert.deepEqual(facts(none), { items: 0, open_items: 0, words_after_last_change: 0, after: [] });
});

test("words copied from a prompt are found anywhere in the chart, and a path is not a copy", () => {
  const c = chart();
  c.charts[0].steps[1].text = "Make the README of the parser package understandable, for somebody new.";
  assert.deepEqual(check(c, view()), [`C1.2: repeats 8 words in a row of P1; give the substance in other words`]);
  assert.equal(copied("the readme of the parser package", view()), null);
  assert.equal(copied("packages/parser/README.md docs/brief.md", view()), null);
  const v = view(); v.lists[0].items[1].text = BRIEF;
  assert.match(render(chart(), v), /its wording repeats P1, so it is not copied here/);
});

test("a source the record does not hold is named", () => {
  assert.equal(unresolved("P1", view()), null);
  for (const ref of ["S9", "commit:1234567", "commit:abc", "file:src/none.ts", "item:tasks/9", "todo:tasks#9", "brief:docs/other.md", "issue:4"]) assert.ok(unresolved(ref, view()), ref);
  const c = chart(); c.charts[0].reality[0].from = ["commit:1234567"]; delete c.charts[0].reality[1].checked_at;
  assert.deepEqual(check(c, view()), ["C1 reality 1: commit:1234567: the session made no such commit", "C1 reality 2: checked:git log origin/main has no checked_at"]);
});

test("an hour nobody has reached yet is refused", () => {
  const now = Date.parse("2026-12-23T12:30:00Z");
  const c = chart(); c.written_at = "2026-12-23T13:00:00Z"; c.charts[0].reality[1].checked_at = "2026-12-23T12:45:00Z";
  assert.deepEqual(check(c, view(), now), ["chart: written_at is later than now", "C1 reality 2: checked:git log origin/main was checked later than now"]);
  assert.deepEqual(check(chart(), view(), now), []);
});

test("nothing of the list or of the person is dropped in silence", () => {
  const c = chart(); c.charts[0].steps.splice(2, 1); c.charts[0].went_back = []; c.words_apart = [];
  assert.deepEqual(check(c, view()), ["left:tasks/1: is in the list and in no step", "todo:tasks#2: an item was reopened here and the chart does not say so", "S1: was typed and the chart neither cites it nor sets it apart with a reason"]);
  const d = chart(); d.charts[0].steps[1].status = "open"; d.charts[0].desired = null;
  assert.deepEqual(check(d, view()), ["C1 desired: is absent and desired_not_found does not say so", "C1.2: is open, and in the list item:tasks/2 is completed", "P1: was typed and the chart neither cites it nor sets it apart with a reason"]);
});

test("a level opens a step, and a view with entries left out is refused", () => {
  const c = chart(); c.charts.push({ id: "C2", level_of: "C1.2", desired: { text: "The examples run.", from: ["item:tasks/2"] }, reality: [{ text: "One was changed.", from: ["file:README.md"] }], steps: [], went_back: [] });
  assert.deepEqual(check(c, view()), []);
  assert.match(render(c, view()), /Write it for that reader\. .* Opens into C2\./);
  c.charts[1].level_of = "C9.9";
  assert.deepEqual(check(c, view()), ["C2: opens C9.9, which is no step"]);
  const v = view(); v.left_out.by_limit = { file: 3 };
  assert.match(check(chart(), v)[0], /entries are left out/);
});

test("an item that left its list once completed is a completed step", () => {
  const v = view(); v.lists[0].deleted[0].from = "completed";
  assert.deepEqual(check(chart(), v), ["C1.3: is deleted, and in the list left:tasks/1 is completed"]);
  const c = chart(); c.charts[0].steps[2].status = "completed";
  assert.deepEqual(check(c, v), []);
  assert.match(render(c, v), /- \[x\] completed, then left the list at call 2: Publish/);
});

test("the skeleton places every item, and is not a chart until it is written", () => {
  const s = skeleton(view(), { outcome: "restructure", decision_id: "sm-1" });
  assert.deepEqual(s.charts[0].steps.map((x) => [x.from[0], x.status]), listItems(view()).map((i) => [i.ref, i.status]));
  assert.ok(check(s, view()).length > 0);
});

test("read keeps the view for this account alone, and decides the mode", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "chart-"));
  const fake = (name, body) => { const p = join(dir, name); writeFileSync(p, "#!/usr/bin/env node\n" + body, { mode: 0o755 }); return p; };
  const env = {
    PATH: process.env.PATH, HOME: dir, USER: "t", MIADI_CHARTS_DIR: join(dir, "charts"),
    MIADI_HOOKS_INTERPRET: fake("mhi", `console.log(process.argv.includes("--json") ? ${JSON.stringify(JSON.stringify(view()))} : "the page")`),
    MIADI_SMCX: fake("smcx", `const a=process.argv; if (!a.includes("open_items=0") || !a.includes("words_after_last_change=1")) process.exit(3); console.log(JSON.stringify({ run: { results: [{ decision: "mode", outcome: "restructure" }] }, line: { id: "sm-9" } }))`)
  };
  const out = []; const err = [];
  assert.equal(main(["read", "s1", "--by", "t"], env, (l) => out.push(l), (l) => err.push(l)), 0, err.join("\n"));
  assert.match(out.join("\n"), /the page[\s\S]*Mode: restructure \(sm-9\).*typed since: S1/);
  assert.equal(statSync(join(dir, "charts/s1/view.json")).mode & 0o777, 0o600);
  const file = join(dir, "c.json"); writeFileSync(file, JSON.stringify(chart()));
  assert.equal(main(["render", file, "--out", join(dir, "c.md")], env, () => {}, (l) => err.push(l)), 0, err.join("\n"));
  assert.match(readFileSync(join(dir, "c.md"), "utf8"), /^# The chart of session s1/);
  assert.equal(main(["check"], env, () => {}, () => {}), 2);
});

const smcx = process.env.MIADI_SMCX;
test("the model gives #250's rule, with no engine", { skip: !smcx && "MIADI_SMCX is not set" }, async () => {
  const { spawnSync } = await import("node:child_process");
  const doc = new URL("./session-mode.dmdf.json", import.meta.url).pathname;
  const env = { ...process.env }; delete env.JEV_AI_API_KEY;
  for (const [items, open, after, want] of [[0, 0, 0, "no_list"], [4, 1, 0, "restructure"], [4, 0, 2, "restructure"], [4, 0, 0, "finish_and_revise"]]) {
    const r = spawnSync(smcx, ["--doc", doc, "decide", `items=${items}`, `open_items=${open}`, `words_after_last_change=${after}`, "--by", "test", "--subject", "test", "--ledger", join(mkdtempSync(join(tmpdir(), "mode-")), "l.jsonl"), "--json"], { encoding: "utf8", env });
    assert.equal(JSON.parse(r.stdout).run.results[0].outcome, want, r.stderr);
  }
});
