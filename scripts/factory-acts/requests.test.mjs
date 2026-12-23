import assert from "node:assert/strict";
import { test } from "node:test";
import { isSiteTest, requestsOf, shapeOf } from "./requests.mjs";

const read = (command) => requestsOf(command).map((r) => `${r.service} ${r.method} ${shapeOf(r.path)}`);

test("a plain request, its method from the data it sends", () => {
  assert.deepEqual(read(`curl -s -H "Authorization: Bearer $T" "$MIADI_API_URL/api/identity/people?q=Iggy" | jq .`), ["site GET /api/identity/people"]);
  assert.deepEqual(read(`curl -s -X POST http://127.0.0.1:3335/api/chronicle/episodes/596/rispecs --data @x.json`), ["site POST /api/chronicle/episodes/:id/rispecs"]);
  assert.deepEqual(read(`curl -s localhost:3335/api/circles -d '{"name":"x"}'`), ["site POST /api/circles"]);
});

test("the helper of a Code Mode script, its method and path given as arguments", () => {
  const helper = `sh -c 'printf %s "$2" | curl -s -w "\\n%{http_code}" -X "$0" -H "Authorization: Bearer $T" --data-binary @- "http://127.0.0.1:3335$1"' 'POST' '/api/circles/circle:1796318877213:itgzuc/members' '{"person_id":"x"}'`;
  assert.deepEqual(read(helper), ["site POST /api/circles/:id/members"]);
  const quoted = `sh -c 'curl -s -w '\\''\\nHTTP %{http_code}'\\'' -X POST --data-binary @"$0" "http://127.0.0.1:3335/api/screenwalks/registrations/$1/followups$2"' '/tmp/act.json' '2612021410' '/fu-4' ''`;
  assert.deepEqual(read(quoted), ["site POST /api/screenwalks/registrations/:id/followups/:id"]);
});

test("a base held in a variable, and a loop over paths", () => {
  assert.deepEqual(read(`B=http://127.0.0.1:3335; for p in circles foundations; do curl -s "$B/api/$p"; done`), ["site GET /api/circles", "site GET /api/foundations"]);
});

test("a program in JavaScript or Python", () => {
  assert.deepEqual(read(`node -e 'const r = await fetch("http://localhost:3335/api/identity/people?limit=9", { headers: {} })'`), ["site GET /api/identity/people"]);
  assert.deepEqual(read("node - <<'E'\nconst B = \"http://127.0.0.1:3335\"\nawait fetch(`${B}/api/circles`, { method: \"POST\", body })\nE"), ["site POST /api/circles"]);
});

test("what is written, searched or said is not a request", () => {
  assert.deepEqual(read(`cat > notes.md <<'E'\ncurl http://127.0.0.1:3335/api/circles\nE`), []);
  assert.deepEqual(read(`grep -rn "curl http://127.0.0.1:3335/api/circles" docs`), []);
});

test("another service of the host is not the factory", () => {
  assert.deepEqual(read(`curl -s "localhost:8084/api/v1/orders/list"`), []);
  assert.deepEqual(read(`curl -s http://127.0.0.1:33350/api/circles`), []);
});

test("a request that only asks whether the site answers is a test", () => {
  const all = (c) => requestsOf(c).every(isSiteTest);
  assert.ok(all(`curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:3335/api/circles`));
  assert.ok(all(`curl -s http://127.0.0.1:3335/api/health`));
  assert.ok(all(`curl -s http://127.0.0.1:3335/chronicle/587`));
  assert.ok(!all(`curl -s http://127.0.0.1:3335/api/circles`));
});
