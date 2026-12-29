// node --test claude/miadi-film/scripts/directions.test.mjs
// Every film, person and direction here is invented.
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { A_PERSONS, NEXT, Refused, add, change, move, read, tell, withDirections, wrongs } from "./directions.mjs";

const HERE = dirname(fileURLToPath(import.meta.url)), SCRIPT = join(HERE, "directions.mjs");
const sha = (text) => createHash("sha256").update(text).digest("hex");
// As film.py writes it: one space, accents kept, 202.0 with its zero.
const FILM = `{
 "schema": "miadi.film.v1",
 "name": "a-film",
 "title": "Un film à voir",
 "episode": 600,
 "in_force": {
  "version": "v1"
 },
 "versions": [
  {
   "version": "v1",
   "state": "checked",
   "render": "exports/v1.mp4",
   "seconds": 202.0
  },
  {
   "version": "v2",
   "state": "rendered",
   "render": "exports/v2.mp4",
   "seconds": 203.0
  }
 ],
 "inputs": [],
 "made": [
  {
   "path": "exports/v1.mp4",
   "sha256": "${sha("first")}",
   "host": "here"
  }
 ],
 "requests": [],
 "next": "say \\"hello\\", {then} [go]"
}
`;
const PLACE = "miadi-ceremony://00000000-0000-4000-8000-000000000001";
const AT = "2026-01-05T10:00:00-05:00", SAID = { part: "film", asked: "Leave one more second of silence before the wrong note.", by: "Grace", where: PLACE, at: AT };
const ANSWER = { ready: { version: "v2" } };

function film(t, text = FILM) {
  const root = mkdtempSync(join(tmpdir(), "directions-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const folder = join(root, "2026-01-05-episode-600-a-film/film/a-film"), record = join(folder, "film.json");
  mkdirSync(join(folder, "exports"), { recursive: true });
  writeFileSync(join(folder, "exports/v1.mp4"), "first");
  writeFileSync(record, text);
  const now = () => readFileSync(record, "utf8");
  return {
    root, folder, record, now, run: (verb, ...args) => spawnSync(process.execPath, [SCRIPT, verb, folder, ...args], { encoding: "utf8" }),
    /** Refused, for that reason, with the file as it was and nothing left beside it. */
    refuses(act, says) {
      const before = now(), there = readdirSync(folder).length;
      if (typeof act === "function") assert.throws(act, (error) => error instanceof Refused && says.test(error.message), String(says));
      else { assert.equal(act.status, 1, act.stdout + act.stderr); assert.match(act.stderr, says); }
      assert.equal(now(), before);
      assert.equal(readdirSync(folder).length, there);
    },
  };
}
/** Takes a new direction to a state by the shortest way. */
function reach(record, state) {
  const { id } = add(record, SAID), ways = [[]];
  for (const way of ways) {
    const last = way.at(-1) ?? "said";
    if (last === state) { for (const step of way) move(record, id, step, { by: "Grace", at: AT, ...ANSWER[step] }); return id; }
    ways.push(...NEXT[last].map((next) => [...way, next]));
  }
}

test("what was asked and what was done are answered from the record, and nothing else in it moved", (t) => {
  const f = film(t);
  assert.equal(f.run("list").stdout, "No direction is recorded for \"Un film à voir\".\n");
  let r = f.run("add", "--part", "film", "--moment", "0:37-0:41.5", "--asked", SAID.asked, "--by", "Grace", "--where", PLACE, "--when", AT, "--also", "music/film.abc=Orpheus");
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /^d1 is said, by Grace\. Whoever can read this episode can read it\.\ncommit it: git commit -m 'ep600: a-film, direction d1 is said' -- '.*film\.json'\n$/);
  for (const [state, ...more] of [["agreed", "--by", "Grace"], ["being-made", "--by", "miadi-tmux://account@host:a-seat"], ["ready", "--by", "Mia", "--version", "v2", "--also", "captions.vtt=Mia"], ["being-made", "--by", "Grace", "--why", "The silence is still short."], ["ready", "--by", "Mia", "--file", "exports/v1.mp4"], ["kept", "--by", "Grace"]]) {
    r = f.run("move", "d1", state, ...more);
    assert.equal(r.status, 0, r.stderr);
  }
  const { directions: [one] } = JSON.parse(f.now());
  assert.deepEqual({ ...one, moves: one.moves.map(({ at, ...rest }) => rest) }, {
    id: "d1", part: "film", version: "v1", moment: [37, 41.5], asked: SAID.asked, where: PLACE,
    also: [{ what: "music/film.abc", who: "Orpheus" }, { what: "captions.vtt", who: "Mia" }],
    moves: [{ state: "said", by: "Grace" }, { state: "agreed", by: "Grace" }, { state: "being-made", by: "miadi-tmux://account@host:a-seat" }, { state: "ready", by: "Mia", version: "v2" }, { state: "being-made", by: "Grace", why: "The silence is still short." }, { state: "ready", by: "Mia", file: "exports/v1.mp4" }, { state: "kept", by: "Grace" }],
  });
  r = f.run("list").stdout;
  assert.match(r, /^"Un film à voir" has one direction, and it is kept\.\n\nd1, kept\. The film from 0:37 to 0:41\.5 of v1\.\n  Asked: Leave one more second/);
  assert.match(r, /Ready: Mia, .*\. Version v2 answers it\.\n  Being made: Grace, .*\. The silence is still short\.\n  Ready: Mia, .*\. exports\/v1\.mp4 answers it\.\n  Kept: Grace, /);
  assert.match(r, /Changes with it: music\/film\.abc \(Orpheus\), captions\.vtt \(Mia\)\./);
  assert.equal(f.run("check").stdout, "The one direction holds.\n");
  // Every character that was there is there, in its place.
  const own = /,\n "directions": \[[^]*\n \](?=,\n "next")/;
  assert.match(f.now(), own);
  assert.equal(f.now().replace(own, ""), FILM);
});

test("film.json stays laid out as film.py writes it, and store_version.py still reads it", (t) => {
  const f = film(t);
  add(f.record, { ...SAID, asked: "Écrire « fin » plus tôt, d'un \"trait\"." });
  const python = "import json,sys; t=open(sys.argv[1],encoding='utf-8').read(); assert json.dumps(json.loads(t),ensure_ascii=False,indent=1)+'\\n'==t";
  assert.equal(spawnSync("python3", ["-c", python, f.record], { encoding: "utf8" }).stderr, "");
  const stored = spawnSync("python3", [join(HERE, "store_version.py"), f.folder, "--dry-run"], { encoding: "utf8" });
  assert.match(stored.stdout, /would store/, stored.stderr);
});

test("a record laid out otherwise keeps its own characters", () => {
  const list = [{ id: "d1" }];
  for (const text of ['{"schema":"miadi.film.v1","requests":[],"next":[1.0, {"a":"]}"}]}', '{ "requests" : [ ] }', '{\n\t"requests": [],\n\t"directions": [\n\t\t1.50\n\t],\n\t"seconds": 2.0\n}\n', '{"name":"last \\" }"}']) {
    const after = withDirections(text, list);
    assert.deepEqual(JSON.parse(after), { ...JSON.parse(text), directions: list }, text);
    const outside = (one) => one.replace(/,?\s*"directions": \[[^]*?\n\s*\]/, "");
    assert.equal(outside(after), outside(text));
  }
});

test("a state that does not exist, and each move that cannot be, are refused and the file is untouched", (t) => {
  const states = Object.keys(NEXT);
  for (const from of states) {
    const f = film(t), id = reach(f.record, from);
    for (const to of states.filter((state) => !NEXT[from].includes(state))) f.refuses(() => move(f.record, id, to, { by: "Grace", at: AT, ...ANSWER[to] }), /cannot become/);
  }
  const f = film(t), id = reach(f.record, "said");
  f.refuses(f.run("move", id, "done", "--by", "Grace"), /"done" is not a state\. The states are said, agreed, being-made, ready, kept or set-aside\./);
  f.refuses(f.run("move", id, "constructor", "--by", "Grace"), /is not a state/);
  f.refuses(f.run("move", id, "kept", "--by", "Grace"), /d1: it is said, and cannot become kept\. From there: agreed or set-aside/);
  f.refuses(f.run("move", "d7", "agreed", "--by", "Grace"), /there is no direction d7\. There is d1\./);
});

test("agreed and kept take a person's name, and what is given is what is written", (t) => {
  const f = film(t), id = reach(f.record, "said");
  f.refuses(f.run("move", id, "agreed"), /say who gives "agreed", with --by <the person's name>/);
  f.refuses(f.run("move", id, "agreed", "--by", "miadi-tmux://account@host:a-seat"), /it is a person's: it takes their name/);
  f.refuses(f.run("move", id, "agreed", "--by", "grace@example.org"), /takes their name/);
  assert.equal(f.run("move", id, "agreed", "--by", "Grace Ö. Hopper").status, 0);
  assert.equal(read(f.record).film.directions[0].moves.at(-1).by, "Grace Ö. Hopper");
  move(f.record, id, "being-made", { by: "Mia", at: "2099-01-01T00:00:00Z" });
  f.refuses(() => move(f.record, id, "ready", { by: "Mia", at: AT, version: "v2" }), /dated before the move it follows/);
  const g = film(t), ready = reach(g.record, "ready");
  g.refuses(g.run("move", ready, "kept"), /say who gives "kept"/);
  g.refuses(g.run("move", ready, "kept", "--by", "miadi-tmux://account@host:a-seat"), /it is a person's: it takes their name/);
  g.refuses(g.run("add", "--part", "film", "--asked", "Shorter.", "--where", PLACE), /say who asked/);
  g.refuses(g.run("move", ready, "kept", "--by", "Grace", "--when", "2099-01-01T00:00:00Z"), /has not come yet/);
});

test("ready names the version or the file that answers it, and one that exists", (t) => {
  const f = film(t), id = reach(f.record, "being-made");
  for (const [answer, says] of [[[], /names what answers it/], [["--version", "v9"], /v9, which is not in film\.json/], [["--version", "v1"], /the version it was asked about/], [["--file", "music/none.abc"], /music\/none\.abc is not in the film's folder/], [["--file", "/etc/hosts"], /is not an address, nor a path/], [["--file", "../../../elsewhere"], /stays in the episode/], [["--version", "v2", "--file", "exports/v1.mp4"], /a version, or a file/]]) f.refuses(f.run("move", id, "ready", "--by", "Mia", ...answer), says);
  rmSync(join(f.folder, "exports/v1.mp4"));
  assert.equal(f.run("move", id, "ready", "--by", "Mia", "--file", "exports/v1.mp4").status, 0, "film.json says it was made, on another host perhaps");
});

test("a direction holds the substance and an address: no recording, no transcript, no other field", (t) => {
  const f = film(t), one = (more) => () => add(f.record, { ...SAID, ...more });
  for (const [more, says] of [
    [{ asked: "As in captures/260105100000/take.m4a" }, /names a recording/], [{ asked: "Hear 260105100000.m4a" }, /names a recording/],
    [{ asked: "One.\nTwo." }, /more than one line/], [{ asked: "a".repeat(301) }, /300 at most/], [{ asked: " " }, /is empty/],
    [{ where: "ceremonies/abc/companion/p1.jsonl" }, /is not an address/], [{ where: "miadi-chronicle://600/captures/260105100000/take.m4a" }, /path of a recording/],
    [{ where: "on the phone" }, /is not an address/], [{ where: "https://grace:secret@example.org/" }, /is not an address/],
    [{ part: "poster" }, /its part is not film, music, captions, book or narration/], [{ version: "v9" }, /v9 is not in film\.json/],
    [{ moment: 300 }, /is at 5:00, and v1 ends at 3:22/], [{ moment: [41, 37] }, /two ends of a passage/], [{ moment: -1 }, /is a second/],
    [{ also: [{ what: "ceremonies/abc/p1.jsonl", who: "Mia" }] }, /path of a recording/], [{ also: [{ what: "/etc/hosts", who: "Mia" }] }, /is not an address, nor a path/], [{ also: [{ what: "captions.vtt", who: "Mia", words: "…" }] }, /what and who, and nothing else/],
  ]) f.refuses(one(more), says);
  add(f.record, SAID);
  const direction = read(f.record).film.directions[0];
  assert.deepEqual(wrongs([{ ...direction, transcript: "…" }], read(f.record).film), ['d1: the field "transcript" is not one a direction holds']);
  assert.deepEqual(wrongs([direction, direction], read(f.record).film), ["d1: its id is given twice"]);
});

test("a list that somebody broke by hand is said, and nothing is written over it", (t) => {
  const f = film(t);
  add(f.record, SAID);
  writeFileSync(f.record, f.now().replace('"state": "said"', '"state": "kept"'));
  f.refuses(f.run("check"), /one thing does not hold[^]*d1: it begins with "kept", and a direction begins when it is said/);
  f.refuses(f.run("list"), /does not hold/);
  f.refuses(f.run("add", "--part", "film", "--asked", "Shorter.", "--by", "Grace", "--where", PLACE), /Correct them there first/);
  writeFileSync(f.record, FILM.replace('"requests": []', '"requests": [], "directions": {"d1": 1}'));
  f.refuses(f.run("check"), /directions is not a list/);
});

test("eight writers at once lose nothing", async (t) => {
  const f = film(t), asked = Array.from({ length: 8 }, (_, i) => `Thing number ${i}.`);
  const done = await Promise.all(asked.map((one) => new Promise((resolve) => {
    const child = spawn(process.execPath, [SCRIPT, "add", f.folder, "--part", "film", "--asked", one, "--by", "Grace", "--where", PLACE]);
    let said = "";
    child.stderr.on("data", (data) => (said += data));
    child.on("close", (status) => resolve({ one, status, said }));
  })));
  // One that waited too long is refused, and says so. It is never dropped in silence.
  for (const { status, said } of done) if (status) assert.match(said, /is being written by/);
  const { directions } = JSON.parse(f.now()), kept = done.filter(({ status }) => !status);
  assert.deepEqual(directions.map((d) => d.asked).sort(), kept.map(({ one }) => one).sort());
  assert.deepEqual(directions.map((d) => d.id), kept.map((_, i) => `d${i + 1}`));
  assert.ok(kept.length > 1);
  assert.deepEqual(readdirSync(f.folder).sort(), ["exports", "film.json"]);
});

test("the second of two writers is refused: one that waits too long, and one whose file changed under it", (t) => {
  const f = film(t), lock = `${f.record}.lock`;
  writeFileSync(lock, "4242 on a-host, a moment ago\n");
  f.refuses(f.run("add", "--part", "film", "--asked", "Shorter.", "--by", "Grace", "--where", PLACE), /being written by process 4242 on a-host[^]*remove .*film\.json\.lock first/);
  assert.ok(existsSync(lock), "another's lock is left where it is");
  rmSync(lock);
  const other = FILM.replace("Un film", "Le film");
  assert.throws(() => change(f.record, (list) => { list.push({ id: "d1", part: "film", asked: SAID.asked, where: PLACE, moves: [{ state: "said", by: "Grace", at: AT }] }); writeFileSync(f.record, other); }), /changed while this was written/);
  assert.equal(f.now(), other);
  assert.deepEqual(readdirSync(f.folder).sort(), ["exports", "film.json"]);
});

test("direction.smdf.json draws the states and the moves of this command", () => {
  const { stateMachine: machine } = JSON.parse(readFileSync(join(HERE, "../../../rispecs/miadi-companion/direction.smdf.json"), "utf8"));
  const word = (name) => name.replace(/(?<!^)[A-Z]/g, "-$&").toLowerCase(), { states } = machine.state;
  assert.equal(word(states[0].name), "said");
  assert.deepEqual(Object.fromEntries(states.map((s) => [word(s.name), s.transitions.map((one) => word(one.nextState)).sort()])), Object.fromEntries(Object.entries(NEXT).map(([state, next]) => [state, [...next].sort()])));
  assert.deepEqual(states.filter((s) => s.kind === "final").map((s) => word(s.name)), Object.keys(NEXT).filter((state) => !NEXT[state].length));
  const persons = new Set(machine.events.find((source) => source.name === "Person").events.map((event) => event.id));
  const given = states.flatMap((s) => s.transitions).filter((one) => persons.has(one.event)).map((one) => word(one.nextState));
  assert.deepEqual([...new Set(given)].sort(), A_PERSONS.filter((state) => state !== "said").sort());
});

test("a wrong command and a wrong place are said, and it answers through a link", (t) => {
  const f = film(t);
  for (const [args, says] of [[["show", f.folder], /show is not one of its commands/], [["add", f.folder, "--colour", "red"], /colour/], [["move", f.folder, "d1"], /move takes FILM, a direction and a state/], [["add", f.folder, ...["part", "film", "asked", "x", "by", "Grace", "where", PLACE].flatMap((one, i) => (i % 2 ? one : `--${one}`)), "--moment", "soon"], /--moment is 0:37/]]) {
    const r = spawnSync(process.execPath, [SCRIPT, ...args], { encoding: "utf8" });
    assert.equal(r.status, 2, r.stdout);
    assert.match(r.stderr, says);
  }
  assert.match(spawnSync(process.execPath, [SCRIPT, "list", f.root], { encoding: "utf8" }).stderr, /has no film\.json\. FILM is film\/<name>\/ of an episode/);
  const day = film(t, '{"title":"A day","scenes":[]}\n');
  day.refuses(day.run("list"), /is not a film's record, whose schema is miadi\.film\.v1/);
  symlinkSync(SCRIPT, join(f.root, "by-a-link.mjs"));
  assert.match(spawnSync(process.execPath, [join(f.root, "by-a-link.mjs"), "list", f.record], { encoding: "utf8" }).stdout, /^No direction is recorded/);
});

test("the counts name each state once, in the order of a direction's life", (t) => {
  const f = film(t);
  for (const state of ["kept", "said", "set-aside", "said"]) reach(f.record, state);
  assert.match(tell(read(f.record).film), /^"Un film à voir" has 4 directions: 2 said, 1 kept, 1 set aside\./);
});
