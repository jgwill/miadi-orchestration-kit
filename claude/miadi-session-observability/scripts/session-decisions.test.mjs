// node --test claude/miadi-session-observability/scripts/session-decisions.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const SCRIPT = fileURLToPath(new URL("./session-decisions.mjs", import.meta.url));
const A = "aaaaaaaa-0000-4000-8000-00000000000a";
const sha = (text) => createHash("sha256").update(text).digest("hex");
const V1 = '{"settings":{"name":"Desk","version":"1.0.0"}}\n', V2 = '{"settings":{"name":"Desk","version":"1.1.0"}}\n';
const SCRIPT_V1 = "// the questions, first form\n", SCRIPT_V2 = "// the questions, second form\n";

/** A capture, a ledger folder and a repository whose model and script each have a past version and a present one. */
function host() {
  const dir = mkdtempSync(join(tmpdir(), "session-decisions-"));
  const root = join(dir, "root"), ledgers = join(dir, "ledgers"), repo = join(dir, "repo");
  for (const d of [join(root, A), join(root, "data"), ledgers, join(repo, "decisions")]) mkdirSync(d, { recursive: true });
  const git = (...args) => execFileSync("git", ["-C", repo, "-c", "user.name=t", "-c", "user.email=t@example.com", ...args], { encoding: "utf8" });
  git("init", "-q");
  const commit = (model, script) => {
    writeFileSync(join(repo, "decisions", "desk.dmdf.json"), model);
    writeFileSync(join(repo, "gate.mjs"), script);
    git("add", "decisions/desk.dmdf.json", "gate.mjs");
    git("commit", "-q", "-m", "a version");
    return git("rev-parse", "HEAD").trim();
  };
  const first = commit(V1, SCRIPT_V1);
  commit(V2, SCRIPT_V2);
  const binding = `${JSON.stringify({ at: "2026-12-23T00:00:00Z", event: "session.start", session_id: A, user: "someone", host: "here", name: { name: "a-seat" }, tmux: { session: "a-seat" } })}\n`;
  writeFileSync(join(root, A, "_terminal_binding.jsonl"), binding);
  writeFileSync(join(root, "data", "terminal_bindings.jsonl"), binding);
  const line = (id, sha256, at, version) => ({ at, event: "session.decision", session_id: A, agent: "claude", host: "here", user: "someone", decision: { id, ledger: join(ledgers, "desk.jsonl"), at, model: { name: "Desk", version, sha256 }, outcomes: { move: "go" } } });
  writeFileSync(join(root, A, "_decisions.jsonl"), [line("d-2", sha(V2), "2026-12-23T02:00:00Z", "1.1.0"), line("d-1", sha(V1), "2026-12-23T01:00:00Z", "1.0.0")].map((l) => JSON.stringify(l)).join("\n") + "\n");
  const run = (id, more) => JSON.stringify({ kind: "decision", id, at: "2026-12-23T03:00:00Z", ...more });
  const inA = { ran_in: { agent: "claude", session: A } };
  writeFileSync(join(ledgers, "desk.jsonl"), [
    run("d-1", { ...inA, definition: { name: "Desk", version: "1.0.0", sha256: sha(V1) }, outcomes: { move: "go" } }),
    run("d-old", { session_id: A, definition: { name: "Desk", version: "0.9.0", sha256: "f".repeat(64) }, outcomes: { move: "wait" } }),
    JSON.stringify({ kind: "ruling", id: "rul-1", decision_id: "d-1", ...inA }),
  ].join("\n") + "\n");
  writeFileSync(join(ledgers, "gate.jsonl"), `${run("g-1", { ...inA, definition: { name: "gate", version: "1", sha256: sha(SCRIPT_V1), file: "gate.mjs" }, outcomes: { verdict: "read" } })}\n`);
  const cli = (...args) => {
    const r = spawnSync(process.execPath, [SCRIPT, ...args], { encoding: "utf8", env: { PATH: process.env.PATH, HOME: dir, CLAUDE_SESSIONDATA_ROOT: root, MIADI_DECISIONS_DIR: ledgers, MIADI_DECISION_REPOS: repo } });
    return { code: r.status, out: r.stdout, err: r.stderr };
  };
  return { repo, ledgers, first, cli };
}

test("from a session: each decision once, oldest first, with its model at the version that decided", () => {
  const h = host();
  const { decisions, name, address } = JSON.parse(h.cli("list", A, "--json").out);
  assert.deepEqual([name, address], ["a-seat", "miadi-tmux://someone@here:a-seat"]);
  assert.deepEqual(decisions.map((d) => [d.id, d.captured]), [["d-1", true], ["d-2", true], ["g-1", false]]);
  const at = Object.fromEntries(decisions.map((d) => [d.id, d.model_at]));
  assert.deepEqual(at["d-2"], { path: join(h.repo, "decisions", "desk.dmdf.json") }, "the file as it is now");
  assert.deepEqual(at["d-1"], { repo: h.repo, commit: h.first, path: "decisions/desk.dmdf.json" }, "the commit that holds the version, since the file changed");
  assert.deepEqual(at["g-1"], { repo: h.repo, commit: h.first, path: "gate.mjs" }, "a script that holds its questions, found the same way");
  // The past version the answer names is the one the decision pinned.
  assert.equal(sha(execFileSync("git", ["-C", h.repo, "show", `${at["d-1"].commit}:${at["d-1"].path}`])), decisions[0].model.sha256);

  const text = h.cli("list", "a-seat").out;
  assert.match(text, /^session aaaaaaaa-.* · a-seat · miadi-tmux:\/\/someone@here:a-seat\n3 decision\(s\)\n/);
  assert.match(text, /2026-12-23 01:00Z {2}Desk 1\.0\.0 \(sha256 [0-9a-f]{12}\) {2}move: go\n/);
  assert.match(text, /g-1 in .*gate\.jsonl \(in the ledger, not in the capture yet\)/);
});

test("from a decision: its session, its model, and the command that replays it", () => {
  const h = host();
  const past = h.cli("of", "d-1");
  assert.equal(past.code, 0, past.err);
  assert.match(past.out, new RegExp(`session ${A} · a-seat · miadi-tmux://someone@here:a-seat`));
  assert.match(past.out, new RegExp(`replay git -C .* show ${h.first.slice(0, 10)}:decisions/desk\\.dmdf\\.json > /tmp/desk\\.dmdf\\.json && smcx --doc /tmp/desk\\.dmdf\\.json decide --replay d-1 --ledger`));
  assert.match(h.cli("of", "d-2").out, /replay smcx --doc .*desk\.dmdf\.json decide --replay d-2 --ledger/);
  assert.doesNotMatch(h.cli("of", "g-1").out, /^replay/m, "a script's decision has no document to replay");

  // A line written before the runner named its session stays without one, and says so.
  const old = h.cli("of", "d-old").out;
  assert.match(old, /session: its line names none/);
  assert.match(old, /no repository read here holds sha256 f{64}/);
  const none = h.cli("of", "nothing");
  assert.deepEqual([none.code, none.out], [1, "no capture on this host and no ledger of this account holds decision nothing\n"]);
  assert.equal(h.cli("list").code, 2);
});
