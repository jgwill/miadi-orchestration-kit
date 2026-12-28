// The world of the ceremony tests: the real hooks, a stub of Miadi's participation doors on a local port, and a tmux
// server of their own (jgwill/Miadi#1124). Read by ../session-ceremony.test.mjs and ../session-comes-back.test.mjs.
import { after } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const PLUGIN = dirname(dirname(dirname(fileURLToPath(import.meta.url))));
export const HOOKS = join(PLUGIN, "hooks", "claude_hooks");
export const CEREMONY = "00000000-0000-4000-8000-000000001124";
export const KEY = "mwt_test-account-key-of-session-ceremony";
const work = mkdtempSync(join(tmpdir(), "session-ceremony-"));
/** The stub answers late on a busy machine, and a late answer is not what these tests are about. */
const PATIENCE = "60000";
const servers = [];
const killers = [];

/** One test's own world: a home, a capture root and a stub of Miadi, so the tests run side by side. */
export async function world() {
  const home = mkdtempSync(join(work, "home-"));
  const root = mkdtempSync(join(work, "root-"));
  mkdirSync(join(home, ".claude", "sessions"), { recursive: true });
  const w = { home, root, store: [], asked: [], base: "", closed: false, away: false, slow: 0, held: null };
  const server = createServer(async (request, response) => {
    let raw = "";
    for await (const chunk of request) raw += chunk;
    const body = raw ? JSON.parse(raw) : undefined;
    const url = new URL(request.url, "http://stub");
    if (w.closed) return request.socket.destroy();
    w.asked.push({ method: request.method, path: url.pathname, body });
    const send = (status, value) => response.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(value));
    if (w.held) await w.held;
    if (w.slow) await new Promise((resolve) => setTimeout(resolve, w.slow));
    if (w.away) return send(502, { error: "wheel could not be reached", store: "chronicle-wheel" });
    if (request.headers.authorization !== `Bearer ${KEY}`) return send(401, { error: "Sign in first" });
    if (request.method === "GET") return send(200, { participations: w.store.filter((p) => p.session.session_id === url.searchParams.get("session_id")) });
    const ceremony = /^\/api\/ceremony\/([^/]+)\/participations$/.exec(url.pathname)?.[1];
    if (ceremony === "private") return send(403, { error: "This ceremony's circle is not open to you" });
    if (request.method === "POST") {
      const held = w.store.find((p) => p.ceremony_id === ceremony && p.session.session_id === body.session.session_id);
      if (held) return send(200, { participation: held, existing: true });
      const participation = { ...body, id: `${ceremony}/p${w.store.length + 1}`, ceremony_id: ceremony };
      w.store.push(participation);
      return send(201, { participation });
    }
    const one = w.store.find((p) => p.id === body.participation);
    if (one.of === "another voice") return send(403, { error: "A participation is changed by the voice it speaks as, or by an admin" });
    const { participation, reason, session, ...fields } = body;
    Object.assign(one, fields, { session: { ...one.session, ...session }, reason });
    for (const key of Object.keys(one)) if (one[key] === null) delete one[key];
    send(200, { participation: one, changed: true });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  servers.push(server);
  w.base = `http://127.0.0.1:${server.address().port}`;
  /** Runs a hook as Claude Code does, and answers what it printed. The parent is `node`, no claude, so its line has no argv. */
  function hook(script, input, env = {}, args = [], killAfter = 0) {
    return new Promise((resolve) => {
      const child = spawn("bash", [join(HOOKS, script), ...args], {
        detached: killAfter > 0,
        env: { ...w.seat, PATH: process.env.PATH, HOME: home, CLAUDE_SESSIONDATA_ROOT: root, MIADI_API_URL: w.base, MIADI_ACCOUNT_TOKEN: KEY, MIADI_DOOR_TIMEOUT_MS: PATIENCE, XDG_STATE_HOME: join(home, "state"), MIADI_STEERING_LEDGER: "off", ...env },
        stdio: ["pipe", "pipe", "pipe"],
      });
      if (killAfter) setTimeout(() => process.kill(-child.pid, "SIGKILL"), killAfter);
      let out = "";
      child.stdout.on("data", (chunk) => (out += chunk));
      child.on("close", (code) => resolve({ code, out }));
      child.stdin.end(JSON.stringify(input));
    });
  }
  const lines = (session) => (existsSync(join(root, session, "_terminal_binding.jsonl")) ? readFileSync(join(root, session, "_terminal_binding.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l)) : []);
  const start = async (session, env = {}, source = "startup") => {
    const input = { session_id: session, cwd: "/tmp", source, hook_event_name: "SessionStart" };
    // Claude Code runs a SessionStart's hooks side by side.
    const [capture, ceremony] = await Promise.all([hook("session_start_hook.sh", input, env), hook("session_ceremony.sh", input, env, ["start"])]);
    assert.equal(capture.out, "");
    assert.equal(ceremony.code, 0);
    return ceremony.out ? JSON.parse(ceremony.out).hookSpecificOutput.additionalContext : "";
  };
  const prompt = (session) => hook("user_prompt_submit_hook.sh", { session_id: session, cwd: "/tmp", hook_event_name: "UserPromptSubmit", prompt: "Read the brief." });
  const stop = (session, reason = "prompt_input_exit") => hook("session_end_hook.sh", { session_id: session, cwd: "/tmp", hook_event_name: "SessionEnd", reason });
  const log = (session) => (existsSync(join(root, session, "_session_ceremony.log")) ? readFileSync(join(root, session, "_session_ceremony.log"), "utf8") : "");
  /** The participation script, as a session or a person runs it. */
  const run = (session, ...args) => new Promise((resolve) => {
    const child = spawn(process.execPath, [join(PLUGIN, "scripts", "session-participation.mjs"), ...args], { env: { PATH: process.env.PATH, HOME: home, MIADI_API_URL: w.base, MIADI_ACCOUNT_TOKEN: KEY, MIADI_DOOR_TIMEOUT_MS: PATIENCE, CLAUDE_CODE_SESSION_ID: session } });
    let out = "";
    child.stdout.on("data", (c) => (out += c));
    child.stderr.on("data", (c) => (out += c));
    child.on("close", (code) => resolve({ code, out }));
  });
  /** A tmux server of its own, holding one session: the hooks run in its pane until the next call, or `reboot()`. */
  const tmux = (...args) => execFileSync("tmux", ["-S", join(home, "tmux"), "-f", "/dev/null", ...args], { encoding: "utf8", env: { PATH: process.env.PATH, HOME: home } }).trim();
  const boot = (name) => {
    tmux("new-session", "-d", "-s", name, "sleep 600");
    if (!w.seat) killers.push(() => tmux("kill-server"));
    const [pid, pane] = tmux("display-message", "-p", "-t", name, "#{pid} #{pane_id}").split(" ");
    w.seat = { TMUX: `${join(home, "tmux")},${pid},0`, TMUX_PANE: pane };
  };
  const reboot = (name) => { tmux("kill-server"); boot(name); };
  /** Resolves once no detached try holds the session's lock. */
  const idle = (session) => new Promise((resolve) => spawn("flock", [join(root, session, ".ceremony.lock"), "true"], { stdio: "ignore" }).on("close", () => resolve(true)));
  return Object.assign(w, { hook, idle, lines, log, run, tmux, boot, reboot, start, prompt, stop });
}

after(async () => {
  for (const kill of killers) try { kill(); } catch { /* it ended already */ }
  await Promise.all(servers.map((server) => new Promise((resolve) => server.close(resolve))));
  rmSync(work, { recursive: true, force: true });
});

/** The end and the first prompt are written by a detached copy: wait for what they do, up to two minutes on a busy machine. */
export async function until(what, check) {
  for (let i = 0; i < 1200; i++) {
    if (await check()) return;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  assert.fail(`never: ${what}`);
}
