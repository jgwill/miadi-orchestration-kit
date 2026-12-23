// node --test skills/miadi-run/*.test.mjs
// The drafts verb against a draft log shaped as tide writes it (ironsilk 0.9.53), with a provider and
// an episode door held in memory. Episode 548, pre-session-draft-event.md, D3 and D4.

import { test } from "node:test"
import assert from "node:assert/strict"
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { draftEpisodes, draftPromptName, main, tlidOf, warnings } from "./miadi-run.mjs"

const SESSION = "t1-draft-follow-2610310900"
const NAME = `miadiRun-2610310442-${SESSION}-presession`
const EPISODE = "2026-09-27-episode-548-before-choosing-a-broker"
const CEREMONY = "51f2a8d4-64d1-46b7-a92d-9f87f1f00766"
const SESSION_ID = "8485453b-697e-4fbc-b108-8652c453f4b5"
// the rules tide applies to captures, as tide-contract publishes them
const RULES = [process.env.MIADI_SECRET_RULES, "/a/src/Miadi/packages/tide-contract/schema/secret-redaction.json"].find((f) => f && existsSync(f))

function world() {
  const root = mkdtempSync(join(tmpdir(), "miadi-run-drafts-"))
  mkdirSync(join(root, "navigator", "drafts"), { recursive: true })
  mkdirSync(join(root, "chronicle", EPISODE), { recursive: true })
  mkdirSync(join(root, "sessiondata", "data"), { recursive: true })
  const prompts = {}, traces = {}, calls = [], held = []
  // what a test changes about the world: the clock, how the provider reads, writes and opens a trace,
  // and whether the episode door is up
  const set = { now: "2026-10-31T09:00:00Z", reads: 200, refuses: null, stores: (text) => text, traceOpens: true, door: true, onRun: null }
  const deps = {
    env: {
      MIADI_HOME: join(root, "navigator"),
      MIADI_RUN_HOME: join(root, "missions"),
      MIADI_ENV_FILE: join(root, "no.env"),
      ENG_LANGFUSE_PUBLIC_KEY: "pk-lf-FAKE",
      ENG_LANGFUSE_SECRET_KEY: "sk-lf-FAKE",
      ENG_LANGFUSE_BASE_URL: "http://lf",
      MIADI_API_URL: "http://api",
      MIADI_CHRONICLE_ROOT: join(root, "chronicle"),
      MIADI_CHRONICLE_MW_URL: "http://mw",
      CLAUDE_SESSIONDATA_ROOT: join(root, "sessiondata"),
      MIADI_SECRET_RULES: RULES,
    },
    now: () => new Date(set.now),
    run: (cmd, args) => {
      calls.push([cmd, ...args])
      set.onRun?.(args)
      const flag = (n) => args[args.indexOf(n) + 1]
      if (args[1] === "prompts" && args[2] === "create") {
        const refused = set.refuses?.(flag("--prompt"))
        if (refused) return { status: 1, stdout: "", stderr: refused }
        ;(prompts[flag("--name")] ??= []).push(set.stores(flag("--prompt")))
      }
      if (args[1] === "traces" && args[2] === "create") {
        if (!set.traceOpens) return { status: 1, stdout: "", stderr: "the export failed" }
        traces[flag("--trace-id")] = { name: flag("--name"), session: flag("--session-id") }
        return { status: 0, stdout: JSON.stringify({ success: true, traceId: flag("--trace-id"), rootObservationId: "root-1" }, null, 2), stderr: "" }
      }
      return { status: 0, stdout: "ok", stderr: "" }
    },
    fetch: async (url, init = {}) => {
      const u = new URL(url)
      const answer = (status, body) => ({ status, ok: status < 300, json: async () => body, headers: { get: () => null } })
      if (u.pathname === "/api/public/v2/prompts") {
        const name = u.searchParams.get("name")
        return answer(200, { data: prompts[name] ? [{ name, versions: prompts[name].map((_, i) => i + 1), labels: [], type: "text" }] : [] })
      }
      const p = u.pathname.match(/^\/api\/public\/v2\/prompts\/(.+)$/)
      if (p) {
        const name = decodeURIComponent(p[1]), v = Number(u.searchParams.get("version"))
        return prompts[name]?.[v - 1] !== undefined ? answer(200, { name, version: v, type: "text", prompt: prompts[name][v - 1], labels: [] }) : answer(404, null)
      }
      // Langfuse v4: a trace is read as its observation rows; the deprecated trace read is refused
      if (u.pathname.startsWith("/api/public/traces")) throw new Error(`deprecated Langfuse read: ${u.pathname}`)
      if (u.pathname === "/api/public/v2/observations") {
        if (set.reads === "unreachable") throw new TypeError("fetch failed")
        if (set.reads !== 200) return answer(set.reads, null)
        const id = u.searchParams.get("traceId")
        return answer(200, { data: traces[id] ? [{ id: "root-1", traceId: id, parentObservationId: null, startTime: "2026-10-31T08:48:37Z", name: traces[id].name, traceName: traces[id].name, sessionId: traces[id].session }] : [], meta: {} })
      }
      if (u.pathname === `/api/ceremonies/${CEREMONY}`) return answer(200, { ceremony: { id: CEREMONY, episode_path: EPISODE, type: "talking_circle" } })
      const e = u.pathname.match(/^\/api\/chronicle\/episodes\/([^/]+)\/tracing$/)
      if (e && !set.door) throw new TypeError("fetch failed")
      if (e && init.method === "POST") { held.push({ episode: e[1], ...JSON.parse(init.body) }); return answer(201, { ok: true }) }
      return answer(404, null)
    },
  }
  const log = join(root, "navigator", "drafts", "events.jsonl")
  let n = 0
  const write = (state, payload, extra = {}) => {
    n += 1
    const id = `tdev:17933700${String(n).padStart(5, "0")}:0000000${n}`
    appendFileSync(log, JSON.stringify({ id, schema_version: "0.1.0", event_type: `tide.draft.${state}`, source: { kind: "terminal", system: "tide", instance: "gaia" },
      subject: { kind: "draft", id: "draft:fc4b1bcbc582" }, occurred_at: "2026-10-31T08:43:16+00:00", observed_at: "2026-10-31T08:43:16+00:00",
      actor: { kind: "person", id: "node:human:1789710466321:95nnhl" }, correlation_id: "draft:fc4b1bcbc582", idempotency_key: id,
      privacy: { classification: "internal", content_included: state === "versioned" }, payload: { pane: "mctgo-2610310442:0.0", kind: "mctgo", ...payload }, ...extra }) + "\n")
    return id
  }
  const stateFile = join(root, "missions", "drafts-follow.json")
  const state = () => JSON.parse(readFileSync(stateFile, "utf8"))
  return { root, deps, prompts, traces, calls, held, write, log, set, stateFile, state }
}

test("a draft's prompt is named after its mctgo session's minute and the session it names", () => {
  assert.equal(draftPromptName({ kind: "mctgo", pane: "mctgo-2610310442:0.0", target_session: SESSION }), NAME)
  assert.equal(draftPromptName({ kind: "mctgo", pane: "mctgo-2610310442:0.0", target_team: "T1" }), null, "no session named yet")
  assert.equal(draftPromptName({ kind: "shell", pane: "work:1.0", target_session: SESSION }), null)
  assert.equal(draftPromptName({ kind: "mctgo", pane: "mctgo-2610310442:0.0", target_session: "t8-t1-miadi-attention-stateloom-integration-$(tlid" }),
    "miadiRun-2610310442-t8-t1-miadi-attention-stateloom-integration-presession", "the part before $(tlid min)")
  const opened = new Date(2026, 9, 31, 4, 42).toISOString()
  assert.equal(draftPromptName({ kind: "mctgo", pane: "work:1.0", target_session: SESSION }, opened), `miadiRun-${tlidOf(opened)}-${SESSION}-presession`)
  assert.equal(tlidOf(opened), "2610310442")
  assert.equal(draftPromptName({ kind: "mctgo", pane: "mctgo-2610310442:0.0", target_session: SESSION, session_id: SESSION_ID.toUpperCase() }),
    `${NAME}-${SESSION_ID}`, "D8: the session id mctdraft gave the draft ends the name")
})

test("versions become prompt versions under one trace, the prefilled line and repeats add none", async () => {
  const w = world()
  w.write("versioned", { text: "mctgo ", version: 1, labels: {} })
  w.write("versioned", { text: `mctgo T1 ${SESSION} 'first thought`, version: 2, target_team: "T1", target_session: SESSION })
  const first = await main(["drafts"], w.deps)
  assert.equal(first.handled[0].skipped, "the draft names no session yet")
  assert.equal(first.handled[1].prompt, `miadi-tracing:eng/prompt/${NAME}@1`)
  assert.deepEqual(w.prompts[NAME], [`mctgo T1 ${SESSION} 'first thought`])
  assert.equal(Object.keys(w.traces).length, 1)

  assert.deepEqual((await main(["drafts"], w.deps)).handled, [], "a second run reads only new lines")

  w.write("versioned", { text: `mctgo T1 ${SESSION} 'first thought`, version: 3, target_team: "T1", target_session: SESSION })
  w.write("versioned", { text: `mctgo T1 ${SESSION} 'first thought, then a second'`, version: 4, target_team: "T1", target_session: SESSION })
  const second = await main(["drafts"], w.deps)
  assert.equal(second.handled[0].skipped, "the provider already holds this text")
  assert.equal(second.handled[1].prompt, `miadi-tracing:eng/prompt/${NAME}@2`)
  assert.equal(Object.keys(w.traces).length, 1, "later versions go under the draft's first trace")
  const research = w.calls.filter((c) => c[2] === "traces" && c[3] === "add-observation").at(-1).join(" ")
  assert.match(research, /--type event .*miadi-run · research · miadi-tracing:eng\/prompt\/.*@2/)
})

test("started relates the session to the last version, and holds both on a named episode", async () => {
  const w = world()
  w.write("versioned", { text: `mctgo T1 ${SESSION} 'see miadi-chronicle://548'`, version: 1, target_team: "T1", target_session: SESSION, labels: { addresses: ["miadi-chronicle://548"], team: "T1" } })
  const sent = w.write("sent", { target_team: "T1", target_session: SESSION })
  w.write("started", { target_team: "T1", target_session: SESSION, session_id: "8485453b-697e-4fbc-b108-8652c453f4b5", agent_kind: "claude", labels: { addresses: ["miadi-chronicle://548"], team: "T1" } }, { causation_id: sent })
  const out = await main(["drafts"], w.deps)
  const rel = out.handled.at(-1)
  assert.equal(rel.related, `miadi-tracing:eng/prompt/${NAME}@1`)
  assert.deepEqual(rel.episodes, [EPISODE])
  const execution = w.calls.find((c) => c.includes("--prompt-name")).join(" ")
  assert.match(execution, new RegExp(`--type generation --prompt-name ${NAME} --prompt-version 1 `))
  assert.match(execution, /"claude_session_id":"8485453b-697e-4fbc-b108-8652c453f4b5"/)
  assert.match(execution, new RegExp(`"sent_event":"${sent}"`))
  assert.deepEqual(w.held.map((h) => [h.episode, h.relation, h.reference]), [
    [EPISODE, "is-followed-up-by", `miadi-tracing:eng/prompt/${NAME}@1`],
    [EPISODE, "is-traced-in", w.held[1].reference],
  ], "the version naming the episode makes the prompt its follow-up; the start adds the trace")
  const bound = readFileSync(join(w.root, "sessiondata", "data", "terminal_bindings.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l))
  assert.equal(bound.length, 1)
  assert.equal(bound[0].event, "session.episode")
  assert.equal(bound[0].session_id, SESSION_ID)
  assert.deepEqual(bound[0].episode, { id: EPISODE, source: "draft" })
  assert.equal(bound[0].at, "2026-10-31T08:43:16.000Z", "written at the moment the agent was seen, not later")
  const state = JSON.parse(readFileSync(join(w.root, "missions", "drafts-follow.json"), "utf8"))
  assert.equal(state.drafts["draft:fc4b1bcbc582"].started.session_id, "8485453b-697e-4fbc-b108-8652c453f4b5")
  const mission = JSON.parse(readFileSync(join(w.root, "missions", `${NAME}.v1`, "mission.json"), "utf8"))
  assert.equal(mission.schema, "miadi-run/mission@1")
  assert.equal(mission.state, "launched")
  assert.deepEqual([mission.launch.via, mission.launch.claude_session_id, mission.launch.authorized_by], ["draft", SESSION_ID, "node:human:1789710466321:95nnhl"])
  assert.equal(mission.episode.ref, "548", "/missions reads an episode by its number")
  assert.equal(mission.prompt.reference, `miadi-tracing:eng/prompt/${NAME}@1`)
})

test("a ceremony address binds the session to the episode the ceremony was held for", async () => {
  const w = world()
  assert.deepEqual(await draftEpisodes(w.deps, { addresses: [`miadi-ceremony://${CEREMONY}`, "miadi-chronicle://548", "miadi-chronicle://9"] }),
    [{ folder: EPISODE, address: `miadi-ceremony://${CEREMONY}`, ceremony: CEREMONY }], "one place per episode; an unknown number binds nothing")
  assert.deepEqual((await draftEpisodes(w.deps, { addresses: [`ceremony:${CEREMONY}`] })).map((p) => p.folder), [EPISODE], "the short form a person types")
})

test("a draft that ends without a session leaves its ending on its prompt's trace, once", async () => {
  const w = world()
  w.write("versioned", { text: `mctgo T1 ${SESSION} 'not today'`, version: 1, target_team: "T1", target_session: SESSION })
  w.write("cleared", { target_team: "T1", target_session: SESSION })
  w.write("abandoned", { target_team: "T1", target_session: SESSION, reason: "its pane closed" })
  const out = await main(["drafts"], w.deps)
  assert.deepEqual(out.handled.map((h) => h.ended).filter(Boolean), ["cleared"])
  const ending = w.calls.filter((c) => c[2] === "traces" && c[3] === "add-observation").at(-1).join(" ")
  assert.match(ending, /--type event .*miadi-run · research · .*· cleared/)
  assert.match(ending, /"became_a_session":false/)
})

test("a credential in a version is redacted before it leaves the host, and the version says so", { skip: !RULES && "no secret-redaction rules on this host" }, async () => {
  const w = world()
  const token = "ghp_" + "A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q7r8"
  w.write("versioned", { text: `mctgo T1 ${SESSION} 'use ${token} for the API'`, version: 1, target_team: "T1", target_session: SESSION })
  const out = await main(["drafts"], w.deps)
  assert.deepEqual(out.handled[0].redacted, [{ rule: "github-token", count: 1 }])
  assert.equal(w.prompts[NAME][0].includes(token), false, "the provider never holds the token")
  assert.match(w.prompts[NAME][0], /ghp_A1\*\*\* for the API/)
  const made = w.calls.find((c) => c[2] === "prompts" && c[3] === "create").join(" ")
  assert.match(made, /--commit-message tide\.draft\.versioned draft:fc4b1bcbc582 v1 · redacted 1 github-token/)
})

test("without the redaction rules a version does not leave the host", async () => {
  const w = world()
  w.deps.env.MIADI_SECRET_RULES = join(w.root, "missing.json")
  w.write("versioned", { text: `mctgo T1 ${SESSION} 'kept home'`, version: 1, target_team: "T1", target_session: SESSION })
  const out = await main(["drafts"], w.deps)
  assert.match(out.stopped.error, /secret-redaction rules/)
  assert.equal(w.prompts[NAME], undefined)
})

test("the ready flag and its moment are kept on the prompt's trace, once each", async () => {
  const w = world()
  w.write("versioned", { text: `mctgo T1 ${SESSION} 'ready, not now'`, version: 1, target_team: "T1", target_session: SESSION })
  w.write("readied", { target_team: "T1", target_session: SESSION, send_at: "2026-10-31T15:00:00+00:00", window_seconds: 3600 })
  w.write("due", { target_team: "T1", target_session: SESSION, sent: false, send_at: "2026-10-31T15:00:00+00:00", reason: "a focused terminal shows the pane: the person sends it themselves" })
  const out = await main(["drafts"], w.deps)
  assert.deepEqual(out.handled.filter((h) => h.mark).map((h) => [h.mark, h.sent ?? null]), [["readied", null], ["due", false]])
  const marks = w.calls.filter((c) => c[3] === "add-observation").map((c) => c.join(" "))
  assert.match(marks.at(-2), /· readied.*"send_at":"2026-10-31T15:00:00\+00:00"/)
  assert.match(marks.at(-1), /· due.*"sent":false.*the person sends it themselves/)
  assert.deepEqual((await main(["drafts"], w.deps)).handled, [])
})

test("a run is a mark with who ran it and what tide completed", async () => {
  const w = world()
  w.write("versioned", { text: `mctgo T1 ${SESSION} 'run it now'`, version: 1, target_team: "T1", target_session: SESSION })
  w.write("run", { target_team: "T1", target_session: SESSION, sent: true, completion: ["a single quote closed"] })
  const out = await main(["drafts"], w.deps)
  assert.deepEqual(out.handled.filter((h) => h.mark).map((h) => [h.mark, h.sent ?? null, h.completion ?? null]), [["run", true, ["a single quote closed"]]])
  const marks = w.calls.filter((c) => c[3] === "add-observation").map((c) => c.join(" "))
  assert.match(marks.at(-1), /· run.*"sent":true.*"completion":\["a single quote closed"\]/)
})

test("sent and unstarted are marks: the draft is a draft again when no session follows (D11)", async () => {
  const w = world()
  w.write("versioned", { text: `mctgo T1 ${SESSION} 'ran, nothing started'`, version: 1, target_team: "T1", target_session: SESSION })
  w.write("sent", { target_team: "T1", target_session: SESSION })
  w.write("unstarted", { target_team: "T1", target_session: SESSION, reason: "no session started within 600 s" })
  const out = await main(["drafts"], w.deps)
  assert.deepEqual(out.handled.filter((h) => h.mark).map((h) => h.mark), ["sent", "unstarted"])
  assert.equal(out.handled.some((h) => h.ended), false, "neither ends the draft")
  const state = JSON.parse(readFileSync(join(w.root, "missions", "drafts-follow.json"), "utf8"))
  assert.equal(state.drafts["draft:fc4b1bcbc582"].ended, undefined)
})

test("a provider that cannot take a version stops the run at that line, and the next run takes it", async () => {
  const w = world()
  w.write("versioned", { text: `mctgo T1 ${SESSION} 'kept for later'`, version: 1, target_team: "T1", target_session: SESSION })
  const keys = w.deps.env.ENG_LANGFUSE_SECRET_KEY
  delete w.deps.env.ENG_LANGFUSE_SECRET_KEY
  const failed = await main(["drafts"], w.deps)
  assert.ok(failed.stopped, "stopped")
  assert.equal(failed.offset, 0)
  w.deps.env.ENG_LANGFUSE_SECRET_KEY = keys
  const later = await main(["drafts"], w.deps)
  assert.equal(later.handled[0].prompt, `miadi-tracing:eng/prompt/${NAME}@1`)
})

test("--dry-run writes nothing and keeps no position", async () => {
  const w = world()
  w.write("versioned", { text: `mctgo T1 ${SESSION} 'only looked at'`, version: 1, target_team: "T1", target_session: SESSION })
  const out = await main(["drafts", "--dry-run"], w.deps)
  assert.deepEqual(out.handled[0].would, { create: NAME, draft_version: 1, chars: `mctgo T1 ${SESSION} 'only looked at'`.length })
  assert.equal(w.calls.length, 0)
  assert.equal(existsSync(join(w.root, "missions", "drafts-follow.json")), false)
})

test("a line tide is still writing waits for the next run", async () => {
  const w = world()
  w.write("versioned", { text: `mctgo T1 ${SESSION} 'whole'`, version: 1, target_team: "T1", target_session: SESSION })
  appendFileSync(w.log, '{"id":"tdev:1:1","event_type":"tide.draft.vers')
  const out = await main(["drafts"], w.deps)
  assert.equal(out.handled.length, 1)
  assert.equal(out.offset, readFileSync(w.log).length - Buffer.byteLength('{"id":"tdev:1:1","event_type":"tide.draft.vers'))
  writeFileSync(join(w.root, "unused"), "")
})

// ---------- one record never holds the ones behind it (2026-12-23) ----------

// The provider answers for the last 30 days on its free plan (measured 2026-12-23: the oldest row the
// eng project answers is 30 days old). An older trace answers 200 with no row. Until 0.13.0 the state
// kept no root for a trace, so nothing could be appended to it any more.
const OTHER = "t2-behind-it-2612030900"
const OTHER_NAME = `miadiRun-2612030901-${OTHER}-presession`
const behind = { subject: { kind: "draft", id: "draft:0000behindit" }, occurred_at: "2026-12-03T14:03:00+00:00" }
const later = { occurred_at: "2026-12-03T14:02:04+00:00" }

// A draft carried by 0.12.3 on 2026-10-31, whose trace the provider stopped answering for.
async function agedOut() {
  const w = world()
  w.write("versioned", { text: `mctgo T1 ${SESSION} 'first'`, version: 1, target_team: "T1", target_session: SESSION })
  await main(["drafts"], w.deps)
  const state = w.state()
  const { id, session } = state.drafts["draft:fc4b1bcbc582"].trace
  state.drafts["draft:fc4b1bcbc582"].trace = { id, session }
  writeFileSync(w.stateFile, JSON.stringify(state))
  w.kept = w.traces[id]
  delete w.traces[id]
  w.traceId = id
  w.set.now = "2026-12-03T14:04:00Z"
  w.calls.length = 0
  return w
}
const behindIt = (w) => w.write("versioned", { pane: "mctgo-2612030901:0.0", text: `mctgo T2 ${OTHER} 'behind it'`, version: 1, target_team: "T2", target_session: OTHER }, behind)

test("a record whose trace the provider no longer answers is set aside with its reason, and the ones behind it land", async () => {
  const w = await agedOut()
  const stuck = w.write("versioned", { text: `mctgo T1 ${SESSION} 'a month later'`, version: 2, target_team: "T1", target_session: SESSION }, later)
  behindIt(w)
  const out = await main(["drafts"], w.deps)
  assert.equal(out.stopped, undefined, "the run does not stop")
  assert.match(out.handled[0].set_aside, new RegExp(`trace ${w.traceId}, opened 2026-10-31.*eng answers and holds no row`))
  assert.equal(out.handled[1].prompt, `miadi-tracing:eng/prompt/${OTHER_NAME}@1`)
  assert.equal(out.offset, readFileSync(w.log).length)
  assert.equal(w.prompts[NAME].length, 1, "nothing of the record set aside was written")
  assert.match(warnings(out)[0], new RegExp(`${stuck}.*set aside`), "the run that sets it aside says so")

  assert.deepEqual((await main(["drafts"], w.deps)).handled, [], "the next run does not meet it again")

  const calls = w.calls.length
  const listed = await main(["drafts", "--set-aside"], w.deps)
  assert.equal(listed.set_aside.length, 1)
  const { reason, ...kept } = listed.set_aside[0]
  assert.deepEqual(kept, { event: stuck, draft: "draft:fc4b1bcbc582", event_type: "tide.draft.versioned", occurred_at: later.occurred_at, set_aside_at: "2026-12-03T14:04:00.000Z" })
  assert.equal(reason, out.handled[0].set_aside)
  assert.equal(w.calls.length, calls, "listing writes nothing")
})

test("a provider that does not answer stops the run at that record, and sets nothing aside", async () => {
  for (const reads of ["unreachable", 503, 401]) {
    const w = await agedOut()
    w.write("versioned", { text: `mctgo T1 ${SESSION} 'a month later'`, version: 2, target_team: "T1", target_session: SESSION }, later)
    behindIt(w)
    const at = w.state().offset
    w.set.reads = reads
    const out = await main(["drafts"], w.deps)
    assert.ok(out.stopped, `stopped on ${reads}`)
    assert.equal(out.offset, at)
    assert.deepEqual((await main(["drafts", "--set-aside"], w.deps)).set_aside, [])
    assert.equal(w.calls.length, 0, "nothing was written")
    w.set.reads = 200
    w.traces[w.traceId] = w.kept
    const back = await main(["drafts"], w.deps)
    assert.equal(back.handled[0].prompt, `miadi-tracing:eng/prompt/${NAME}@2`, "it lands once the provider answers")
    assert.equal(back.handled.length, 2)
  }
})

test("a prompt list the provider does not answer is not read as a prompt that does not exist", async () => {
  const w = world()
  w.write("versioned", { text: `mctgo T1 ${SESSION} 'once'`, version: 1, target_team: "T1", target_session: SESSION })
  const { fetch } = w.deps
  w.deps.fetch = async (url, init) => (new URL(url).pathname === "/api/public/v2/prompts" ? { status: 503, ok: false, json: async () => null, headers: { get: () => null } } : fetch(url, init))
  const out = await main(["drafts"], w.deps)
  assert.match(out.stopped.error, /HTTP 503/)
  assert.equal(w.calls.length, 0)
})

test("a trace the provider cannot read yet stops the run, as before", async () => {
  const w = await agedOut()
  w.set.now = "2026-10-31T09:02:00Z"
  w.write("cleared", { target_team: "T1", target_session: SESSION })
  assert.match((await main(["drafts"], w.deps)).stopped.error, /not readable with a root observation yet/)
  assert.deepEqual((await main(["drafts", "--set-aside"], w.deps)).set_aside, [])
})

test("a trace opened from now on keeps its root, so its draft still lands after the provider stops answering for it", async () => {
  const w = world()
  w.write("versioned", { text: `mctgo T1 ${SESSION} 'first'`, version: 1, target_team: "T1", target_session: SESSION })
  await main(["drafts"], w.deps)
  const [id] = Object.keys(w.traces)
  assert.deepEqual(w.state().drafts["draft:fc4b1bcbc582"].trace, { id, session: "mctgo-2610310442", root: "root-1", opened_at: "2026-10-31T09:00:00.000Z" })
  delete w.traces[id]
  w.set.now = "2026-12-03T14:04:00Z"
  w.write("versioned", { text: `mctgo T1 ${SESSION} 'a month later'`, version: 2, target_team: "T1", target_session: SESSION }, later)
  w.write("cleared", { target_team: "T1", target_session: SESSION }, later)
  w.set.reads = 503
  assert.ok((await main(["drafts"], w.deps)).stopped, "a known root is no reason to write while the provider does not answer")
  w.set.reads = 200
  const out = await main(["drafts"], w.deps)
  assert.deepEqual(out.handled.map((h) => h.prompt ?? h.ended), [`miadi-tracing:eng/prompt/${NAME}@2`, "cleared"])
  for (const c of w.calls.filter((c) => c[3] === "add-observation")) assert.match(c.join(" "), new RegExp(`--trace-id ${id} --parent-id root-1 `))
})

test("a trace that was read keeps its root too", async () => {
  const w = await agedOut()
  w.traces[w.traceId] = w.kept
  w.set.now = "2026-11-02T09:00:00Z"
  w.write("readied", { target_team: "T1", target_session: SESSION })
  await main(["drafts"], w.deps)
  assert.equal(w.state().drafts["draft:fc4b1bcbc582"].trace.root, "root-1")
})

test("a trace whose opening was refused holds nothing: the next version opens another", async () => {
  const w = world()
  w.set.traceOpens = false
  w.write("versioned", { text: `mctgo T1 ${SESSION} 'first'`, version: 1, target_team: "T1", target_session: SESSION })
  w.write("readied", { target_team: "T1", target_session: SESSION })
  const first = await main(["drafts"], w.deps)
  assert.equal(first.stopped, undefined)
  assert.match(first.handled[0].warning, /trace not written/)
  w.set.traceOpens = true
  w.write("versioned", { text: `mctgo T1 ${SESSION} 'second'`, version: 2, target_team: "T1", target_session: SESSION })
  const second = await main(["drafts"], w.deps)
  assert.equal(second.handled[0].prompt, `miadi-tracing:eng/prompt/${NAME}@2`)
  assert.equal(Object.keys(w.traces).length, 1)
})

test("a version the provider refuses for what it is, or stores differently, is set aside; any other refusal stops the run", async () => {
  const lands = async (change) => {
    const w = world()
    change(w)
    w.write("versioned", { text: `mctgo T1 ${SESSION} 'refused'`, version: 1, target_team: "T1", target_session: SESSION })
    behindIt(w)
    return { w, out: await main(["drafts"], w.deps) }
  }
  const refused = (status) => (w) => { w.set.refuses = (text) => (text.includes("refused") ? `✗ Langfuse API error ${status}: {}` : null) }
  const bad = await lands(refused(400))
  assert.match(bad.out.handled[0].set_aside, /Langfuse API error 400/)
  assert.equal(bad.out.handled[1].prompt, `miadi-tracing:eng/prompt/${OTHER_NAME}@1`)
  for (const status of [401, 429, 500, 503]) {
    const { w, out } = await lands(refused(status))
    assert.match(out.stopped.error, new RegExp(`Langfuse API error ${status}`))
    assert.equal(w.prompts[OTHER_NAME], undefined, "the order is kept")
  }
  const changed = await lands((w) => { w.set.stores = (text) => (text.includes("refused") ? text.toUpperCase() : text) })
  assert.match(changed.out.handled[0].set_aside, /does not hold the text that was sent/)
  await main(["drafts"], changed.w.deps)
  assert.equal(changed.w.prompts[NAME].length, 1, "a second run does not send it again")
})

test("the position is saved after each record, so a run cut short writes nothing twice", async () => {
  const w = world()
  const first = w.write("versioned", { text: `mctgo T1 ${SESSION} 'first'`, version: 1, target_team: "T1", target_session: SESSION })
  const lengthOfFirst = readFileSync(w.log).length
  behindIt(w)
  let seen = null
  w.set.onRun = (args) => { if (args.includes(OTHER_NAME) && !seen) seen = existsSync(w.stateFile) ? w.state() : { offset: 0, drafts: {} } }
  await main(["drafts"], w.deps)
  assert.equal(seen.offset, lengthOfFirst, "what a run killed at the second record leaves behind")
  assert.equal(seen.drafts["draft:fc4b1bcbc582"].versions[0].event, first)
})

test("two runs at once: one carries the queue, the other says so and writes nothing", async () => {
  const w = world()
  w.write("versioned", { text: `mctgo T1 ${SESSION} 'first'`, version: 1, target_team: "T1", target_session: SESSION })
  const outs = await Promise.all([main(["drafts"], w.deps), main(["drafts"], w.deps)])
  assert.equal(outs.filter((o) => o.busy).length, 1)
  assert.equal(w.calls.filter((c) => c[2] === "prompts").length, 1)
  assert.equal((await main(["drafts"], w.deps)).busy, undefined, "the queue is free again")
})

test("an episode door that is down stops the run, and the record's own writes are not repeated", async () => {
  const w = world()
  const at = { target_team: "T1", target_session: SESSION, labels: { addresses: ["miadi-chronicle://548"], team: "T1" } }
  w.write("versioned", { text: `mctgo T1 ${SESSION} 'see miadi-chronicle://548'`, version: 1, ...at })
  w.write("started", { ...at, session_id: SESSION_ID, agent_kind: "claude" })
  w.set.door = false
  assert.ok((await main(["drafts"], w.deps)).stopped)
  assert.ok((await main(["drafts"], w.deps)).stopped)
  assert.equal(w.prompts[NAME].length, 1)
  assert.equal(Object.keys(w.traces).length, 1)
  w.set.door = true
  const { fetch } = w.deps
  let posts = 0
  w.deps.fetch = async (url, init) => { if (init?.method === "POST" && (posts += 1) === 2) throw new TypeError("fetch failed"); return fetch(url, init) }
  assert.ok((await main(["drafts"], w.deps)).stopped, "the follow-up is held, then the door closes on the started session")
  assert.deepEqual(w.held.map((h) => h.relation), ["is-followed-up-by"])
  w.deps.fetch = fetch
  assert.equal((await main(["drafts"], w.deps)).stopped, undefined)
  assert.deepEqual(w.held.map((h) => h.relation), ["is-followed-up-by", "is-traced-in"])
  assert.equal(w.calls.filter((c) => c.includes("--prompt-name")).length, 1, "one execution on the trace")
  assert.equal(readFileSync(join(w.root, "sessiondata", "data", "terminal_bindings.jsonl"), "utf8").trim().split("\n").length, 1, "one binding line")
})
