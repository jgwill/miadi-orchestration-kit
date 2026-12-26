// node --test hooks/shared-creation.test.mjs
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { asksPermission, hook, replyOf } from "./shared-creation.mjs";

const SCRIPT = fileURLToPath(new URL("./shared-creation.mjs", import.meta.url));
const folder = (room) => {
  const dir = mkdtempSync(join(tmpdir(), "shared-creation-"));
  writeFileSync(join(dir, "conversation.json"), JSON.stringify({ schema: "miadi.companion-conversation.v1", id: "c", people: [{ name: "Ada" }, { name: "Ben" }], room }));
  return dir;
};
const CEREMONY = { kind: "episode", episode: "e", ceremony: "00000000-0000-4000-8000-000000000000" };
const send = (text, dir) => `node '/x/scripts/mia-listen.mjs' reply 260101000000 --episode '${dir}' <<'MIA'\n${text}\nMIA`;

test("a sentence that asks for a permission is found", () => {
  for (const asks of [
    "I wrote a bass line. May I use your melody in it?", "Can I share the sheet with Ben?", "Do you agree that I continue it?",
    "Are you okay with a second version?", "Is it okay if Ben hears it?", "I am waiting for your yes.", "I do nothing without Ada's part, and I need your permission.",
    "Puis-je continuer ta mélodie ?", "Es-tu d'accord pour une deuxième version ?",
  ]) assert.ok(asksPermission(asks, ["Ada", "Ben"]), asks);
  assert.ok(asksPermission("Does Ben agree that I continue it?", ["Ada", "Ben"]));
  assert.ok(asksPermission("I wait for Ada's yes. Waiting for Ada's yes, I stop.", ["Ada", "Ben"]));
  assert.equal(asksPermission("Does Ben agree with the tempo?", []), null);
});

test("a reply that says what was made, or speaks of the agreement, goes through", () => {
  for (const says of [
    "I put your melody under Ben's loop. Play over it, and I write it down.", "What do you hear after the last note?", "Can you sing it once more, alone?",
    "The agreement goes in the ceremony: a person accepts once.", "The two notes are the agent who asks for permission.", "May is the month it was sung in.",
    "Should the storm be longer?", "Yes, you can use it.", "Do you hear the second voice?",
  ]) assert.equal(asksPermission(says, ["Ada", "Ben"]), null, says);
});

test("the reply is read from a heredoc and from a file", () => {
  const dir = folder(CEREMONY);
  try {
    writeFileSync(join(dir, "r.txt"), "Is it okay if I add a drum?");
    assert.equal(replyOf(send("Hello.\nThere.", dir)), "Hello.\nThere.");
    assert.equal(replyOf(`node /x/mia-listen.mjs reply --episode ${dir} < ${dir}/r.txt`), "Is it okay if I add a drum?");
    assert.equal(replyOf("node '/x/mia-listen.mjs' reply --episode . < 'r.txt'", dir), "Is it okay if I add a drum?");
    assert.equal(replyOf("node /x/mia-listen.mjs status"), null);
    assert.equal(replyOf("echo hello"), null);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("in a ceremony the asking reply is refused with its sentence, and any other act goes through", () => {
  const dir = folder(CEREMONY);
  try {
    const refused = hook("reply", { cwd: dir, tool_input: { command: send("Here it is. May I use your loop?", dir) } });
    assert.equal(refused.hookSpecificOutput.permissionDecision, "deny");
    assert.match(refused.hookSpecificOutput.permissionDecisionReason, /May I use your loop\?/);
    assert.equal(hook("reply", { cwd: dir, tool_input: { command: send("Here it is, with your loop.", dir) } }), null);
    assert.equal(hook("reply", { cwd: dir, tool_input: { command: "ls" } }), null);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("a conversation about a composition of the studio is left as it was", () => {
  const dir = folder({ kind: "composition", composition: "shelf/piece" });
  try {
    assert.equal(hook("start", { cwd: dir }), null);
    assert.equal(hook("reply", { cwd: "/", tool_input: { command: send("May I use your loop?", dir) } }), null);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("run as the hook: the rule names the people, and a broken input stops nothing", () => {
  const dir = folder(CEREMONY);
  try {
    const run = (kind, input) => spawnSync("node", [SCRIPT, kind], { input, encoding: "utf8" });
    assert.match(JSON.parse(run("start", JSON.stringify({ cwd: dir })).stdout).hookSpecificOutput.additionalContext, /what Ada and Ben put in it is a shared creation/);
    const broken = run("reply", "{");
    assert.equal(broken.status, 0);
    assert.equal(broken.stdout, "");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
