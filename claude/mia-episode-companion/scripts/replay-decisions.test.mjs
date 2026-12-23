// node --test claude/mia-episode-companion/scripts/replay-decisions.test.mjs
// The recorded runs of each model give today what they gave when they ran. No engine is asked. The fixture holds
// runs of 2026-12-03 to 2026-12-23: their stored answers, values and outcomes, and no word of a take, no subject
// and no name. On a host with ledgers of its own, each of their runs is replayed too.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { asRun, ledgersDir, models, replayLedgers, replayModel } from "./replay-decisions.mjs";

const skip = spawnSync("smcx", ["--version"]).status === 0 ? false : "smcx is not on PATH";
const FIXTURE = readFileSync(new URL("../decisions/fixtures/recorded-runs.jsonl", import.meta.url), "utf8").trim().split("\n").map((l) => JSON.parse(l));
const of = (model) => FIXTURE.filter((l) => l.model === model).map(({ model: _, ...line }) => line);

for (const model of new Set(FIXTURE.map((l) => l.model))) {
  test(`the recorded runs of ${model} replay to their outcomes`, { skip }, () => {
    const said = replayModel(model, of(model));
    assert.deepEqual([said.different, said.not_replayable], [[], []]);
    assert.equal(said.same, of(model).length);
  });
}

test("a line of Episode 587's prototype is a run, a ruling is not", () => {
  const proto = FIXTURE.filter((l) => l.kind === undefined);
  assert.equal(proto.length, 24, "9 of companion-next-act and 15 of open-question");
  assert.deepEqual([asRun(proto[0]).id, asRun(proto[0]).kind], [proto[0].decision_id, "decision"]);
  assert.equal(asRun({ kind: "ruling", decision_id: "x", outcome: "y" }), null);
  assert.equal(asRun({ decision_id: "x", verdict: "ready" }), null);
});

test("a run whose table no longer gives what it recorded is named", { skip }, () => {
  const [run] = of("companion-next-act").filter((l) => l.outcomes.next_act === "reply_only").slice(-1);
  const said = replayModel("companion-next-act", [{ ...run, outcomes: { ...run.outcomes, next_act: "open_session" } }]);
  assert.equal(said.same, 0);
  assert.deepEqual(said.different.map((d) => [d.id, d.recorded.next_act, d.now.next_act]), [[run.id, "open_session", "reply_only"]]);
});

const dir = ledgersDir();
const live = models().some((m) => existsSync(`${dir}/${m}.jsonl`));
test("this host's own ledgers replay", { skip: skip || (!live && "this account holds no ledger of these models") }, () => {
  for (const said of replayLedgers(dir)) assert.deepEqual([said.model, said.different], [said.model, []]);
});
