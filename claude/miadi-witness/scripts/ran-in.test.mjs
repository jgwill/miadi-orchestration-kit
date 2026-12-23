// node --test claude/miadi-witness/scripts/ran-in.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { makeRecord as chooseWorker } from "./choose-worker.mjs";
import { definedBy, ranIn } from "./ran-in.mjs";

const at = (path) => fileURLToPath(new URL(path, import.meta.url));

test("the session the environment names, the nearest agent's when it names two, and nothing outside a session", () => {
  const nobody = () => null;
  assert.deepEqual(ranIn({}, nobody), {});
  assert.deepEqual(ranIn({ CLAUDE_CODE_SESSION_ID: "a-1" }, nobody), { ran_in: { agent: "claude", session: "a-1" } });
  assert.deepEqual(ranIn({ CODEX_THREAD_ID: "b-2" }, nobody), { ran_in: { agent: "codex", session: "b-2" } });
  assert.deepEqual(ranIn({ PI_SESSION_ID: "c-3" }, nobody), { ran_in: { agent: "pi", session: "c-3" } });
  assert.deepEqual(ranIn({ CLAUDE_CODE_SESSION_ID: "../a" }, nobody), {});
  const both = { CLAUDE_CODE_SESSION_ID: "a-1", CODEX_THREAD_ID: "b-2" };
  assert.deepEqual(ranIn(both, () => "codex"), { ran_in: { agent: "codex", session: "b-2" } });
  assert.deepEqual(ranIn(both, nobody), {}, "which one ran it cannot be told, so none is named");
});

test("the version that decided is the sha256 of the file that holds its questions", () => {
  const file = at("./choose-worker.mjs");
  const sha256 = createHash("sha256").update(readFileSync(file)).digest("hex");
  assert.deepEqual(definedBy(file, { name: "x", version: "1", file: "a/b.mjs" }), { definition: { name: "x", version: "1", sha256, file: "a/b.mjs" } });
  assert.deepEqual(definedBy("/nonexistent", { name: "x" }), { definition: { name: "x", version: null, sha256: null } });
  const line = chooseWorker({ result: { answers: {} }, task: "t", facts: "f", request: { questions: { worker: { criteria: {} } }, state: {} } });
  assert.deepEqual([line.definition.name, line.definition.sha256, line.definition.file], ["worker-choice", sha256, "claude/miadi-witness/scripts/choose-worker.mjs"]);
  assert.deepEqual(line.outcomes, { worker: line.worker });
});

test("each plugin that writes a ledger holds the same text", () => {
  const own = readFileSync(at("./ran-in.mjs"), "utf8");
  for (const copy of ["../../mia-episode-companion/scripts/ran-in.mjs", "../../miadi-deepdiver/scripts/ran-in.mjs", "../../../skills/proposal-visualization/scoring/ran-in.mjs"]) {
    if (existsSync(at(copy))) assert.equal(readFileSync(at(copy), "utf8"), own, copy);
  }
});
