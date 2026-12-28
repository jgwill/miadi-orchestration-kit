// A session takes its place in a ceremony, from its start to its end (jgwill/Miadi#1124).
// Runs the real hooks against a stub of Miadi's participation doors on a local port.
//   node --test tests/session-ceremony.test.mjs
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync, chmodSync } from "node:fs";
import { userInfo } from "node:os";
import { join } from "node:path";
import { accountKey, contextLine, mayCarryKey, resumeCommand, startedAgain } from "../scripts/session-participation.mjs";
import { CEREMONY, HOOKS, KEY, until, world } from "./fixtures/ceremony-world.mjs";

const NAMED = { MIADI_CEREMONY: `miadi-ceremony://${CEREMONY}`, MIADI_CEREMONY_ROLE: "witness" };

describe("a session in a ceremony", { concurrency: 3 }, () => {
  test("a session that names no ceremony is what it was: no field, no word, nothing asked", async () => {
    const w = await world();
    assert.equal(await w.start("plain"), "");
    assert.equal("ceremony" in w.lines("plain")[0], false);
    assert.equal(w.asked.length, 0);
  });

  test("from its start to its end, through a reboot: one participation, each state in its turn", async () => {
    const w = await world();
    const said = await w.start("s1", NAMED);
    assert.match(said, new RegExp(`takes part in the ceremony miadi-ceremony://${CEREMONY} as witness \\(participation ${CEREMONY}/p1, Joined\\)`));
    assert.match(said, /state --state Returned/);
    assert.deepEqual([w.store[0].role, w.store[0].origin, w.store[0].state, w.store[0].session.resume_command], ["witness", "named", "Joined", "cd /tmp && claude --resume s1"]);
    assert.equal(w.store[0].session.account, userInfo().username, "the account is what makes its tmux name an address");
    const first = w.lines("s1").find((l) => l.event === "session.start");
    assert.deepEqual(first.ceremony, { id: CEREMONY, role: "witness", source: "env" });
    assert.deepEqual(w.lines("s1").find((l) => l.event === "session.ceremony").ceremony, { id: CEREMONY, role: "witness", source: "env", participation: `${CEREMONY}/p1` });

    await w.prompt("s1");
    await until("the first prompt begins the work", () => w.store[0].state === "Working");
    const calls = w.asked.length;
    await w.prompt("s1");
    assert.equal(w.asked.length, calls, "a second prompt asks nothing");

    await w.stop("s1");
    await until("the end suspends it", () => w.store[0].state === "Suspended");
    assert.match(w.store[0].left_at, /^\d{4}-\d\d-\d\dT/);
    assert.equal(w.store[0].resumption, "cd /tmp && claude --resume s1");
    assert.equal(w.store[0].reason, "The session ended (prompt_input_exit)");

    // tide brings it back with its command line and without its environment.
    await until("its last line is written", () => w.lines("s1").some((l) => l.event === "session.end"));
    assert.match(await w.start("s1", {}, "resume"), /It came back: the same participation works again/);
    assert.equal(w.store.length, 1);
    assert.deepEqual([w.store[0].state, w.store[0].left_at, w.store[0].resumption], ["Working", undefined, undefined]);
    assert.equal(w.lines("s1").at(-1).ceremony.source, "binding");
    assert.equal(w.lines("s1").filter((l) => l.event === "session.ceremony").length, 1);
  });

  test("a power cut writes no end: the session that comes back finds its line, and changes nothing", async () => {
    const w = await world();
    await w.start("s2", NAMED);
    await w.prompt("s2");
    await until("its work begins", () => w.store[0].state === "Working");
    w.asked = [];
    assert.match(await w.start("s2", {}, "resume"), /already written there, once/);
    assert.deepEqual(w.asked.map((a) => a.method), ["GET"], "its places are read, and none is written again");
    assert.equal(w.store.length, 1);
  });

  test("a session that ends before its first prompt only says when it left", async () => {
    const w = await world();
    await w.start("s3", NAMED);
    await w.stop("s3", "logout");
    await until("it left", () => w.store[0].left_at);
    assert.equal(w.store[0].state, "Joined");
    await w.start("s3", {}, "resume");
    assert.deepEqual([w.store[0].state, w.store[0].left_at], ["Joined", undefined]);
  });

  test("the end is told to every participation of the session it may change, and leaves a returned one as it is", async () => {
    const w = await world();
    const session = { session_id: "s4", cwd: "/tmp" };
    w.store.push(
      { id: "a/p1", ceremony_id: "a", session, role: "companion", state: "Joined" },
      { id: "b/p1", ceremony_id: "b", session, role: "worker", state: "Returned", left_at: "2026-12-25T10:00:00Z" },
      { id: "c/p1", ceremony_id: "c", session, role: "worker", state: "Working", of: "another voice" },
      { id: "d/p1", ceremony_id: "d", session, role: "worker", state: "Waiting" },
    );
    await w.start("s4");
    await w.prompt("s4");
    await w.stop("s4");
    await until("the last one is suspended", () => w.store[3].state === "Suspended");
    assert.deepEqual(w.store.map((p) => p.state), ["Suspended", "Returned", "Working", "Suspended"]);
  });

  test("a session says itself that its work is back", async () => {
    const w = await world();
    await w.start("s5", NAMED);
    const run = (...args) => w.run("s5", ...args);
    assert.deepEqual(await run("state", "--state", "Returned", "--reason", "the three slices are merged"), { code: 0, out: `${CEREMONY}/p1: Returned\n` });
    assert.equal(w.store[0].reason, "the three slices are merged");
    assert.equal((await run("state", "--state", "Returned")).code, 2);
    assert.match((await run("show")).out, new RegExp(`miadi-ceremony://${CEREMONY}`));
  });

  test("a refusal is one plain sentence, the session starts all the same, and no line claims a place", async () => {
    const w = await world();
    assert.match(await w.start("s6", { MIADI_CEREMONY: "private" }), /was not written: This ceremony's circle is not open to you\. It works without it\./);
    assert.match(await w.start("s7", { ...NAMED, MIADI_API_URL: "http://127.0.0.1:9" }), /was not written: Miadi did not answer at http:\/\/127\.0\.0\.1:9/);
    assert.match(await w.start("s8", { ...NAMED, MIADI_ACCOUNT_TOKEN: "" }), /holds no key to Miadi/);
    assert.match(await w.start("s9", { ...NAMED, MIADI_API_URL: "http://miadi.example.org" }), /plain http on another host/);
    for (const session of ["s6", "s7", "s8", "s9"]) assert.deepEqual(w.lines(session).map((l) => l.event), ["session.start"]);
    assert.equal(w.store.length, 0);
  });

  test("the key is read where the account was bound, and is written nowhere", async () => {
    const w = await world();
    mkdirSync(join(w.home, ".miadi"));
    writeFileSync(join(w.home, ".miadi", "person.env"), `MIADI_ACCOUNT_PERSON=node:human:1:a\nMIADI_ACCOUNT_TOKEN=${KEY}\n`);
    const said = await w.start("s10", { ...NAMED, MIADI_ACCOUNT_TOKEN: "", MIADI_PERSON_TOKEN: "mwt_another" });
    assert.match(said, /takes part in the ceremony/);
    const kept = ["_terminal_binding.jsonl", "_session_ceremony.log"].map((f) => readFileSync(join(w.root, "s10", f), "utf8")).join("");
    assert.doesNotMatch(said + kept, /mwt_/);
    assert.equal(accountKey({ MIADI_PERSON_TOKEN: "p" }, join(w.home, "nowhere")), "", "the person's key is never the session's");
    assert.deepEqual(["https://a.b", "http://localhost:1", "http://a.b", "x"].map(mayCarryKey), [true, true, false, false]);
  });

  test("an end told late does not suspend a session that is already back", async () => {
    const w = await world();
    await w.start("s11", NAMED);
    await w.prompt("s11");
    await until("its work begins", () => w.store[0].state === "Working");
    w.asked = [];
    await w.hook("session_ceremony.sh", {}, {}, ["end", "s11", "2026-01-01T00:00:00.000Z", "exit"]);
    assert.equal(w.store[0].state, "Working");
    assert.match(readFileSync(join(w.root, "s11", "_session_ceremony.log"), "utf8"), /started again/);
    const line = (at, event = "session.start") => JSON.stringify({ event, session_id: "s", at });
    assert.deepEqual([startedAgain([line("2")], "s", "1"), startedAgain([line("1")], "s", "1"), startedAgain([line("2", "session.end")], "s", "1"), startedAgain(["{torn s \"session.start\""], "s", "1")], [true, false, false, false]);
  });

  test("a claude -p run inside the session takes no place of its own", async () => {
    const w = await world();
    // The hook's parent is a process named claude: the same one, told -p or not.
    const claude = join(w.home, "claude");
    copyFileSync("/bin/bash", claude);
    chmodSync(claude, 0o755);
    const run = (session, ...args) => new Promise((resolve) => {
      const env = { PATH: process.env.PATH, HOME: w.home, CLAUDE_SESSIONDATA_ROOT: w.root, MIADI_API_URL: w.base, MIADI_ACCOUNT_TOKEN: KEY, INPUT: JSON.stringify({ session_id: session, cwd: "/tmp", source: "startup" }), ...NAMED };
      spawn(claude, ["-c", `printf '%s' "$INPUT" | bash "${join(HOOKS, "session_ceremony.sh")}" start; true`, ...args], { env, stdio: "ignore" }).on("close", resolve);
    });
    await run("tool", "-p");
    assert.equal(w.asked.length, 0);
    await run("seat", "--model");
    assert.deepEqual(w.store.map((p) => p.session.session_id), ["seat"]);
  });

  test("the words the session reads name the ceremony, its role and what the place does not do", () => {
    const participation = { id: `${CEREMONY}/p2`, ceremony_id: CEREMONY, role: "worker", state: "Joined" };
    const said = contextLine({ participation, did: "joined", script: "/x.mjs" });
    assert.match(said, /never what is said in it, and it opens nothing to anyone/);
    assert.equal(resumeCommand("s", "/tmp/a b"), "cd '/tmp/a b' && claude --resume s");
  });
});
