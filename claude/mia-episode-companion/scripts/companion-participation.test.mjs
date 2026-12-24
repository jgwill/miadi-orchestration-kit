// node --test claude/mia-episode-companion/scripts/companion-participation.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join as path } from "node:path";

import { contextLine, isCompanionSeat, join, participationBody, rootCeremony } from "./companion-participation.mjs";
import { findEpisode } from "./mia-listen.mjs";

const base = mkdtempSync(path(tmpdir(), "companion-participation-"));
const FOLDER = "2026-01-01-episode-900-fixture";
mkdirSync(path(base, FOLDER), { recursive: true });
writeFileSync(path(base, FOLDER, "episode.yaml"), "episode: 900\n");
const episode = findEpisode(path(base, FOLDER));
const ROOT = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";
const wheel = {
  main: { circle_id: "circle:1:root" },
  ceremonies: [
    { id: OTHER, circle_id: "circle:1:root", timestamp: "2026-01-01T10:00:00Z", source: "miadi:/api/circles/circle:1:root/ceremonies" },
    { id: ROOT, circle_id: "circle:1:root", timestamp: "2026-01-01T11:00:00Z", source: `miadi:/api/chronicle/episodes/${FOLDER}/circle` },
  ],
};
// MIADI_ETC names a folder with no miadi.env, so no value of the host these tests run on is read.
const env = { MIADI_ACCOUNT_TOKEN: "seat-token", MIADI_PERSON_TOKEN: "person-token", MIADI_API_URL: "http://miadi.test/", MIADI_ETC: base };

// A stub Miadi: the episode's wheel, and each ceremony's participations.
function stubMiadi(held = {}) {
  const calls = [];
  const fetchImpl = async (url, init = {}) => {
    const { pathname } = new URL(url);
    calls.push({ method: init.method ?? "GET", pathname, auth: init.headers?.authorization, body: init.body ? JSON.parse(init.body) : undefined });
    const answer = (status, json) => ({ ok: status < 400, status, json: async () => json });
    if (pathname === "/api/chronicle/episodes/900/wheel") return answer(200, wheel);
    if (pathname === "/api/identity/me") return answer(200, { person: init.headers?.authorization === "Bearer seat-token" ? { name: "Mia", being: "agent" } : { name: "Ada", being: "human" } });
    const m = pathname.match(/^\/api\/ceremony\/([^/]+)\/participations$/);
    if (m && (init.method ?? "GET") === "GET") return answer(200, { participations: held[m[1]] ?? [] });
    if (m && init.method === "POST") {
      const list = (held[m[1]] ??= []);
      const participation = { id: `${m[1]}/p${list.length + 1}`, ceremony_id: m[1], ...JSON.parse(init.body) };
      list.push(participation);
      return answer(201, { participation });
    }
    return answer(404, { error: "not found" });
  };
  return { fetchImpl, calls, held };
}

test("the root ceremony is the one the episode's circle door opened, else the oldest of the main circle", () => {
  assert.equal(rootCeremony(wheel, FOLDER).id, ROOT);
  assert.equal(rootCeremony({ ...wheel, ceremonies: [wheel.ceremonies[0]] }, FOLDER).id, OTHER);
  const later = { ...wheel.ceremonies[1], id: "later", timestamp: "2026-02-01T11:00:00Z" };
  assert.equal(rootCeremony({ ...wheel, ceremonies: [...wheel.ceremonies, later] }, FOLDER).id, "later");
  assert.equal(rootCeremony({ ceremonies: [] }, FOLDER), null);
});

test("only the companion seat joins: a session named *-mia-companion, or a ceremony named at launch", () => {
  assert.equal(isCompanionSeat({ tmux: "episode-900-mia-companion" }), true);
  assert.equal(isCompanionSeat({ tmux: "t8-companion-in-circle-2612081612" }), false);
  assert.equal(isCompanionSeat({ tmux: "helper", ceremony: ROOT }), true);
});

test("a companion seat writes its participation in the root ceremony, signed with its own token, once per session", async () => {
  const miadi = stubMiadi();
  const tmux = { session: "episode-900-mia-companion", team: "" };
  const first = await join({ episode, sessionId: "sid-1", tmux, env, fetchImpl: miadi.fetchImpl, at: new Date("2026-01-02T00:00:00Z") });
  assert.equal(first.state, "written");
  assert.equal(first.participation.id, `${ROOT}/p1`);
  const post = miadi.calls.find((c) => c.method === "POST");
  assert.equal(post.pathname, `/api/ceremony/${ROOT}/participations`);
  assert.ok(miadi.calls.every((c) => c.auth === "Bearer seat-token"), "every call carries the seat's token, never the person's");
  assert.deepEqual(post.body, {
    session: { session_id: "sid-1", agent: "claude", host: post.body.session.host, cwd: episode.root, tmux: "episode-900-mia-companion", resume_command: `cd ${episode.root} && claude --resume sid-1` },
    role: "companion", origin: "routed", state: "Joined", joined_at: "2026-01-02T00:00:00.000Z",
  });
  const again = await join({ episode, sessionId: "sid-1", tmux, env, fetchImpl: miadi.fetchImpl });
  assert.equal(again.state, "present");
  assert.equal(miadi.held[ROOT].length, 1, "a resume writes no second participation");
  assert.match(contextLine(again, episode), /already takes part in ceremony 1{8}-.* \(Episode 900's root ceremony\) as companion/);
});

test("a ceremony named at launch is joined with origin named, and the team becomes the session type", async () => {
  const miadi = stubMiadi();
  const result = await join({ episode, sessionId: "sid-2", tmux: { session: "helper", team: "T8" }, ceremony: OTHER, env, fetchImpl: miadi.fetchImpl });
  assert.equal(result.state, "written");
  const post = miadi.calls.find((c) => c.method === "POST");
  assert.equal(post.body.origin, "named");
  assert.equal(post.body.session_type, "T8 on claude");
  assert.ok(!miadi.calls.some((c) => c.pathname.endsWith("/wheel")), "a named ceremony needs no lookup");
});

test("it writes nothing outside the companion seat, without its own token, or where the episode has no root ceremony", async () => {
  const miadi = stubMiadi();
  assert.equal((await join({ episode: null, sessionId: "s", env, fetchImpl: miadi.fetchImpl })).state, "skipped");
  assert.equal((await join({ episode, sessionId: "s", tmux: { session: "helper" }, env, fetchImpl: miadi.fetchImpl })).state, "skipped");
  const noToken = await join({ episode, sessionId: "s", tmux: { session: "x-mia-companion" }, env: { MIADI_PERSON_TOKEN: "person-token" }, fetchImpl: miadi.fetchImpl });
  assert.equal(noToken.state, "refused");
  assert.match(noToken.why, /MIADI_ACCOUNT_TOKEN/);
  const bare = { fetchImpl: async () => ({ ok: true, status: 200, json: async () => ({ ceremonies: [] }) }) };
  const none = await join({ episode, sessionId: "s", tmux: { session: "x-mia-companion" }, env, fetchImpl: bare.fetchImpl });
  assert.equal(none.state, "refused");
  assert.match(none.why, /no root ceremony/);
  assert.equal(miadi.calls.filter((c) => c.method === "POST").length, 0);
});

test("a refusal from Miadi is reported, not thrown", async () => {
  const fetchImpl = async (url) => new URL(url).pathname.endsWith("/wheel")
    ? { ok: true, status: 200, json: async () => wheel }
    : { ok: false, status: 403, json: async () => ({ error: "Forbidden" }) };
  const result = await join({ episode, sessionId: "s", tmux: { session: "x-mia-companion" }, env, fetchImpl });
  assert.equal(result.state, "refused");
  assert.match(result.why, /403: Forbidden/);
  assert.match(contextLine(result, episode), /was not written in ceremony/);
});

test("the body names the session as ontology-core's AgentSessionRef does", () => {
  const body = participationBody({ sessionId: "sid", episode, tmux: {}, origin: "routed", at: new Date(0) });
  assert.deepEqual(Object.keys(body.session).sort(), ["agent", "cwd", "host", "resume_command", "session_id"]);
  assert.equal(body.session_type, undefined);
});

test("in a person's own account the token is theirs, and the companion signs nothing with it", async () => {
  const miadi = stubMiadi();
  const result = await join({ episode, sessionId: "sid-3", tmux: { session: "episode-900-mia-companion" }, env: { ...env, MIADI_ACCOUNT_TOKEN: "person-token" }, fetchImpl: miadi.fetchImpl });
  assert.equal(result.state, "refused");
  assert.match(result.why, /answers as Ada, not as an agent. Sign nothing with it/);
  assert.equal(miadi.calls.filter((c) => c.method === "POST").length, 0);
  assert.match(contextLine(result, episode), /was not written in ceremony .*Sign nothing with it in this seat/);
});

// ---------- a companion with a node of its own and no account here ----------

const ORPHEUS = "node:agent:1767225600000:fixtur";
const MIA = "node:agent:1767225600001:fixtur";
const conversation = { id: "2601010900-orpheus", companion: "orpheus", ceremony: ROOT, people: [{ name: "Grace" }] };
const place = { ...episode, conversation };
const seat = { session: "episode-900-2601010900-orpheus-companion" };
const people = [
  { id: ORPHEUS, name: "Orpheus", being: "agent", status: "active" },
  { id: MIA, name: "Mia", being: "agent", status: "active" },
  { id: "node:human:1:orphee", name: "Orpheus Doe", being: "human", status: "active" },
];

// The stub Miadi, with a directory of people, the admin's account of the host, and Orpheus's own token.
function stubWithOrpheus({ held = {}, seated = false, directory = people } = {}) {
  const calls = [];
  const who = { "Bearer seat-token": { id: MIA, name: "Mia", being: "agent" }, "Bearer orpheus-token": { id: ORPHEUS, name: "Orpheus", being: "agent" }, "Bearer person-token": { id: "node:human:1:ada", name: "Ada", being: "human" } };
  const fetchImpl = async (url, init = {}) => {
    const { pathname } = new URL(url);
    const me = who[init.headers?.authorization];
    const body = init.body ? JSON.parse(init.body) : undefined;
    calls.push({ method: init.method ?? "GET", pathname, by: me?.name, body });
    const answer = (status, json) => ({ ok: status < 400, status, json: async () => json });
    if (pathname === "/api/identity/me") return answer(200, { person: me });
    if (pathname === "/api/identity/people") return answer(200, { people: directory });
    if (me.id === ORPHEUS && !seated) return answer(403, { error: "Forbidden" });
    const list = (held[ROOT] ??= []);
    if (init.method !== "POST") return answer(200, { participations: list });
    const participation = { id: `${ROOT}/p${list.length + 1}`, speaks_as: me.id, ...body };
    list.push(participation);
    return answer(201, { participation });
  };
  return { fetchImpl, calls, held, posts: () => calls.filter((c) => c.method === "POST") };
}
const asOrpheus = (miadi, more = {}, sessionId = "sid-o") => join({ episode: place, sessionId, tmux: seat, ceremony: ROOT, env: { ...env, MIADI_ORPHEUS_PERSON: ORPHEUS, ...more }, fetchImpl: miadi.fetchImpl });

test("with no node named on this host, Orpheus writes nothing and asks nobody", async () => {
  const miadi = stubWithOrpheus();
  const result = await asOrpheus(miadi, { MIADI_ORPHEUS_PERSON: "" });
  assert.equal(result.state, "refused");
  assert.match(result.why, /Orpheus has no node on the wheel yet, and is never written as another agent/);
  assert.equal(miadi.calls.length, 0);
});

test("the account of the host writes the participation in Orpheus's name, once per session", async () => {
  const miadi = stubWithOrpheus();
  const first = await asOrpheus(miadi);
  assert.equal(first.state, "written");
  assert.equal(miadi.posts()[0].body.speaks_as, ORPHEUS);
  assert.equal(miadi.posts()[0].by, "Mia");
  assert.match(contextLine(first, place), /written now in Orpheus's name by the account of its host/);
  assert.equal((await asOrpheus(miadi)).state, "present");
  assert.equal(miadi.posts().length, 1);
});

test("the node is read from the host's miadi.env when the seat was opened before it was set", async () => {
  const etc = mkdtempSync(path(tmpdir(), "miadi-etc-"));
  writeFileSync(path(etc, "miadi.env"), `MIADI_OTHER=x\nMIADI_ORPHEUS_PERSON="${ORPHEUS}"\n`);
  const miadi = stubWithOrpheus();
  assert.equal((await asOrpheus(miadi, { MIADI_ORPHEUS_PERSON: undefined, MIADI_ETC: etc })).state, "written");
  assert.equal(miadi.posts()[0].body.speaks_as, ORPHEUS);
});

test("an id that is another agent's, a human's, a deactivated one or nobody's writes nothing", async () => {
  for (const [id, directory] of [[MIA, people], ["node:human:1:orphee", people], ["node:agent:9:nobody", people], [ORPHEUS, [{ ...people[0], status: "deactivated" }]]]) {
    const miadi = stubWithOrpheus({ directory });
    const result = await asOrpheus(miadi, { MIADI_ORPHEUS_PERSON: id });
    // Mia's own id is what the host's account answers as: only the name refuses it.
    assert.equal(result.state, "refused", id);
    assert.match(result.why, /is not an active agent called Orpheus/);
    assert.equal(miadi.posts().length, 0);
  }
});

test("seated in the circle, Orpheus signs with its own token. Before that, the account of its host names it", async () => {
  const seated = stubWithOrpheus({ seated: true });
  const own = await asOrpheus(seated, { MIADI_SEAT_TOKEN: "orpheus-token" });
  assert.equal(own.state, "written");
  assert.deepEqual([seated.posts()[0].by, seated.posts()[0].body.speaks_as], ["Orpheus", undefined]);
  assert.match(contextLine(own, place), /with its own token/);
  const standing = stubWithOrpheus();
  const named = await asOrpheus(standing, { MIADI_SEAT_TOKEN: "orpheus-token" });
  assert.equal(named.state, "written");
  assert.deepEqual([standing.posts()[0].by, standing.posts()[0].body.speaks_as], ["Mia", ORPHEUS]);
});

test("a seat token of another agent signs nothing, and a person's account names no companion", async () => {
  const miadi = stubWithOrpheus();
  const other = await asOrpheus(miadi, { MIADI_SEAT_TOKEN: "seat-token" });
  assert.equal(other.state, "refused");
  assert.match(other.why, /MIADI_SEAT_TOKEN answers as Mia, not as Orpheus/);
  const person = await asOrpheus(miadi, { MIADI_ACCOUNT_TOKEN: "person-token" });
  assert.match(person.why, /answers as Ada, not as an agent/);
  assert.equal(miadi.posts().length, 0);
});

test("a participation this session holds in another agent's name is not taken for Orpheus's", async () => {
  const miadi = stubWithOrpheus({ held: { [ROOT]: [{ id: `${ROOT}/p1`, role: "companion", speaks_as: MIA, session: { session_id: "sid-o" } }] } });
  const result = await asOrpheus(miadi);
  assert.deepEqual([result.state, result.participation.id, result.participation.speaks_as], ["written", `${ROOT}/p2`, ORPHEUS]);
});

test("a seat token set beside Mia changes nothing for her: she signs with her account", async () => {
  const miadi = stubMiadi();
  await join({ episode, sessionId: "sid-m", tmux: { session: "episode-900-mia-companion" }, env: { ...env, MIADI_SEAT_TOKEN: "orpheus-token" }, fetchImpl: miadi.fetchImpl });
  assert.ok(miadi.calls.every((c) => c.auth === "Bearer seat-token"));
});
