// node --test hooks/shared-creation.test.mjs
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { asksPermission, hook, outside, replyOf, whoAccepted } from "./shared-creation.mjs";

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

test("a question about the work goes through, and a permission asked inside one does not", () => {
  for (const says of [
    "Should I keep the slow verse or use the fast one?", "Shall we play the second part tonight or tomorrow?", "Which part should we play first?",
    "How should I change the bridge: shorter, or in another key?", "Could we add a third voice, or is two enough?",
    "Are you comfortable with the key, or is it too high for you to sing?", "Est-ce que je peux monter la voix d'un ton, ou c'est trop haut pour toi ?",
    "Quelle partie est-ce que je peux jouer en premier ?",
  ]) assert.equal(asksPermission(says, ["Ada", "Ben"]), null, says);
  for (const asks of [
    "Should I use your melody or not?", "Can I share the sheet with Ben or Cleo?", "What I wrote is ready, may I use your melody in it?",
    "Should I stop or go on, since I need your permission?", "Puis-je continuer ta mélodie, ou pas ?",
  ]) assert.ok(asksPermission(asks, ["Ada", "Ben"]), asks);
});

test("a proposal about the music goes through, and what somebody gave is still not asked for again", () => {
  for (const says of [
    "Should I change the last chord to G minor?", "Can I add a cello under the second phrase?", "Shall we play it slower?",
    "Could we keep the high note a little longer?", "Puis-je ajouter un violoncelle sous la deuxième phrase ?", "Est-ce que je peux changer le dernier accord ?", "Puis-je jouer la fin plus lentement ?",
  ]) assert.equal(asksPermission(says, ["Ada", "Ben"]), null, says);
  for (const asks of [
    "Can I add your melody to it?", "Should I keep Ada's loop?", "May I change Ben’s part?", "Can I play what you both sang?", "Can I play it to the others?", "Puis-je jouer la chanson pour la classe ?", "Can I put it on the public page?",
    "Can I use the loop?", "Should I keep the loop?", "Can I keep the melody?", "Can I keep the recording?", "Can I add the song to the album?", "Can I share the sheet?", "Puis-je ajouter ta voix ?", "Es-tu d’accord pour que je la garde ?", "Est-ce que je peux utiliser la boucle ?",
  ]) assert.ok(asksPermission(asks, ["Ada", "Ben"]), asks);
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

test("in a ceremony the asking reply is refused with its sentence, and any other act goes through", async () => {
  const dir = folder(CEREMONY);
  try {
    const refused = await hook("reply", { cwd: dir, tool_input: { command: send("Here it is. May I use your loop?", dir) } });
    assert.equal(refused.hookSpecificOutput.permissionDecision, "deny");
    assert.match(refused.hookSpecificOutput.permissionDecisionReason, /May I use your loop\?/);
    assert.equal(await hook("reply", { cwd: dir, tool_input: { command: send("Here it is, with your loop.", dir) } }), null);
    assert.equal(await hook("reply", { cwd: dir, tool_input: { command: "ls" } }), null);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("a conversation about a composition of the studio is left as it was", async () => {
  const dir = folder({ kind: "composition", composition: "shelf/piece" });
  try {
    assert.equal(await hook("start", { cwd: dir }), null);
    assert.equal(await hook("reply", { cwd: "/", tool_input: { command: send("May I use your loop?", dir) } }), null);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("run as the hook: the rule names the people, and a broken input stops nothing", () => {
  const dir = folder(CEREMONY);
  try {
    const env = { ...process.env, MIADI_SEAT_TOKEN: "", MIADI_ACCOUNT_TOKEN: "" };
    const run = (kind, input) => spawnSync("node", [SCRIPT, kind], { input, encoding: "utf8", env });
    assert.match(JSON.parse(run("start", JSON.stringify({ cwd: dir })).stdout).hookSpecificOutput.additionalContext, /what Ada and Ben put in it is a shared creation[\s\S]*Not covered:[^.]*what you bring here from another conversation/);
    const broken = run("reply", "{");
    assert.equal(broken.status, 0);
    assert.equal(broken.stdout, "");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("who accepted decides only what leaves the ceremony, and no answer is not known", async () => {
  const id = CEREMONY.ceremony, env = { MIADI_SEAT_TOKEN: "t", MIADI_API_URL: "http://miadi.test/" };
  const people = [{ name: "Ada", holds: true }, { name: "Ben", holds: false, accepted: null }];
  const answers = (status, body, seen = {}) => async (url, options) => { Object.assign(seen, { url, options }); return { ok: status === 200, status, json: async () => body }; };
  const seen = {};
  assert.deepEqual(await whoAccepted(id, env, answers(200, { ceremony: id, shared_creation: true, people }, seen)), ["Ada"]);
  assert.equal(seen.url, `http://miadi.test/api/ceremony/${id}/agreement`);
  assert.equal(seen.options.headers.Authorization, "Bearer t");
  for (const status of [401, 403, 404]) assert.equal(await whoAccepted(id, env, answers(status, {})), null);
  assert.equal(await whoAccepted(id, env, async () => { throw new Error("down"); }), null);
  assert.equal(await whoAccepted(id, env, answers(200, { ceremony: "another", people })), null);
  assert.equal(await whoAccepted(id, {}, answers(200, { ceremony: id, people })), null);
  assert.match(outside(["Ada"]), /Accepted the ceremony's agreement: Ada\./);
  assert.match(outside([]), /Nobody has accepted/);
  assert.match(outside(null), /not known here: keep the pieces inside/);
  const dir = folder(CEREMONY);
  try {
    const told = await hook("start", { cwd: dir }, { env, ask: answers(200, { ceremony: id, people }) });
    assert.match(told.hookSpecificOutput.additionalContext, /shared creation[\s\S]*agreement: Ada\./);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
