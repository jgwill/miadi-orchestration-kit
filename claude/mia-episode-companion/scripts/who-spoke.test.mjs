// Who recorded a take, for two people in one conversation (Episode 587, take 261224094832). Invented people.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { actorOf, byPerson, headerText, isOneOfThem, miadiPeople, namesOf, requester, speakerOf } from "./who-spoke.mjs";

const HOST = { MIADI_MIA_COMPANION_PERSON_NAME: "Ada", MIADI_MIA_COMPANION_PERSON_LOGIN: "ada@tail.example, ada@other.example" };
const EPISODE = "2026-12-24-episode-904-two-people-fixture";
const CEREMONY = "102cc0f1-d313-461e-878f-ca67ee592513";
const GRACE = "node:human:1:grace";

test("a request says who is at the other end, and a proxy that names no login is unsigned", () => {
  assert.deepEqual(requester({ "tailscale-user-login": "grace@tail.example", "tailscale-user-name": "Grace H" }), { login: "grace@tail.example", display: "Grace H", unsigned: false });
  assert.deepEqual(requester({ "x-forwarded-for": "100.1.2.3", "tailscale-user-name": "Grace H" }), { login: "", display: "", unsigned: true });
  assert.deepEqual(requester({}), { login: "", display: "", unsigned: false });
  assert.equal(headerText("=?utf-8?q?Ferris_B=C3=BCller?="), "Ferris Büller");
  assert.equal(headerText("=?utf-8?q?100%_B=C3=BC?= =?utf-8?b?bGxlcg==?="), "100% Büller");
  assert.equal(headerText("=?utf-8?q?=C3?="), "=?utf-8?q?=C3?=", "half a letter stays as it came");
});

test("a login is named by the conversation, the host, Miadi, then by its own display name, never by another person's", async () => {
  const ask = async (login) => (login === "grace@tail.example" ? { id: GRACE, name: "Grace" } : null);
  const actor = (login, display, options = {}) => actorOf({ login, display }, { env: HOST, ask, ...options });
  assert.deepEqual(await actor("ADA@tail.example", "A. Lovelace"), { kind: "person", id: "ADA@tail.example", name: "Ada", named_by: "host" });
  assert.deepEqual(await actor("grace@tail.example", "G. Hopper"), { kind: "person", id: "grace@tail.example", name: "Grace", named_by: "miadi", person: GRACE });
  assert.equal((await actor("grace@tail.example", "", { people: [{ login: "grace@tail.example", name: "Amazing Grace" }] })).named_by, "conversation");
  assert.deepEqual(await actor("mary@tail.example", "Mary S"), { kind: "person", id: "mary@tail.example", name: "Mary S", named_by: "tailscale", host_checked: true });
  assert.equal((await actor("mary@tail.example", "")).name, "mary@tail.example");
  assert.equal(await actor("", ""), null);
  // A host that names its person and not their login does not take a login for theirs.
  assert.equal((await actorOf({ login: "mary@tail.example", display: "Mary S" }, { env: { MIADI_MIA_COMPANION_PERSON_NAME: "Ada" } })).name, "Mary S");
});

test("Miadi is asked once for a login, answers for its exact address only, and may be away", async () => {
  const asked = [];
  const env = { MIADI_ACCOUNT_TOKEN: "t", MIADI_API_URL: "http://miadi.invalid/" };
  const fetchImpl = async (url) => { asked.push(url); return { ok: true, json: async () => ({ people: [{ id: "x", name: "Not her", email: "big.grace@tail.example" }, { id: GRACE, name: "Grace", email: "Grace@tail.example" }] }) }; };
  const ask = miadiPeople({ env, fetchImpl });
  assert.deepEqual([await ask("grace@tail.example"), await ask("GRACE@tail.example")], [{ id: GRACE, name: "Grace" }, { id: GRACE, name: "Grace" }]);
  assert.deepEqual(asked, ["http://miadi.invalid/api/identity/people?search=grace%40tail.example"]);
  assert.equal(await miadiPeople({ env, fetchImpl: async () => { throw new Error("away"); } })("grace@tail.example"), null);
  assert.equal(await miadiPeople({ env: {}, fetchImpl: async () => assert.fail("asked without an account") })("grace@tail.example"), null);
});

function takes(records) {
  const root = join(mkdtempSync(join(tmpdir(), "who-spoke-")), EPISODE);
  for (const [take, message] of Object.entries(records)) {
    mkdirSync(join(root, "captures", take), { recursive: true });
    if (message) writeFileSync(join(root, "captures", take, "message.json"), JSON.stringify(message));
  }
  return root;
}
const person = (id, more = {}) => ({ actor: { kind: "person", id, ...more } });

test("a take says who recorded it, and says so when nobody can", () => {
  const root = takes({
    261224100000: person("ada@tail.example"), 261224100100: person("grace@tail.example", { name: "Grace", named_by: "miadi", person: GRACE }),
    261224100200: null, 261224100300: { source: { unsigned: true } }, 261224100400: person("mary@tail.example"),
  });
  const said = (take, options) => speakerOf(root, take, { env: HOST, ...options });
  assert.deepEqual(said("261224100000"), { login: "ada@tail.example", name: "Ada", by: "host" }, "a take from before names were kept");
  assert.deepEqual(said("261224100100"), { login: "grace@tail.example", name: "Grace", by: "miadi", person: GRACE });
  assert.equal(said("261224100200"), null);
  assert.equal(said("261224100300").unsigned, true);
  assert.deepEqual(said("261224100400"), { login: "mary@tail.example", name: "mary@tail.example", by: "login" });
  // Where a conversation names two people, a take that names nobody is nobody's, never the first person's.
  assert.equal(said("261224100200", { people: [{ name: "Ada" }, { name: "Grace" }] }).unsigned, true);
  const ids = ["261224100000", "261224100100", "261224100200", "261224100300", "261224100400"];
  assert.deepEqual(byPerson(ids, (id) => said(id), "Ada").map((group) => [group.name, group.items]), [
    ["Ada", [ids[0], ids[2]]], ["Grace", [ids[1]]], ["someone not named", [ids[3]]], ["mary@tail.example", [ids[4]]],
  ]);
  assert.deepEqual([namesOf(["Ada"]), namesOf(["Ada", "Grace"]), namesOf(["Ada", "Grace", "Mary"])], ["Ada", "Ada and Grace", "Ada, Grace and Mary"]);
});

test("a host that has not said which login is its person's takes nobody for a stranger", () => {
  const root = takes({ 261224100000: person("ada@tail.example"), 261224100100: person("mary@tail.example", { name: "Mary S", named_by: "tailscale", host_checked: true }) });
  const env = { MIADI_MIA_COMPANION_PERSON_NAME: "Ada" };
  const ada = speakerOf(root, "261224100000", { env });
  assert.deepEqual(ada, { login: "ada@tail.example", name: "ada@tail.example", by: "login", maybeHost: true }, "nor for Ada: nobody said so");
  assert.equal(isOneOfThem({ home: root, conversation: { people: [{ name: "Ada" }] } }, ada), null);
  // The service that kept the take knew Ada's logins, though this process does not.
  const mary = speakerOf(root, "261224100100", { env });
  assert.equal(mary.maybeHost, undefined);
  assert.equal(isOneOfThem({ home: root, conversation: { people: [{ name: "Ada" }] } }, mary), false);
});

test("a login none of the ceremony's people is known by is told apart from theirs", () => {
  const home = takes({});
  const grace = { login: "grace@tail.example", name: "Grace", by: "miadi", person: GRACE };
  const mary = { login: "mary@tail.example", name: "Mary S", by: "tailscale" };
  assert.equal(isOneOfThem({ home }, mary), null, "nobody is named there");
  mkdirSync(join(home, "ceremonies", CEREMONY), { recursive: true });
  writeFileSync(join(home, "ceremonies", CEREMONY, "notes.md"), `**Opened:** 2026-12-24T10:00:00.000Z by Mia through miadi:/api/chronicle/episodes/${EPISODE}/circle\n**Participants:** node:human:0:ada, ${GRACE}\n`);
  assert.deepEqual([isOneOfThem({ home }, grace), isOneOfThem({ home }, mary)], [true, false]);
  assert.equal(isOneOfThem({ home }, { login: "ada@tail.example", name: "Ada", by: "host" }), true);
  const conversation = { ceremony: CEREMONY, people: [{ name: "Mary S" }] };
  assert.equal(isOneOfThem({ home, conversation }, mary), false, "a display name is whatever its owner typed: it opens nothing");
  assert.equal(isOneOfThem({ home, conversation: { people: [{ name: "Grace" }] } }, grace), true);
});
