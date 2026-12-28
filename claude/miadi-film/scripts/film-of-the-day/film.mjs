#!/usr/bin/env node
// A short film of a day or a week, from one folder: film.json (the words and the timetable), stage.js (its drawing),
// data/, pictures/ and music/film.abc. Each command reads the folder and writes in it. The skill film-of-the-day says when.
//
//   film.mjs new <folder> --title "It says so"      a folder to begin from
//   film.mjs record <folder> --since <iso> --until <iso> --repo <owner/name> [--repo …]   what was merged, in data/merges.json
//   film.mjs voice <folder> [S1 S2 …]               the scenes whose words changed, spoken by the companion
//   film.mjs plan <folder>                          the timetable, and what does not fit in it
//   film.mjs music <folder>                         music/film.abc, rendered, when it has as many bars as the film
//   film.mjs stills <folder> [3,20.5]               some frames on one sheet, or two for each scene
//   film.mjs draw <folder> [S3 S4 …]                one silent file for each scene. A correction draws one scene again
//   film.mjs join <folder>                          the sound, the captions, the film and its watch page, in exports/
//   film.mjs check <folder>                         the finished file: its length, its sound, private words, frames to look at
//
// Exit 0 when it is done, 1 when something does not hold, 2 when the command is wrong.
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { hostname, tmpdir, userInfo } from "node:os";
import { basename, dirname, extname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { ICONS } from "./stage/icons.mjs";

const HERE = dirname(fileURLToPath(import.meta.url)), WIDTH = 1920, HEIGHT = 1080;
export const SHORTEST = 60, LONGEST = 120;
const quiet = (command, ...args) => execFileSync(command, args, { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"], maxBuffer: 1 << 28 });
const readJson = (path, otherwise) => (otherwise !== undefined && !existsSync(path) ? otherwise : JSON.parse(readFileSync(path, "utf8")));
const seconds = (file) => Number(quiet("ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file));
class Wrong extends Error {}

export const sentences = (text) => text.trim().split(/(?<=[.?!])\s+/);

/** The seconds where the second sentence and the next ones start, from the silences of the voice: [[from, to], …].
 *  Of all the silences, it takes those that lie nearest to where the letters say a sentence ends. Null when there are too few. */
export function sentenceStarts(text, length, silences) {
  const parts = sentences(text), wanted = parts.length - 1; if (!wanted) return [];
  const pauses = silences.filter(([from, to]) => from > .2 && to < length - .2); if (pauses.length < wanted) return null;
  const letters = text.length; let count = 0;
  const near = parts.slice(0, -1).map((part) => (count += part.length + 1) / letters * length);
  let best = { cost: Infinity };
  const place = (k, from, chosen, cost) => {
    if (cost >= best.cost) return;
    if (k === wanted) { best = { cost, chosen }; return; }
    for (let i = from; i < pauses.length; i += 1) { const [a, b] = pauses[i]; place(k + 1, i + 1, [...chosen, b], cost + Math.abs((a + b) / 2 - near[k]) - (b - a)); }
  };
  place(0, 0, [], 0);
  return best.chosen.map((at) => Math.round(at * 100) / 100);
}

/** The one timetable. The picture, the sound, the captions and the page read it. */
export function timetable(film, voices) {
  const wrong = []; let bar = 0;
  const scenes = film.scenes.map((scene) => {
    const from = bar * film.bar_s, voice = voices[scene.id]; bar += scene.bars;
    const placed = { ...scene, from, to: bar * film.bar_s, voiceAt: from + (scene.lead ?? .5), voiceEnds: from };
    if (!scene.text) return placed;
    if (!voice) wrong.push(`${scene.id} has no voice yet`);
    else if (voice.text !== scene.text) wrong.push(`${scene.id}: its words changed after it was spoken`);
    if (voice) { placed.voiceEnds = placed.voiceAt + voice.seconds; placed.starts = voice.starts; }
    if (placed.voiceEnds > placed.to) wrong.push(`${scene.id}: its voice ends ${(placed.voiceEnds - placed.to).toFixed(2)} s after the scene`);
    return placed;
  });
  const total = bar * film.bar_s, names = film.scenes.map(({ id }) => id);
  if (new Set(names).size !== names.length) wrong.push("two scenes have one id");
  if (total < SHORTEST || total > LONGEST) wrong.push(`the film lasts ${total} s, and a film of the day lasts from ${SHORTEST} to ${LONGEST}`);
  return { scenes, seconds: total, bars: bar, wrong };
}

/** The bars of each voice of a score where every bar is closed by one "|". */
export function barsOf(abc) {
  const voices = {}; let now = null;
  for (const line of abc.split("\n")) {
    const name = /^V:\s*(\S+)/.exec(line)?.[1]; if (name) { now = name; voices[now] ??= 0; continue; }
    if (now === null || /^(%|[A-Za-z]:)/.test(line)) continue;
    voices[now] += (line.replace(/"[^"]*"/g, "").match(/\|+[\]:]?/g) ?? []).length;
  }
  return voices;
}

const clock = (s) => new Date(Math.round(s * 1000)).toISOString().slice(11, 23);
export function captions({ scenes }) {
  const lines = ["WEBVTT", ""];
  for (const { id, text, voiceAt, voiceEnds, starts } of scenes) {
    if (!text) continue;
    // Without a measured start for each sentence, the scene stays one cue: a wrong time is worse than a long cue.
    const said = sentences(text), cues = starts?.length === said.length - 1 ? said : [text], at = [0, ...(cues.length > 1 ? starts : [])];
    cues.forEach((cue, i) => lines.push(`${id}-${i + 1}`, `${clock(voiceAt + at[i])} --> ${clock(i + 1 < cues.length ? voiceAt + at[i + 1] : voiceEnds)}`, cue, ""));
  }
  return lines.join("\n") + "\n";
}

const PRIVATE = [[/[\w.+-]+@[\w-]+(\.[\w-]+)+/, "an email address"], [/\b[\w-]+\.ts\.net\b/, "a host's address"], [/\b(?:\d{1,3}\.){3}\d{1,3}\b/, "an IP address"], [/\bgh[pousr]_\w{20,}|\bsk-[\w-]{16,}|\bAKIA[A-Z0-9]{16}\b|\beyJ[\w-]{20,}\./, "a token"]];
/** film.json without its own list of what to leave out, which names those words. */
export const filmText = (film) => JSON.stringify({ ...film, never: undefined }, null, 1);
/** What a text of a film must not hold, one sentence each. `never` is the film's own list, from film.json. */
export const notInAFilm = (name, text, never = []) => [
  ...PRIVATE.filter(([shape]) => shape.test(text)).map(([, what]) => `${name} holds ${what}`),
  ...never.filter((word) => text.toLowerCase().includes(word.toLowerCase())).map((word) => `${name} holds "${word}", which this film leaves out`),
];

// ---- the folder ------------------------------------------------------------------------------------------------------
const filmOf = (folder) => { const path = join(folder, "film.json"); if (!existsSync(path)) throw new Wrong(`${folder} has no film.json. Begin with: film.mjs new <folder> --title "…"`); return readJson(path); };
const voicesOf = (folder) => readJson(join(folder, "narration", "voices.json"), {});
const planOf = (folder, asked = true) => { const plan = timetable(filmOf(folder), voicesOf(folder)); if (asked && plan.wrong.length) throw new Wrong(plan.wrong.join("\n")); return plan; };
const option = (args, name) => { const at = args.indexOf(name); return at < 0 ? undefined : args.splice(at, 2)[1]; };
const every = (args, name) => { const all = []; for (let one; (one = option(args, name)) !== undefined;) all.push(one); return all; };
const work = (folder) => { const path = join(folder, "exports", "work"); mkdirSync(path, { recursive: true }); return path; };
const madeFile = (folder) => join(folder, "exports", `${filmOf(folder).name}.mp4`);

function begin(folder, args) {
  const title = option(args, "--title"); if (!title) throw new Wrong('new needs --title "…"');
  if (existsSync(folder) && readdirSync(folder).length) throw new Wrong(`${folder} is not empty, and it was left as it is`);
  for (const part of ["data", "music", "narration", "pictures", "exports"]) mkdirSync(join(folder, part), { recursive: true });
  for (const file of ["film.json", "stage.js", "story.md"]) writeFileSync(join(folder, file), readFileSync(join(HERE, "start", file), "utf8").replaceAll("{{title}}", title).replaceAll("{{name}}", title.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "film"));
  writeFileSync(join(folder, "music", "film.abc"), readFileSync(join(HERE, "start", "film.abc"), "utf8").replaceAll("{{title}}", title));
  writeFileSync(join(folder, ".gitignore"), "# made again from their sources\nmusic/*.mp3\nmusic/*.mid\nexports/\n");
  console.log(`${folder}: write story.md and film.json, then: film.mjs voice ${folder}`);
}

function record(folder, args) {
  const since = option(args, "--since"), until = option(args, "--until") ?? new Date().toISOString(), repos = every(args, "--repo");
  if (!since || !repos.length) throw new Wrong("record needs --since <iso> and --repo <owner/name>");
  const zulu = (at) => new Date(at).toISOString().replace(/\.\d+Z/, "Z"), all = [];
  for (const repo of repos) {
    const got = JSON.parse(quiet("gh", "pr", "list", "--repo", repo, "--state", "merged", "--limit", "1000", "--search", `merged:${zulu(since)}..${zulu(until)}`, "--json", "number,title,mergedAt"));
    if (got.length === 1000) throw new Wrong(`${repo} has 1000 changes or more in this time, and GitHub gives no more`);
    all.push(...got.map(({ number, title, mergedAt }) => ({ at: mergedAt, ref: `${repo}#${number}`, title })));
  }
  all.sort((a, b) => a.at.localeCompare(b.at) || a.ref.localeCompare(b.ref)); mkdirSync(join(folder, "data"), { recursive: true });
  writeFileSync(join(folder, "data", "merges.json"), JSON.stringify(all, null, 1) + "\n"); console.log(`${all.length} changes merged from ${zulu(since)} to ${zulu(until)}`);
}

/** One call to the miadi-voice server over stdio: its answer, or the error it gave. */
function call(tool, given) {
  return new Promise((done, failed) => {
    const env = { ...process.env, ASSEMBLY_VOICE_AUDIO_DIR: process.env.MIADI_ASSEMBLY_VOICE_AUDIO_DIR ?? process.env.ASSEMBLY_VOICE_AUDIO_DIR };
    const server = spawn("npx", ["-y", "-p", process.env.MIADI_VOICE_MCP ?? "@miadi/voice-mcp@0.5.1", "miadi-voice-mcp"], { env, stdio: ["pipe", "pipe", "ignore"] });
    const end = (how, value) => { clearTimeout(late); server.kill(); how(value); }, late = setTimeout(() => end(failed, new Error(`${tool}: no answer in 150 s`)), 150000);
    server.on("error", (error) => end(failed, error)); server.on("exit", (code) => end(failed, new Error(`the voice server ended with ${code}`)));
    const send = (message) => server.stdin.write(JSON.stringify({ jsonrpc: "2.0", ...message }) + "\n"); let held = "";
    server.stdout.on("data", (chunk) => {
      held += chunk;
      for (let at; (at = held.indexOf("\n")) >= 0; held = held.slice(at + 1)) {
        const line = held.slice(0, at).trim(); if (!line) continue; const message = JSON.parse(line);
        if (message.id === 1) { send({ method: "notifications/initialized" }); send({ id: 2, method: "tools/call", params: { name: tool, arguments: given } }); }
        if (message.id !== 2) continue; const text = message.result?.content?.[0]?.text;
        return message.error || message.result?.isError ? end(failed, new Error(message.error?.message ?? text)) : end(done, JSON.parse(text));
      }
    });
    send({ id: 1, method: "initialize", params: { protocolVersion: "2024-11-05", capabilities: {}, clientInfo: { name: "film-of-the-day", version: "1" } } });
  });
}
const silencesOf = (file) => { const { stderr } = spawnSync("ffmpeg", ["-hide_banner", "-i", file, "-af", "silencedetect=noise=-32dB:d=0.1", "-f", "null", "-"], { encoding: "utf8" }); const at = (word) => [...stderr.matchAll(new RegExp(`silence_${word}: ([\\d.]+)`, "g"))].map((one) => Number(one[1])); const to = at("end"); return at("start").slice(0, to.length).map((from, i) => [from, to[i]]); };

async function voice(folder, wanted) {
  const film = filmOf(folder), kept = voicesOf(folder), out = join(folder, "narration"); mkdirSync(out, { recursive: true });
  const unknown = wanted.filter((id) => !film.scenes.some((one) => one.id === id)); if (unknown.length) throw new Wrong(`no scene is named ${unknown.join(", ")}`);
  const tmux = (format) => (process.env.TMUX_PANE ? execFileSync("tmux", ["display-message", "-p", "-t", process.env.TMUX_PANE, format], { encoding: "utf8" }).trim() : undefined);
  const origin = { user: userInfo().username, host: hostname().split(".")[0], cwd: process.cwd(), ...(process.env.TMUX_PANE ? { multiplexer: "tmux", session: tmux("#{session_name}"), pane: process.env.TMUX_PANE } : {}) };
  const waiting = film.scenes.filter((one) => one.text && (!wanted.length || wanted.includes(one.id)) && kept[one.id]?.text !== one.text);
  if (!waiting.length) console.log("every scene is spoken as it is written");
  const speak = async ({ id, text }) => {
    const { message, playable } = await call("voice_publish_to_episode", { episode: film.episode, persona: film.persona, lang: film.lang, source: `film-of-the-day-${basename(folder)}`, text, origin });
    const file = join(out, `${id}.mp3`); copyFileSync(playable.path, file); const length = seconds(file), starts = sentenceStarts(text, length, silencesOf(file));
    kept[id] = { text, message: message.id, voice: message.metadata?.voice, seconds: Math.round(length * 1000) / 1000, ...(starts ? { starts } : {}) };
    writeFileSync(join(out, "voices.json"), JSON.stringify(Object.fromEntries(Object.entries(kept).sort()), null, 2) + "\n"); console.log(id, kept[id].seconds, "s,", starts ? `sentences at 0 ${starts.join(" ")}` : "one caption for the whole scene");
  };
  // Three at a time: the host speaks with its own processor.
  await Promise.all([0, 1, 2].map(async () => { while (waiting.length) await speak(waiting.shift()); }));
}

function plan(folder) {
  const { scenes, seconds: total, bars, wrong } = planOf(folder, false);
  for (const { id, from, to, voiceAt, voiceEnds, title, bars: long } of scenes) console.log(`${id}  ${from.toFixed(2).padStart(6)} to ${to.toFixed(2).padStart(6)}  ${long} bars  voice ${voiceAt.toFixed(2)} to ${voiceEnds.toFixed(2)}  ${title}`);
  console.log(`${bars} bars, ${total} s`); if (wrong.length) throw new Wrong(wrong.join("\n"));
}

function music(folder) {
  const score = join(folder, "music", "film.abc"), { bars } = planOf(folder, false), found = barsOf(readFileSync(score, "utf8"));
  const off = Object.entries(found).filter(([, count]) => count !== bars); if (!Object.keys(found).length || off.length) throw new Wrong(off.map(([name, count]) => `voice ${name} has ${count} bars, and the film has ${bars}`).join("\n") || "the score has no V: line");
  const tool = join(process.env.MIADI_ORCHESTRATION_KIT_ROOT ?? resolve(HERE, "../../../.."), "claude", "orpheus-companion", "music", "music.mjs");
  const { status } = spawnSync(process.execPath, [tool, "render", score], { stdio: "inherit" }); if (status !== 0) throw new Wrong("the music was not rendered");
}

async function openStage(folder, { scenes, seconds: total }) {
  const store = join(process.env.MIADI_SRC ?? "/src/Miadi", "node_modules", ".pnpm"), held = existsSync(store) ? readdirSync(store).filter((name) => /^playwright@/.test(name)).sort().at(-1) : null;
  if (!held) throw new Wrong(`no playwright in ${store}: MIADI_SRC names the checkout that has one`);
  const { chromium } = createRequire(join(store, held, "node_modules", "playwright", "package.json"))("playwright"), browser = await chromium.launch({ channel: "chrome", args: ["--disable-gpu"] });
  const data = Object.fromEntries(readdirSync(join(folder, "data"), { withFileTypes: true }).filter((one) => one.isFile() && /\.(json|svg)$/.test(one.name)).map(({ name }) => [basename(name, extname(name)), name.endsWith(".json") ? readJson(join(folder, "data", name)) : readFileSync(join(folder, "data", name), "utf8")]));
  const page = async () => {
    const one = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT } }), faults = []; one.on("pageerror", (error) => faults.push(error.message));
    await one.addInitScript((film) => { window.FILM = film; }, { scenes, seconds: total, icons: ICONS, data });
    await one.goto(pathToFileURL(join(HERE, "stage", "stage.html")).href);
    // The film's own pictures are named from its folder.
    await one.evaluate((href) => { document.head.append(Object.assign(document.createElement("base"), { href })); }, pathToFileURL(folder).href + "/");
    await one.addScriptTag({ content: readFileSync(join(HERE, "stage", "base.js"), "utf8") + "\n" + readFileSync(join(folder, "stage.js"), "utf8") });
    if (faults.length) { await browser.close(); throw new Wrong(`stage.js: ${faults.join("\n")}`); }
    await one.evaluate(() => window.finish()).catch(async (error) => { await browser.close(); throw new Wrong(`stage.js: ${error.message.split("\n")[0]}`); });
    return one;
  };
  return { browser, page };
}
const sheet = (files, out, columns, width) => { const list = `${out}.txt`; writeFileSync(list, files.map((file) => `file '${file}'\nduration 1`).join("\n") + "\n"); quiet("ffmpeg", "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", list, "-vf", `scale=${width}:-1,tile=${columns}x${Math.ceil(files.length / columns)}:padding=8:color=0x555555`, "-frames:v", "1", "-q:v", "3", out); rmSync(list); };
const twoOfEach = ({ scenes }) => scenes.flatMap(({ from, to }) => [from + (to - from) * .45, to - .7]);

async function stills(folder, [asked]) {
  const plan = planOf(folder), times = asked ? asked.split(",").map(Number) : twoOfEach(plan); if (times.some((t) => !(t >= 0 && t <= plan.seconds))) throw new Wrong(`a still is a second from 0 to ${plan.seconds}`);
  const { browser, page } = await openStage(folder, plan), one = await page(), out = join(work(folder), "stills"); rmSync(out, { recursive: true, force: true }); mkdirSync(out, { recursive: true }); const files = [];
  for (const t of times) { await one.evaluate((at) => window.seek(at), t); const file = join(out, `t${t.toFixed(1).padStart(5, "0")}.png`); writeFileSync(file, await one.screenshot()); files.push(file); }
  await browser.close(); sheet(files, join(out, "sheet.jpg"), 2, 940); console.log(join(out, "sheet.jpg"));
}

async function drawn(folder, wanted) {
  const film = filmOf(folder), plan = planOf(folder), queue = plan.scenes.filter(({ id }) => !wanted.length || wanted.includes(id)), out = work(folder); if (!queue.length) throw new Wrong(`no scene is named ${wanted.join(", ")}`);
  const { browser, page } = await openStage(folder, plan);
  // A frame that holds is written again as it is: the host works for the motion only.
  const one = async (tab, cdp, { id, from, to }) => {
    const first = Math.round(from * film.fps), frames = Math.round(to * film.fps) - first, started = Date.now(), file = join(out, `${id}.mp4`);
    const ffmpeg = spawn("ffmpeg", ["-v", "error", "-y", "-f", "image2pipe", "-c:v", "mjpeg", "-framerate", String(film.fps), "-i", "-", "-c:v", "libx264", "-preset", "veryfast", "-crf", "17", "-threads", "2", "-pix_fmt", "yuv420p", file], { stdio: ["pipe", "inherit", "inherit"] }), ended = new Promise((done) => ffmpeg.on("close", done));
    let last = null, picture = null, made = 0;
    for (let frame = 0; frame < frames; frame += 1) {
      const holds = await tab.evaluate((t) => { window.seek(t); return window.holds(); }, (first + frame) / film.fps);
      if (holds !== last) { picture = Buffer.from((await cdp.send("Page.captureScreenshot", { format: "jpeg", quality: 94, optimizeForSpeed: true })).data, "base64"); last = holds; made += 1; }
      if (!ffmpeg.stdin.write(picture)) await new Promise((done) => ffmpeg.stdin.once("drain", done));
    }
    ffmpeg.stdin.end(); if (await ended) throw new Wrong(`${id}: ffmpeg did not finish`); console.log(`${id}: ${frames} frames, ${made} drawn, ${Math.round((Date.now() - started) / 1000)} s`);
  };
  try { await Promise.all([0, 1].map(async () => { if (!queue.length) return; const tab = await page(), cdp = await tab.context().newCDPSession(tab); for (let next = queue.shift(); next; next = queue.shift()) await one(tab, cdp, next); })); } finally { await browser.close(); }
}

/** The voices at their places and the music under them. The music goes down by itself while somebody speaks. */
function mix(folder, { scenes, seconds: total }, out) {
  const spoken = scenes.filter(({ text }) => text), files = [...spoken.map(({ id }) => join(folder, "narration", `${id}.mp3`)), join(folder, "music", "film.mp3")], end = total.toFixed(3), n = spoken.length;
  if (!existsSync(files.at(-1))) throw new Wrong("music/film.mp3 is not there: film.mjs music <folder>");
  const graph = [
    ...spoken.map(({ voiceAt }, i) => `[${i}:a]aresample=48000,aformat=channel_layouts=stereo,adelay=${Math.round(voiceAt * 1000)}:all=1[v${i}]`),
    `${spoken.map((_, i) => `[v${i}]`).join("")}amix=inputs=${n}:normalize=0,highpass=f=70,apad,atrim=0:${end},loudnorm=I=-17:TP=-2:LRA=7,aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,asplit[voice][key]`,
    `[${n}:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,apad,atrim=0:${end},volume=1.5dB,afade=t=out:st=${(total - 1.6).toFixed(3)}:d=1.6[music]`,
    "[music][key]sidechaincompress=threshold=0.02:ratio=5:attack=60:release=700:makeup=1[under]", `[voice][under]amix=inputs=2:normalize=0,alimiter=limit=0.84:level=0,atrim=0:${end}[out]`,
  ].join(";");
  quiet("ffmpeg", "-v", "error", "-y", ...files.flatMap((file) => ["-i", file]), "-filter_complex", graph, "-map", "[out]", "-ar", "48000", out);
}
const escape = (text) => text.replace(/[&<>"]/g, (one) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[one]);

function joined(folder) {
  const film = filmOf(folder), plan = planOf(folder), out = madeFile(folder), at = work(folder);
  const missing = plan.scenes.filter(({ id }) => !existsSync(join(at, `${id}.mp4`))).map(({ id }) => id); if (missing.length) throw new Wrong(`not drawn yet: ${missing.join(", ")}`);
  writeFileSync(join(at, "scenes.txt"), plan.scenes.map(({ id }) => `file '${id}.mp4'`).join("\n")); const vtt = captions(plan); writeFileSync(join(folder, "captions.vtt"), vtt); mix(folder, plan, join(at, "mix.wav"));
  quiet("ffmpeg", "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", join(at, "scenes.txt"), "-i", join(at, "mix.wav"), "-i", join(folder, "captions.vtt"), "-map", "0:v", "-map", "1:a", "-map", "2:s", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-c:s", "mov_text", "-metadata:s:s:0", `language=${film.lang === "fr" ? "fra" : "eng"}`, "-metadata", `title=${film.title}. ${film.line}`, "-movflags", "+faststart", out);
  const minutes = `${Math.floor(plan.seconds / 60)} min ${Math.round(plan.seconds % 60)} s`, inside = (file) => readFileSync(file).toString("base64");
  writeFileSync(join(folder, "exports", "watch.html"), `<!doctype html><html lang="${film.lang}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(film.title)}</title><style>body{margin:0;background:#111;color:#eee;font:17px/1.5 system-ui;}video{width:100%;max-width:1280px;max-height:100vh;max-height:100svh;display:block;margin:0 auto;background:#000}p{max-width:1100px;margin:12px auto;padding:0 16px}</style><video controls playsinline preload="metadata"></video><p>${escape(film.title)}. ${escape(film.line)}. ${minutes}.</p><script id="film" type="text/plain">${inside(out)}</script><script id="words" type="text/plain">${Buffer.from(vtt).toString("base64")}</script><script>const file=(id,type)=>URL.createObjectURL(new Blob([Uint8Array.from(atob(document.getElementById(id).textContent),(c)=>c.charCodeAt(0))],{type})),v=document.querySelector("video");v.src=file("film","video/mp4");v.append(Object.assign(document.createElement("track"),{kind:"captions",srclang:"${film.lang}",label:"Captions",src:file("words","text/vtt"),default:true}))</script></html>\n`);
  console.log(`${out}\n${seconds(out)} s, sha256 ${quiet("sha256sum", out).slice(0, 64)}\n${join(folder, "exports", "watch.html")}`);
}

function check(folder) {
  const film = filmOf(folder), plan = planOf(folder, false), file = madeFile(folder), wrong = [...plan.wrong]; if (!existsSync(file)) throw new Wrong(`${file} is not made yet`);
  const long = seconds(file); if (Math.abs(long - plan.seconds) > .1) wrong.push(`the film lasts ${long} s and its timetable says ${plan.seconds}`);
  const streams = quiet("ffprobe", "-v", "error", "-show_entries", "stream=codec_type,width,height", "-of", "csv=p=0", file); for (const kind of ["video,1920,1080", "audio", "subtitle"]) if (!streams.includes(kind)) wrong.push(`the film has no ${kind}`);
  const { stderr } = spawnSync("ffmpeg", ["-hide_banner", "-nostats", "-i", file, "-map", "0:a", "-af", "ebur128=peak=true", "-f", "null", "-"], { encoding: "utf8" }), loud = Number(/I:\s+(-?[\d.]+) LUFS\s+Threshold/.exec(stderr.slice(stderr.lastIndexOf("Summary")))?.[1]), peak = Number(/Peak:\s+(-?[\d.]+) dBFS/.exec(stderr.slice(stderr.lastIndexOf("Summary")))?.[1]);
  if (!(loud > -19 && loud < -15)) wrong.push(`the loudness is ${loud} LUFS, and the films before are near -17`); if (!(peak < -1)) wrong.push(`the peak is ${peak} dBFS`);
  const texts = ["film.json", "stage.js", ...readdirSync(join(folder, "data"), { recursive: true }).map((one) => join("data", one))].filter((one) => /\.(json|js|svg|abc|txt|md)$/.test(one)); for (const one of texts) wrong.push(...notInAFilm(one, one === "film.json" ? filmText(film) : readFileSync(join(folder, one), "utf8"), film.never));
  const at = join(work(folder), "check"); rmSync(at, { recursive: true, force: true }); mkdirSync(at, { recursive: true });
  const files = twoOfEach(plan).map((t) => { const one = join(at, `t${t.toFixed(1).padStart(5, "0")}.jpg`); quiet("ffmpeg", "-v", "error", "-y", "-ss", t.toFixed(2), "-i", file, "-frames:v", "1", "-q:v", "3", one); return one; }); sheet(files, join(at, "sheet.jpg"), 2, 940); sheet(files, join(at, "phone.jpg"), 3, 390);
  console.log(`${file}\n${long} s, ${loud} LUFS, peak ${peak} dBFS, sha256 ${quiet("sha256sum", file).slice(0, 64)}\nto look at: ${join(at, "sheet.jpg")} and, at a phone's width, ${join(at, "phone.jpg")}`);
  if (wrong.length) throw new Wrong(wrong.join("\n")); console.log("Its length, its sound and its texts hold. Nobody has watched it by this command.");
}

const COMMANDS = { new: begin, record, voice, plan, music, stills, draw: drawn, join: joined, check };
async function main([command, folder, ...args]) {
  if (!Object.hasOwn(COMMANDS, command ?? "") || !folder) { console.error(`usage: film.mjs ${Object.keys(COMMANDS).join("|")} <folder>`); return 2; }
  try { await COMMANDS[command](resolve(folder), args); return 0; } catch (error) { console.error(error instanceof Wrong ? error.message.split("\n").map((one) => `✗ ${one}`).join("\n") : error.message); return 1; }
}
if (process.argv[1] && existsSync(process.argv[1]) && fileURLToPath(import.meta.url) === realpathSync(process.argv[1])) process.exitCode = await main(process.argv.slice(2));
