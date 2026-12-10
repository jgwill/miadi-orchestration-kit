import { test } from "node:test";
import assert from "node:assert/strict";
import { measure, price, avoided } from "./context-cost.mjs";

const line = (id, at, u, tools = []) => JSON.stringify({
  type: "assistant", timestamp: at,
  message: { id, usage: u, content: tools.map((name) => ({ type: "tool_use", name })) },
});

test("counts each message id once and finds the largest jump", () => {
  const lines = [
    line("a", "2026-12-10T17:00:00Z", { input_tokens: 10, cache_creation_input_tokens: 1000, cache_read_input_tokens: 0, output_tokens: 50 }),
    line("a", "2026-12-10T17:00:00Z", { input_tokens: 10, cache_creation_input_tokens: 1000, cache_read_input_tokens: 0, output_tokens: 50 }, ["Bash"]),
    line("b", "2026-12-10T17:01:00Z", { input_tokens: 5, cache_creation_input_tokens: 9000, cache_read_input_tokens: 1010, output_tokens: 20 }, ["Skill"]),
    line("c", "2026-12-10T17:02:00Z", { input_tokens: 5, cache_creation_input_tokens: 100, cache_read_input_tokens: 10015, output_tokens: 20 }),
  ];
  const m = measure(lines, { jumps: 1 });
  assert.equal(m.calls, 3);
  assert.equal(m.cache_read, 11025);
  assert.equal(m.last_context, 10120);
  assert.equal(m.largest_jumps[0].added, 9005);
  assert.deepEqual(m.largest_jumps[0].after_tools, ["Bash"]);
});

test("--since keeps the later calls only", () => {
  const lines = [
    line("a", "2026-12-10T17:00:00Z", { input_tokens: 1, cache_read_input_tokens: 100, output_tokens: 1 }),
    line("b", "2026-12-10T18:00:00Z", { input_tokens: 1, cache_read_input_tokens: 200, output_tokens: 1 }),
  ];
  assert.equal(measure(lines, { since: "2026-12-10T17:30:00Z" }).calls, 1);
});

test("--since with an offset names the same instant as UTC, and jumps stay inside the window (#225)", () => {
  const lines = [
    line("a", "2026-12-10T16:00:00Z", { input_tokens: 1, cache_read_input_tokens: 100, output_tokens: 1 }),
    line("b", "2026-12-10T16:30:00Z", { input_tokens: 1, cache_read_input_tokens: 50000, output_tokens: 1 }),
    line("c", "2026-12-10T18:20:00Z", { input_tokens: 1, cache_read_input_tokens: 50100, output_tokens: 1 }),
    line("d", "2026-12-10T18:25:00Z", { input_tokens: 1, cache_read_input_tokens: 50400, output_tokens: 1 }),
  ];
  const m = measure(lines, { since: "2026-12-10T13:17:41-05:00", jumps: 5 });
  assert.equal(m.calls, 2);
  assert.equal(m.largest_jumps.length, 1);
  assert.equal(m.largest_jumps[0].added, 300);
  assert.throws(() => measure(lines, { since: "yesterday-ish" }));
});

test("price and avoided use dollars per million", () => {
  assert.equal(price({ input: 0, cache_write: 1e6, cache_read: 1e6, output: 0 }), 4.2);
  // 10,000 tokens kept out, 32 later calls: written once at $4/M, re-read 32 times at $0.20/M
  assert.equal(avoided(10000, 32), 0.104);
});
