// A session that comes back keeps its team and every place its own end suspended (jgwill/Miadi#1124, N16 to N18).
// Runs the real hooks in the pane of a tmux server of their own, against a stub of Miadi's participation doors.
//   node --test tests/session-comes-back.test.mjs
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { appendFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { endedSince, itsEnds, namedBy, sentAwayByItsEnd, startedAgain, unanswered } from "../scripts/session-participation.mjs";
import { KEY, until, world } from "./fixtures/ceremony-world.mjs";

const A = "00000000-0000-4000-8000-00000000000a";
const B = "00000000-0000-4000-8000-00000000000b";
const TWO = { MIADI_CEREMONY: `miadi-ceremony://${A}, ${B}`, MIADI_CEREMONY_ROLE: "worker" };
const states = (w) => w.store.map((p) => p.state);
const team = (w) => w.tmux("show-options", "-qv", "-t", w.seat.TMUX_PANE, "@miadi-team");
const ended = (w, session, times) => until("its end is written", () => w.lines(session).filter((l) => l.event === "session.end").length === times);

/**
 * The lines of a session that began before 0.1.72, in the shapes counted on this host on 2026-12-26: 10,741 of 10,748
 * lines have no `ceremony` key, and the oldest have no team either. A null one and a torn one are added. Ids are invented.
 */
const LEFT = "2026-12-20T10:00:00.000Z";
function linesOfBefore(session, more = {}) {
  const line = (at, event, source, fields) => ({
    at, event, source, agent: "claude", session_id: session, cwd: "/tmp", transcript_path: `/home/someone/.claude/projects/-tmp/${session}.jsonl`, host: "a-host", pid: 4242,
    argv: ["claude", "-n", "a-seat"], launch_alias: "claude", name: { name: "a-seat", source: "user", since: 1790000000000, former: [] }, tmux: { session: "a-seat", window: 0, pane: 0, pane_id: "%1", socket: "/tmp/tmux-1/default" }, ...fields,
  });
  const team = { team: { id: "T8", source: "name" }, episode: { id: "unassigned", source: "no rule matched" } };
  return [
    line("2026-09-28T13:53:03.737Z", "session.start", "startup", {}),
    line("2026-12-19T09:00:00.000Z", "session.start", "resume", { ...team, account_person: "node:human:1:a" }),
    line("2026-12-19T09:30:00.000Z", "session.rename", "rename", { ...team, ceremony: null }),
    line(LEFT, "session.end", "prompt_input_exit", { ...team, account_person: "node:human:1:a", ...more }),
  ].map((one) => JSON.stringify(one)).concat(`{"at":"2026-12-20T10:00:01.000Z","event":"session.end","session_id":"${session}","cere`);
}

/** A session on T8 with two ceremonies, one named at its start and one written by hand, working and then ended. */
async function workedAndEnded(session) {
  const w = await world();
  w.boot("seat");
  w.tmux("set-option", "-t", w.seat.TMUX_PANE, "@miadi-team", "T8");
  await w.start(session, { MIADI_CEREMONY: A });
  await w.prompt(session);
  assert.equal((await w.run(session, "join", "--ceremony", B, "--role", "witness")).code, 0);
  await until("its work begins", () => w.store[0].state === "Working");
  await w.stop(session);
  await until("both places are suspended", () => states(w).join() === "Suspended,Suspended");
  await ended(w, session, 1);
  return w;
}

describe("a session that comes back", { concurrency: 3 }, () => {
  test("two ceremonies and a team, through an end and a restart, then again with the door closed at the first try", async () => {
    const w = await workedAndEnded("s1");
    // Two more places of this session: one a person suspended, one whose work is back.
    const session = { session_id: "s1" };
    w.store.push({ id: "c/p1", ceremony_id: "c", session, role: "worker", state: "Suspended" }, { id: "d/p1", ceremony_id: "d", session, role: "worker", state: "Returned", left_at: "2026-12-25T10:00:00Z" });

    w.reboot("seat");
    assert.equal(team(w), "", "the restart took the option");
    const said = await w.start("s1", {}, "resume");
    assert.deepEqual(states(w), ["Working", "Working", "Suspended", "Returned"]);
    assert.deepEqual(w.store.slice(0, 2).map((p) => [p.left_at, p.resumption]), [[undefined, undefined], [undefined, undefined]]);
    assert.match(said, new RegExp(`takes part in 2 ceremonies: miadi-ceremony://${A} as worker \\(participation ${A}/p1, Working, it came back\\); miadi-ceremony://${B} as witness`));
    assert.match(said, /This session's place in miadi-ceremony:\/\/c as worker .*stays as it is.*join --ceremony c\./);
    assert.doesNotMatch(said, /ceremony:\/\/d /);
    assert.deepEqual(w.lines("s1").findLast((l) => l.event === "session.start").team, { id: "T8", source: "binding" });
    assert.equal(team(w), "T8", "the tmux session names its team again");
    assert.deepEqual(w.lines("s1").filter((l) => l.event === "session.ceremony").map((l) => l.ceremony.participation).sort(), [`${A}/p1`, `${B}/p2`, "c/p1", "d/p1"].sort());

    await w.stop("s1");
    await until("both are suspended again", () => states(w).join() === "Suspended,Suspended,Suspended,Returned");
    await ended(w, "s1", 2);
    w.reboot("seat");
    w.closed = true;
    const closed = await w.start("s1", {}, "resume");
    assert.match(closed, /was not read: Miadi did not answer at .* It is asked again at the next prompt/);
    assert.deepEqual(w.lines("s1").findLast((l) => l.event === "session.start").team, { id: "T8", source: "binding" }, "the team waits for no door");
    assert.equal(w.log("s1").match(/not answered: Miadi did not answer at/g).length, 1, "the log says it once");

    w.closed = false;
    const first = await w.prompt("s1");
    assert.equal(first.out, "", "the prompt that asks again waits for nothing");
    await until("both came back", () => states(w).join() === "Working,Working,Suspended,Returned");
    await until("what it has to tell is kept", () => existsSync(join(w.root, "s1", ".ceremony-said")));
    assert.match((await w.prompt("s1")).out, /takes part in 2 ceremonies/);
    const asked = w.asked.length;
    assert.equal((await w.prompt("s1")).out, "", "it is told once");
    assert.equal(w.asked.length, asked, "and nothing is asked again");
  });

  test("two places through a restart that wrote no end: both stay Working, and learn the tmux session it is in now", async () => {
    const w = await world();
    w.boot("before");
    await w.start("s2", TWO);
    await w.prompt("s2");
    await until("its work begins", () => states(w).join() === "Working,Working");
    assert.deepEqual(w.lines("s2")[0].ceremonies?.map((c) => c.id) ?? w.lines("s2")[1].ceremonies.map((c) => c.id), [A, B], "its line names both, so both are known without Miadi");
    w.reboot("after");
    await w.start("s2", {}, "resume");
    assert.deepEqual(w.store.map((p) => [p.state, p.session.tmux]), [["Working", "after"], ["Working", "after"]]);
    assert.equal(w.store.length, 2);
  });

  test("a door closed at a first start: both ceremonies are joined at the next prompt, and their work has begun", async () => {
    const w = await world();
    w.away = true;
    const said = await w.start("s3", TWO);
    assert.equal(said.match(/was not written: wheel could not be reached\. It works without it\. It is asked again at the next prompt\./g).length, 2);
    await w.prompt("s3");
    await until("both are asked again", () => w.asked.length === 4);
    await until("that try is over", async () => (await w.idle("s3")));
    w.away = false;
    await w.prompt("s3");
    await until("both are joined and working", () => states(w).join() === "Working,Working");
    assert.deepEqual(w.store.map((p) => p.ceremony_id).sort(), [A, B]);
    assert.equal(w.log("s3").match(/not answered/g).length, 1, "three tries, one line");
  });

  test("a session that knows of no ceremony waits for nothing at its start, and reads at a prompt what was found", async () => {
    const w = await world();
    w.boot("seat");
    // A person wrote its place by hand, and its own lines do not know it.
    w.store.push({ id: "c/p1", ceremony_id: "c", session: { session_id: "s10", tmux: "before" }, role: "witness", state: "Joined" });
    let answer;
    w.held = new Promise((resolve) => (answer = resolve));
    assert.equal(await w.start("s10", {}, "resume"), "", "the start is over and the door has not answered");
    await until("the door was asked", () => w.asked.length === 1);
    assert.equal(existsSync(join(w.root, "s10", ".ceremony-pending")), true, "a machine that stops here asks again");
    w.held = null;
    answer();
    await until("what it has to tell is kept", () => existsSync(join(w.root, "s10", ".ceremony-said")));
    await w.idle("s10");
    assert.deepEqual(w.store.map((p) => [p.state, p.session.tmux]), [["Joined", "seat"]], "no prompt came yet: its work has not begun");
    assert.match((await w.prompt("s10")).out, /ceremony:\/\/c as witness/);
    await until("its work begins", () => states(w).join() === "Working");
    assert.doesNotMatch(w.log("s10"), /not answered/);
  });

  test("a start cut at its limit is said, and tried again at the next prompt", async () => {
    const w = await world();
    w.slow = 60_000;
    await w.hook("session_ceremony.sh", { session_id: "s4", cwd: "/tmp", source: "startup" }, { MIADI_CEREMONY: A }, ["start"], 5000);
    assert.equal(w.log("s4"), "");
    w.slow = 0;
    await w.hook("user_prompt_submit_hook.sh", { session_id: "s4", cwd: "/tmp", prompt: "Go on." }, { MIADI_CEREMONY: A });
    await until("it is joined", () => states(w).join() === "Working");
    assert.match(w.log("s4"), /the start was cut before Miadi answered/);
  });

  test("a try that answers late revives nothing once the session ended", async () => {
    const w = await workedAndEnded("s5");
    w.closed = true;
    await w.start("s5", {}, "resume");
    w.closed = false;
    w.slow = 1500;
    await w.prompt("s5");
    await until("the try is on its way", () => w.asked.some((a) => a.method === "GET" && a !== w.asked[0]));
    await w.stop("s5");
    await ended(w, "s5", 2);
    await until("its end is told", () => /end \{/.test(w.log("s5").split("not answered")[1] ?? ""));
    assert.deepEqual(states(w), ["Suspended", "Suspended"]);
    assert.equal(existsSync(join(w.root, "s5", ".ceremony-pending")), false, "the end takes the marker away");
    // The same try, started after the end: the marker is put back by hand, as a start in a race would leave it.
    w.slow = 0;
    appendFileSync(join(w.root, "s5", ".ceremony-pending"), `2026-01-01T00:00:00.000Z\n${JSON.stringify({ session_id: "s5", cwd: "/tmp", source: "resume" })}\nsaid\n`);
    await w.hook("session_ceremony.sh", {}, {}, ["retry", "s5"]);
    assert.deepEqual(states(w), ["Suspended", "Suspended"]);
    // And an end told late, after a new start: that start's marker stays, so its prompt still asks again.
    w.closed = true;
    await w.start("s5", {}, "resume");
    await w.hook("session_ceremony.sh", {}, {}, ["end", "s5", "2026-12-01T00:00:00.000Z", "exit"]);
    assert.equal(existsSync(join(w.root, "s5", ".ceremony-pending")), true);
  });

  test("a place a person suspended stays so, also when the start names it, until someone takes it again", async () => {
    const w = await world();
    await w.start("s6", { MIADI_CEREMONY: A });
    assert.equal((await w.run("s6", "state", "--state", "Suspended", "--reason", "Wait for the circle")).code, 0);
    await w.stop("s6");
    await ended(w, "s6", 1);
    assert.match(await w.start("s6", { MIADI_CEREMONY: A }, "resume"), /not suspended by this session's end, so it stays as it is/);
    assert.match(await w.start("s6", {}, "compact"), /stays as it is/);
    assert.deepEqual(states(w), ["Suspended"]);
    assert.equal((await w.run("s6", "join", "--ceremony", A)).code, 0);
    assert.deepEqual(states(w), ["Working"]);
  });

  test("a session that holds no place asks once when it comes back, and is told nothing", async () => {
    const w = await world();
    assert.equal(await w.start("s7", {}, "resume"), "");
    await until("it is answered", () => !existsSync(join(w.root, "s7", ".ceremony-pending")));
    assert.deepEqual(w.asked.map((a) => a.method), ["GET"]);
    assert.equal(w.log("s7"), "");
    assert.equal((await w.prompt("s7")).out, "");
    // An account with no key to Miadi has no place anywhere: it is not told at each resume.
    assert.equal(await w.start("s8", { MIADI_ACCOUNT_TOKEN: "" }, "resume"), "");
    await until("it is over", () => !existsSync(join(w.root, "s8", ".ceremony-pending")));
    assert.equal(w.log("s8"), "");
  });

  test("a place that was taken out is not written again", async () => {
    const w = await world();
    await w.start("s9", { MIADI_CEREMONY: A });
    w.store.length = 0;
    assert.match(await w.start("s9", { MIADI_CEREMONY: A }, "resume"), new RegExp(`started for the ceremony miadi-ceremony://${A}\\. .*no longer listed in Miadi.*join --ceremony ${A}\\.`));
    assert.equal(await w.start("s9", {}, "resume"), "", "nobody asked for it at this start");
    assert.deepEqual(w.store, []);
    assert.match(w.log("s9"), new RegExp(`no longer listed: ${A}/p1`));
  });

  for (const [of, more] of [["that never named a ceremony", {}], ["that named its ceremony once", { ceremony: { id: A, role: "worker", source: "env" } }]]) {
    test(`a session ${of}, with the lines that older versions wrote, has its place back`, async () => {
      const w = await world();
      const session = more.ceremony ? "s12" : "s11";
      mkdirSync(join(w.root, session));
      writeFileSync(join(w.root, session, "_terminal_binding.jsonl"), `${linesOfBefore(session, more).join("\n")}\n`);
      w.store.push({ id: `${A}/p1`, ceremony_id: A, session: { session_id: session }, role: "worker", state: "Suspended", left_at: LEFT });
      const said = await w.start(session, {}, "resume");
      await until("it came back", () => states(w).join() === "Working");
      await w.idle(session);
      assert.match(said || (await w.prompt(session)).out, new RegExp(`takes part in the ceremony miadi-ceremony://${A} as worker .*It came back`));
      assert.doesNotMatch(w.log(session), /not answered/);
    });
  }

  test("a script that fails leaves its reason in the log, once", async () => {
    const w = await world();
    const broken = { MIADI_CEREMONY: A, NODE_OPTIONS: "--require=/nowhere/at-all.cjs" };
    const input = { session_id: "s13", cwd: "/tmp", source: "startup" };
    await w.hook("session_ceremony.sh", input, broken, ["start"]);
    await w.hook("session_ceremony.sh", {}, broken, ["retry", "s13"]);
    assert.match(w.log("s13"), /^\S+ not answered: its script failed, Error: Cannot find module '\/nowhere\/at-all\.cjs'\. Asked again at the next prompt\n$/);
  });

  test("a session with no account key is told so, and never signs with its person's", async () => {
    const w = await world();
    await w.start("s14", { MIADI_CEREMONY: A });
    const asked = w.asked.length;
    const said = await w.start("s14", { MIADI_ACCOUNT_TOKEN: "", MIADI_PERSON_TOKEN: KEY }, "resume");
    assert.match(said, new RegExp(`place in the ceremony miadi-ceremony://${A} \\(participation ${A}/p1\\) was not read or changed: this account holds no key to Miadi`));
    assert.equal(w.asked.length, asked, "nothing was asked with the person's key");
  });

  test("the readers of its lines hold on every shape that was written", () => {
    const lines = [...linesOfBefore("s", {}), "", "null", '"s"', JSON.stringify({ session_id: "s", ceremonies: null }), JSON.stringify({ session_id: "s", ceremony: "s", ceremonies: [null, { role: "worker" }] }), JSON.stringify({ session_id: "s", event: "session.end" })];
    assert.deepEqual(namedBy([], lines, "s"), []);
    assert.deepEqual(namedBy([], [...lines, ...linesOfBefore("s", { ceremony: { id: "a", role: "witness" } })], "s"), [{ id: "a", role: "witness", source: "binding" }]);
    assert.deepEqual(itsEnds(lines, "s"), [Date.parse(LEFT)]);
    assert.deepEqual([endedSince(lines, "s", "2026-12-19T00:00:00.000Z"), endedSince(lines, "s", LEFT)], [true, false]);
    assert.deepEqual([startedAgain(lines, "s", "2026-12-18T00:00:00.000Z"), startedAgain(lines, "s", LEFT)], [true, false]);
  });

  test("whose end it was: the instant of one of its own end lines, or a minute before it as 0.1.71 wrote them", () => {
    const at = Date.parse("2026-12-26T14:16:28.463Z");
    const left = (left_at) => sentAwayByItsEnd({ left_at }, [at - 9e6, at]);
    assert.deepEqual(["2026-12-26T14:16:28.463Z", "2026-12-26T14:16:26.900Z", "2026-12-26T14:15:00.000Z", "2026-12-26T14:16:29.000Z", undefined].map(left), [true, true, false, false, false]);
    assert.deepEqual([{ status: 502 }, { status: 429 }, { cause: 1 }, { status: 403 }, { asked: false }].map(unanswered), [true, true, true, false, false]);
    const lines = [{ ceremony: { id: "a", role: "witness" }, ceremonies: [{ id: "a", role: "witness" }, { id: "b" }] }, { ceremony: { id: "b", participation: "b/p1" } }].map((l) => JSON.stringify({ session_id: "s", ...l }));
    assert.deepEqual(namedBy([{ id: "b", role: "worker", source: "env" }], [...lines, "{torn s"], "s"), [{ id: "b", role: "worker", source: "env", participation: "b/p1" }, { id: "a", role: "witness", source: "binding" }]);
  });
});
