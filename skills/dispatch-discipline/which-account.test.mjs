import { test } from "node:test";
import assert from "node:assert/strict";
import { place, room } from "./which-account.mjs";

const NOW = Date.parse("2026-12-23T11:24:00Z");
const usage = (five, week, resets = "2026-12-23T16:20:00Z") => ({ subscriptions: [{ program: "claude", state: "signed-in", windows: [
  { name: "5h", used_percent: five, resets_at: resets }, { name: "week", used_percent: week, resets_at: "2026-12-28T09:00:00Z" }] }] });
const given = (r) => Object.fromEntries(r.accounts.map((a) => [a.name, a.given]));

test("three sessions are shared between two accounts, never all in one", () => {
  const r = place([{ name: "jgi", usage: usage(0, 40) }, { name: "mia", usage: usage(5, 64) }], 3, 25, NOW);
  assert.deepEqual(given(r), { jgi: 2, mia: 1 });
  assert.equal(r.waiting, 0);
});

test("an account at its limit gets none", () => {
  const r = place([{ name: "jgi", usage: usage(100, 51) }, { name: "mia", usage: usage(11, 65) }], 2, 25, NOW);
  assert.deepEqual(given(r), { jgi: 0, mia: 2 });
});

test("a session no account has room for waits, and the next reset is named", () => {
  const r = place([{ name: "jgi", usage: usage(100, 51) }, { name: "mia", usage: usage(70, 65, "2026-12-23T17:50:00Z") }], 1, 25, NOW);
  assert.equal(r.waiting, 1);
  assert.equal(r.next, "2026-12-23T16:20:00Z");
});

test("a window whose reset has passed counts as empty", () => {
  assert.equal(room(usage(100, 51, "2026-12-23T11:20:00Z"), NOW).five, 0);
});

test("an account whose week is spent, or that cannot be read, gets none", () => {
  const r = place([{ name: "spent", usage: usage(0, 97) }, { name: "unread", usage: null }, { name: "mia", usage: usage(0, 65) }], 1, 25, NOW);
  assert.deepEqual(given(r), { spent: 0, unread: 0, mia: 1 });
});
