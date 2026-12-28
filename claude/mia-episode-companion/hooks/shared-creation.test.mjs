// node --test hooks/shared-creation.test.mjs. Every name and word is invented; Miadi is a table of this file.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import { asksPermission } from "../scripts/shared-creation.mjs";
import { hook, rule } from "./shared-creation.mjs";

const SCRIPT = fileURLToPath(new URL("./shared-creation.sh", import.meta.url));
const RIVER = "302cc0f1-d313-461e-878f-ca67ee592513", ROOT = "402cc0f1-d313-461e-878f-ca67ee592514";
const base = mkdtempSync(join(tmpdir(), "mia-shared-creation-"));
after(() => rmSync(base, { recursive: true, force: true }));
const EPISODE = join(base, "2026-12-25-episode-908-fixture");
const TALK = join(EPISODE, "ceremonies", RIVER, "companion", "2612251335-mia");
mkdirSync(TALK, { recursive: true });
mkdirSync(join(EPISODE, "ceremonies", ROOT), { recursive: true });
writeFileSync(join(EPISODE, "episode.yaml"), "episode: 908\n");
writeFileSync(join(TALK, "conversation.json"), JSON.stringify({ schema: "miadi.companion-conversation.v1", id: "2612251335-mia", companion: "mia", people: [{ name: "Ada" }, { name: "Grace" }], room: { ceremony: RIVER } }));

const env = { MIADI_ACCOUNT_TOKEN: "made-up", MIADI_API_URL: "https://miadi.example" };
/** Miadi, where the people of `holds` have accepted, and everybody else has not. */
const miadi = (holds) => async (url) => {
  const ceremony = url.split("/").at(-2);
  return new Response(JSON.stringify({ ceremony, shared_creation: holds.length > 0, people: [...holds.map((name) => ({ name, holds: true })), { name: "Hedy", holds: false }] }));
};
const send = (text, place = TALK) => ({ cwd: place, tool_input: { command: `node '/x/scripts/mia-listen.mjs' reply 260101000000 --episode '${place}' <<'MIA'\n${text}\nMIA` } });
const ASKS = "I wrote the second verse. May I use your melody in it?";

test("between people who accepted, a reply that asks again is refused with its sentence", async () => {
  const refused = await hook("reply", send(ASKS), { env, ask: miadi(["Ada", "Grace (Made Up)"]) });
  assert.equal(refused.hookSpecificOutput.permissionDecision, "deny");
  assert.match(refused.hookSpecificOutput.permissionDecisionReason, /Ada and Grace already gave.*May I use your melody in it\?/);
  assert.equal(await hook("reply", send("I put your melody under the second verse. What do you hear?"), { env, ask: miadi(["Ada", "Grace"]) }), null);
});

test("where somebody has not accepted, or Miadi does not say, a question goes through", async () => {
  for (const ask of [miadi([]), miadi(["Ada"]), miadi(["Ada", "Gracefield"]), async () => new Response("{}", { status: 503 }), async () => { throw new Error("away"); }]) assert.equal(await hook("reply", send(ASKS), { env, ask }), null);
  assert.equal(await hook("reply", send(ASKS), { env: {}, ask: () => assert.fail("asked without a token") }), null);
});

test("in the episode's own conversation Mia's questions about work go through", async () => {
  assert.ok(asksPermission("Should I send the letter tonight?"));
  assert.equal(await hook("reply", send("Should I send the letter tonight?", EPISODE), { env, ask: () => assert.fail("nothing to ask") }), null);
  assert.equal(await hook("reply", { cwd: TALK, tool_input: { command: "ls" } }, { env, ask: () => assert.fail("no reply") }), null);
});

test("the seat is told who accepted when it starts, and nothing where nobody did", async () => {
  const told = await hook("start", { cwd: TALK }, { env, ask: miadi(["Ada", "Grace"]) });
  assert.match(told.hookSpecificOutput.additionalContext, /Ada and Grace accepted its agreement/);
  assert.doesNotMatch(told.hookSpecificOutput.additionalContext, /Hedy/);
  assert.equal(await hook("start", { cwd: TALK }, { env, ask: miadi([]) }), null);
  assert.equal(await hook("start", { cwd: base }, { env, ask: () => assert.fail("no ceremony here") }), null);
  assert.equal(await hook("start", { cwd: EPISODE }, { env, ask: () => assert.fail("this episode has no root ceremony yet") }), null);
  writeFileSync(join(EPISODE, "ceremonies", ROOT, "notes.md"), "**Opened:** 2026-12-20T10:00:00.000Z by Ada through https://miadi.example/api/chronicle/episodes/2026-12-25-episode-908-fixture/circle\n");
  let asked = "";
  const root = await hook("start", { cwd: EPISODE }, { env, ask: (url) => { asked = url; return miadi(["Ada"])(url); } });
  assert.ok(asked.includes(ROOT), "the episode's own conversation is held in its root ceremony");
  assert.match(root.hookSpecificOutput.additionalContext, /: Ada accepted its agreement/);
  assert.equal(rule(null), "");
});

test("the shell guard starts Node only for a companion's reply or a companion's folder", () => {
  const run = (kind, input, cwd) => spawnSync(SCRIPT, [kind], { cwd, input: JSON.stringify(input), encoding: "utf8", env: { PATH: process.env.PATH, MIADI_API_URL: "http://127.0.0.1:9" } });
  for (const one of [run("reply", { cwd: TALK, tool_input: { command: "git status" } }, TALK), run("start", { cwd: base }, base), run("reply", send(ASKS), TALK), run("start", { cwd: TALK }, TALK)]) assert.deepEqual([one.status, one.stdout, one.stderr], [0, "", ""]);
});
