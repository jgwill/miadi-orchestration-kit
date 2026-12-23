// node --test claude/mia-episode-companion/scripts/who-does-the-job.test.mjs
// A session that wrote a job's brief to hand it away is read by the engine as holding the job: 0.9 twice on
// 2026-12-14 (jgwill/miadi-orchestration-kit#189, F1). The two cases are written again from that comment, since the
// runs and their inputs are on another host, and Jev answered them once on 2026-12-23. No engine is asked here.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const skip = spawnSync("smcx", ["--version"]).status === 0 ? false : "smcx is not on PATH";
const DOC = fileURLToPath(new URL("../decisions/who-does-the-job.dmdf.json", import.meta.url));
const CASES = JSON.parse(readFileSync(new URL("../decisions/fixtures/who-does-the-job.cases.json", import.meta.url), "utf8"));
const dir = mkdtempSync(join(tmpdir(), "who-does-"));

function whoDoes(c, holder_released) {
  const answers = join(dir, `${c.id}.json`);
  writeFileSync(answers, JSON.stringify({ answers: c.answers, model: c.model }));
  const r = spawnSync("smcx", ["--doc", DOC, "decide", `job=${c.job}`, `delegate=${c.delegate}`, `situation=${c.situation}`, `holder_released=${holder_released}`,
    "--answers", answers, "--ledger", join(dir, "ledger.jsonl"), "--by", "test", "--json"], { encoding: "utf8" });
  return JSON.parse(r.stdout).line.outcomes.who_does;
}

for (const c of CASES) {
  test(`${c.id}: ${c.ruled}`, { skip }, () => {
    assert.ok(c.answers.lane_holds.noul >= 0.7, "the engine reads the session as holding the job");
    assert.equal(whoDoes(c, c.holder_released), c.ruled);
    assert.equal(whoDoes(c, "no"), "running_session", "without a release, the session that holds it keeps it");
    assert.equal(whoDoes(c, "perhaps"), "running_session", "only yes is a release");
  });
}
