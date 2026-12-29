// node --test claude/mia-episode-companion/scripts/seat-box.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { ADDRESS_STILL_MS, boxOff, isAddressAlone, seatBox, sendLeftText, sendNow, undimmed } from "./seat-box.mjs";

const rule = "\x1b[38;5;244m" + "─".repeat(40);
const screen = (rows, { over = "", foot = "  ⏵⏵ bypass permissions on" } = {}) => ["● an answer", "", `${rule}${over}`, ...rows, rule, `\x1b[38;5;211m${foot}\x1b[39m`].join("\n");
const typed = (text) => screen(text.split("\n").map((row, i) => (i ? `  ${row}` : `\x1b[38;5;248m❯\u00a0\x1b[39m${row}`)));

// A seat: its box, the keys pressed in it, and what Enter does.
function seat(text, { command = "claude", lastKey = 0, enter = true, draw = typed } = {}) {
  const at = { text, lastKey, now: 1_000_000_000_000, sent: [], enters: 0, screen: null };
  at.tmux = (args) => {
    if (args[0] === "display-message") return `${command}\t$1\n`;
    if (args[0] === "list-clients") return at.lastKey ? `${Math.floor(at.lastKey / 1000)}\n` : "";
    if (args[0] === "capture-pane") return at.screen ?? draw(at.text);
    assert.deepEqual(args, ["send-keys", "-t", "%7", "Enter"]);
    at.enters += 1;
    if (enter) { at.sent.push(at.text); at.text = ""; }
    return "";
  };
  at.options = { pane: "%7", tmux: at.tmux, now: () => at.now, sleep: async (ms) => { at.now += ms; at.after?.(); }, env: {} };
  return at;
}

test("the box is read as typed: its rows, an empty one, a part of a long text, and none on a dialog", () => {
  assert.deepEqual(seatBox(typed("look at this\n/etc/claude-code")), { text: "look at this\n/etc/claude-code", partial: false });
  assert.deepEqual(seatBox(typed("")), { text: "", partial: false });
  assert.deepEqual(seatBox(screen(["  the last row"], { over: " ↑ 5 more ──" })), { text: "the last row", partial: true });
  assert.equal(seatBox("Do you want to proceed?\n❯ 1. Yes\n  2. No"), null);
  assert.equal(seatBox(screen(["mia@gaia:~$ claude"])), null, "a row something else printed");
});

test("dim text is a suggestion, never the person's words; a colour's arguments are no dim", () => {
  assert.equal(undimmed("\x1b[2mrun the tests\x1b[22m now"), " now");
  assert.equal(undimmed("\x1b[38;5;2mgreen\x1b[39m"), "green");
  assert.equal(undimmed("\x1b[38;2;2;2;2mdark\x1b[0m"), "dark");
  assert.deepEqual(seatBox(screen(["\x1b[38;5;248m❯\u00a0\x1b[39m\x1b[2mrun the tests\x1b[22m"])), { text: "", partial: false });
  // What the box shows once a text was sent in the middle of a turn, as Claude Code 2.1.357 draws it (gaia, 2026-12-23).
  assert.deepEqual(seatBox(screen(["\x1b[38;5;248m❯\u00a0\x1b[2m\x1b[39mPress up to edit queued messages\x1b[0m"])), { text: "", partial: false });
});

test("a text left for a minute is sent with one Enter, never at the first look", async () => {
  const s = seat("read these paths");
  const memory = new Map();
  assert.equal((await sendLeftText({ ...s.options, memory })).state, "typing");
  s.now += 30_000;
  assert.equal((await sendLeftText({ ...s.options, memory })).state, "typing");
  s.now += 31_000;
  assert.deepEqual(await sendLeftText({ ...s.options, memory }), { state: "sent", text: "read these paths", partial: false });
  assert.deepEqual([s.enters, s.sent], [1, ["read these paths"]]);
  assert.equal(await sendLeftText({ ...s.options, memory }), null);
});

test("an address alone waits ten minutes for its words, and goes at once with a take", async () => {
  const address = "miadi-tmux://mia@gaia/a-session-with-a-draft";
  const s = seat(address);
  const memory = new Map();
  await sendLeftText({ ...s.options, memory });
  s.now += 5 * 60_000;
  assert.equal((await sendLeftText({ ...s.options, memory })).state, "typing", "its author is still saying what it is for");
  s.text = `${address} is a draft of mine`;
  await sendLeftText({ ...s.options, memory });
  s.now += 61_000;
  assert.equal((await sendLeftText({ ...s.options, memory })).state, "sent", "with its words it is a message like another");
  const left = seat(address);
  const other = new Map();
  await sendLeftText({ ...left.options, memory: other });
  left.now += ADDRESS_STILL_MS + 1_000;
  assert.equal((await sendLeftText({ ...left.options, memory: other })).state, "sent", "left for good, it still arrives");
  const recorded = seat(address);
  assert.equal((await sendNow(recorded.options)).state, "sent", "the recording says what it is for");
});

test("what is an address alone, and what is a word", () => {
  for (const text of ["miadi-tmux://mia@gaia/x", "miadi-chronicle://587", "mia@eury:/srv/miadi/shared", "owner/repo", "https://example.org/a-long-\npage", "a/b\nc/d"]) assert.ok(isAddressAlone(text), text);
  for (const text of ["yes", "go", "ok:", "merci!", "look at a/b", "yes\nplease", "read\nhttps://example.org now"]) assert.ok(!isAddressAlone(text), text);
});

test("a text still being written is left: it changed, or a key was pressed", async () => {
  const s = seat("read these");
  const memory = new Map();
  await sendLeftText({ ...s.options, memory });
  s.now += 61_000;
  s.text = "read these paths";
  assert.equal((await sendLeftText({ ...s.options, memory })).state, "typing", "changed since the last look");
  s.now += 61_000;
  s.lastKey = s.now - 10_000;
  assert.equal((await sendLeftText({ ...s.options, memory })).state, "typing", "a key ten seconds ago, the cursor moving say");
  s.now += 60_000;
  assert.equal((await sendLeftText({ ...s.options, memory })).state, "sent");
});

test("a command is held unless asked for, and so is a text under the usage limit", async () => {
  for (const text of ["/exit", "! rm -r build"]) {
    const s = seat(text);
    assert.deepEqual(await sendNow(s.options), { state: "held", why: "it is a command", text, partial: false });
    assert.equal(s.enters, 0);
    assert.equal((await sendNow({ ...s.options, commands: true })).state, "sent");
  }
  const s = seat("go on", { draw: (text) => typed(text).replace("⏵⏵ bypass permissions on", "Usage limit reached") });
  assert.equal((await sendNow(s.options)).why, "the usage limit holds");
  assert.equal(s.enters, 0);
});

test("a path is a command only at the start of the text, and a part of a long text that begins with one is sent", async () => {
  const s = seat("see\n/etc/claude-code/skills");
  assert.equal((await sendNow(s.options)).state, "sent");
  const long = seat("/etc/claude-code/skills", { draw: (text) => (text ? screen([`  ${text}`], { over: " ↑ 5 more ──" }) : typed("")) });
  assert.deepEqual(await sendNow(long.options), { state: "sent", text: "/etc/claude-code/skills", partial: true });
});

test("a text Enter does not send is pressed three times, then named", async () => {
  const s = seat("stays", { enter: false });
  const memory = new Map();
  const states = [];
  for (let i = 0; i < 7; i += 1) { states.push((await sendLeftText({ ...s.options, memory })).state); s.now += 61_000; }
  assert.deepEqual([states[0], new Set(states.slice(1)), s.enters], ["typing", new Set(["stuck"]), 3]);
});

test("nothing is pressed in a shell, on a dialog, with no pane, or turned off", async () => {
  const shell = seat("ls", { command: "bash" });
  assert.equal(await sendNow(shell.options), null);
  const dialog = seat("x");
  dialog.screen = "Do you want to proceed?\n❯ 1. Yes";
  assert.equal(await sendNow(dialog.options), null);
  assert.equal(await sendNow({ ...dialog.options, pane: undefined }), null);
  const off = seat("x");
  assert.equal(await sendNow({ ...off.options, env: { MIADI_SEAT_BOX: "0" } }), null);
  assert.ok(boxOff({ MIADI_SEAT_BOX: "off" }) && !boxOff({}));
  assert.equal(shell.enters + dialog.enters + off.enters, 0);
});

test("when a take arrives the text goes in after five seconds, unless its author is still writing", async () => {
  const s = seat("with the take");
  const before = s.now;
  assert.equal((await sendNow(s.options)).state, "sent");
  assert.ok(s.now - before < 10_000);
  const writing = seat("with the");
  writing.after = () => { writing.text = "with the take"; };
  assert.equal((await sendNow(writing.options)).state, "typing");
  assert.equal(writing.enters, 0);
});
