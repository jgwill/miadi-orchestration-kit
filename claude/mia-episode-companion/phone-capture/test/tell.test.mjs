// Telling a person that something is there for them (../tell.mjs, jgwill/miadi-orchestration-kit#337). No mail leaves here:
// Miadi's door is played by the test.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { miadiMail, nextFor, notice, tellRecords } from "../tell.mjs";

const at = (minutes) => new Date(Date.UTC(2026, 0, 1, 10, minutes)).toISOString(), ms = (minutes) => Date.parse(at(minutes));
const thing = (minutes, from = "Orpheus") => ({ message: `reply:${minutes}`, from, at: at(minutes) });

test("one mail leaves when they stayed away, and no other until they come back", () => {
  const choice = { seen: at(0), told: "" };
  const after = (now, more = {}, things = [thing(10)], looked = 0) => nextFor({ ...choice, ...more }, things, { now: ms(now), looked: looked && ms(looked) });
  assert.equal(after(11).act, "", "they may still be coming");
  assert.deepEqual(after(12), { act: "tell", thing: thing(10) });
  assert.equal(after(12, {}, [thing(10)], 10).act, "seen", "they were on the page when it came");
  assert.equal(after(40, { told: at(12) }, [thing(10), thing(30)]).act, "", "one mail stands");
  assert.equal(after(40, { told: at(12) }, [thing(10), thing(30)], 20).act, "tell", "they came back at 20, and something came at 30");
  assert.equal(after(60, { told: at(12), seen: at(50) }, [thing(10), thing(30)]).act, "", "they saw both");
  assert.equal(after(60, { seen: at(20) }, [thing(10)]).act, "", "what was there before they chose it is not told");
  assert.equal(after(60, {}, []).act, "");
});

test("the choice is kept by its lines, for each person and each conversation", () => {
  const tell = tellRecords(join(mkdtempSync(join(tmpdir(), "tell-")), "tell"));
  const [here, there] = ["2026-01-01-episode-1-a", "2026-01-01-episode-2-b"];
  assert.deepEqual([tell.of(here, "grace@tail.example"), tell.everyone(), tell.sent("x")], [null, [], null]);
  tell.write("on", { place: here, login: "Grace@tail.example" }, { person: "node:1", page: "https://page.example" });
  tell.write("on", { place: here, login: "ada@tail.example" }, { person: "node:2", page: "https://page.example" });
  assert.equal(tell.of(here, "grace@tail.example").person, "node:1");
  assert.equal(tell.of(there, "grace@tail.example"), null);
  const told = tell.write("told", { place: here, login: "grace@tail.example" }, { message: "reply:a" });
  assert.equal(tell.of(here, "grace@tail.example").told, told.at);
  assert.deepEqual([tell.sent(told.id).place, tell.sent(told.id).message], [here, "reply:a"]);
  tell.write("off", { place: here, login: "grace@tail.example" });
  assert.deepEqual(tell.everyone().map((one) => one.login), ["ada@tail.example"]);
});

test("what leaves says from whom and where, and Miadi is told the person, never an address", async () => {
  const said = notice({ from: "Orpheus", link: "https://page.example/t/1" });
  assert.equal(said.subject, "Something is there for you, from Orpheus");
  assert.match(said.text, /^Orpheus left something for you in your conversation\.\n\nhttps:\/\/page\.example\/t\/1\n/);
  const asked = [];
  const mail = (response, env = { MIADI_ACCOUNT_TOKEN: "t", MIADI_API_URL: "http://miadi.invalid/" }) => miadiMail({ env, fetchImpl: async (url, init) => { asked.push([url, JSON.parse(init.body)]); if (!response) throw new Error("away"); return new Response(JSON.stringify(response), { status: response.delivery?.sent ? 201 : 502 }); } });
  assert.equal(await mail({ delivery: { sent: true } })({ person: "node:human:1", ...said }), true);
  assert.deepEqual(asked[0], ["http://miadi.invalid/api/identity/people/node%3Ahuman%3A1/mail", said]);
  assert.equal(await mail({ delivery: { sent: false, reason: "grace@home.example refused" } })({ person: "node:human:1", ...said }), false);
  assert.equal(await mail(null)({ person: "node:human:1", ...said }), false);
  assert.equal(await mail({ delivery: { sent: true } }, {})({ person: "node:human:1", ...said }), false, "no token, nothing is asked");
  assert.equal(asked.length, 3);
});
