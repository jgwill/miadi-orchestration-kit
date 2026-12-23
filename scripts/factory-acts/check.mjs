#!/usr/bin/env node
/**
 * Checks that each act still has its door and each box of the drawings its file (jgwill/Miadi#1267).
 *
 *   node scripts/factory-acts/check.mjs            the files, the boxes, the skill's table
 *   node scripts/factory-acts/check.mjs --live     also starts the plugin's tool servers and asks each for its tools
 *   node scripts/factory-acts/check.mjs --write    writes the skill's table again from acts.json
 *   --miadi <folder>   a checkout of jgwill/Miadi (default $MIADI_SRC). Without one its files are said not checked.
 *
 * Exit 0: all there. Exit 1: a line says what is gone. A file that was not checked is said, and does not fail.
 */
import { spawn } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { loadActs } from "./table.mjs";

const KIT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const SPEC = "rispecs/server-and-client-agents";
const DOC = `${SPEC}/09-specify-each-act-has-a-door.md`;
const SKILL = "skills/factory-acts/SKILL.md";
const PLUGIN = "claude/miadi-chronicle-episode-kit";
const START = "<!-- acts: written by scripts/factory-acts/check.mjs --write -->";
const END = "<!-- /acts -->";

const json = (root, path) => JSON.parse(readFileSync(join(root, path), "utf8"));

/** The rows of the table the skill shows: what to do, the door, what gives it to a session. */
export function actsTable(acts) {
  const rows = acts.map((act) => {
    const names = act.door ? [act.door.name, ...(act.door.also ?? [])].map((name) => `\`${name}\``).join(", ") : null;
    const how = act.door?.how ? `${names}: ${act.door.how}` : names;
    return `| ${act.says} | ${how ?? (act.on_purpose ? `none: ${act.on_purpose}` : "none yet")} | ${act.door ? (act.door.server ?? act.door.kind) : ""} |`;
  });
  return ["| to do this | use | where it is |", "|---|---|---|", ...rows].join("\n");
}

/** Every box the drawings hold: the entities, and the participants of the scenarios. */
export function boxesOf(root, spec = SPEC) {
  const system = readdirSystem(root, spec);
  const boxes = new Map();
  for (const { path } of system.members) {
    const drawing = json(root, join(spec, path));
    for (const box of [...(drawing.entities ?? []), ...(drawing.participants ?? [])]) boxes.set(box.name, [...(boxes.get(box.name) ?? []), path]);
  }
  return boxes;
}
const readdirSystem = (root, spec) => json(root, join(spec, "server-and-client-agents.sysdf.json"));

/** The implementation table of the specification: box → its files. */
export function filesOfBoxes(markdown) {
  const section = markdown.split(/^## What is implemented$/m)[1]?.split(/^## /m)[0] ?? "";
  const rows = new Map();
  for (const line of section.split("\n")) {
    const cells = line.split("|").map((cell) => cell.trim());
    if (cells.length < 4 || !/^`\w+`$/.test(cells[1])) continue;
    rows.set(cells[1].slice(1, -1), [...cells[2].matchAll(/`([^`]+)`/g)].map((m) => m[1]));
  }
  return rows;
}

/** Where a named file is: in this kit, or in a checkout of the repository it names. Null: not checked here. */
export function placeOf(file, { kit = KIT, miadi } = {}) {
  const other = /^jgwill\/Miadi:(.+)$/.exec(file);
  if (!other) return join(kit, file);
  return miadi ? join(miadi, other[1]) : null;
}

/** Ask one tool server for its tools, the way Claude Code starts it from the plugin's .mcp.json. */
function toolsOf(server, pluginRoot, seconds = 50) {
  const fill = (text) =>
    text.replace(/\$\{(\w+)(?::-([^}]*))?\}/g, (_, name, otherwise = "") => (name === "CLAUDE_PLUGIN_ROOT" ? pluginRoot : process.env[name] || otherwise));
  return new Promise((done) => {
    const child = spawn(server.command, server.args.map(fill), {
      env: { ...process.env, ...Object.fromEntries(Object.entries(server.env ?? {}).map(([k, v]) => [k, fill(v)])) },
      stdio: ["pipe", "pipe", "ignore"],
    });
    let text = "";
    const end = (answer) => {
      clearTimeout(timer);
      child.kill();
      done(answer);
    };
    const timer = setTimeout(() => end({ error: `no answer in ${seconds} s` }), seconds * 1000);
    child.on("error", (error) => end({ error: error.message }));
    child.on("exit", (code) => end({ error: `it stopped with ${code}` }));
    child.stdout.on("data", (chunk) => {
      text += chunk;
      for (const line of text.split("\n")) {
        try {
          const message = JSON.parse(line);
          if (message.id === 2) end({ tools: message.result.tools.map((tool) => tool.name) });
        } catch {
          /* a line not whole yet */
        }
      }
    });
    const say = (message) => child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", ...message })}\n`);
    say({ id: 1, method: "initialize", params: { protocolVersion: "2024-11-05", capabilities: {}, clientInfo: { name: "factory-acts-check", version: "1" } } });
    say({ method: "notifications/initialized" });
    say({ id: 2, method: "tools/list" });
  });
}

export async function check({ kit = KIT, miadi, live = false } = {}) {
  const gone = [];
  const skipped = new Set();
  const acts = loadActs();
  const look = (file, forWhat) => {
    const place = placeOf(file, { kit, miadi });
    if (!place) skipped.add(file);
    else if (!existsSync(place)) gone.push(`${forWhat}: no file ${file}`);
  };

  for (const act of acts) if (act.door) look(act.door.file, `the door of "${act.says}"`);

  const rows = filesOfBoxes(readFileSync(join(kit, DOC), "utf8"));
  for (const [box, drawings] of boxesOf(kit)) {
    const files = rows.get(box);
    if (!files?.length) gone.push(`the box ${box} (${drawings.join(", ")}) names no file in ${DOC}`);
    for (const file of files ?? []) look(file, `the box ${box}`);
    rows.delete(box);
  }
  for (const box of rows.keys()) gone.push(`${DOC} names a box ${box} that no drawing holds`);

  const skill = readFileSync(join(kit, SKILL), "utf8");
  if (!skill.includes(`${START}\n${actsTable(acts)}\n${END}`)) gone.push(`${SKILL} does not show acts.json as it is: run check.mjs --write`);

  if (live) {
    const servers = json(kit, `${PLUGIN}/.mcp.json`).mcpServers;
    const asked = [...new Set(acts.map((act) => act.door?.server).filter(Boolean))];
    const answers = await Promise.all(asked.map(async (name) => [name, servers[name] ? await toolsOf(servers[name], join(kit, PLUGIN)) : { error: `not in ${PLUGIN}/.mcp.json` }]));
    for (const [name, { tools, error }] of answers) {
      if (error) gone.push(`the tool server ${name}: ${error}`);
      else
        for (const act of acts.filter((one) => one.door?.server === name))
          for (const tool of [act.door.name, ...(act.door.also ?? [])]) if (!tools.includes(tool)) gone.push(`the door of "${act.says}": ${name} at its pin offers no tool ${tool}`);
    }
  }
  return { gone, skipped: [...skipped], acts: acts.length, boxes: boxesOf(kit).size };
}

function write(kit = KIT) {
  const path = join(kit, SKILL);
  const text = readFileSync(path, "utf8");
  const [before, rest] = text.split(START);
  const after = rest?.split(END)[1];
  if (after === undefined) throw new Error(`${SKILL} has no place for the table`);
  writeFileSync(path, `${before}${START}\n${actsTable(loadActs())}\n${END}${after}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const at = args.indexOf("--miadi");
  const miadi = at >= 0 ? args[at + 1] : process.env.MIADI_SRC;
  if (args.includes("--write")) write();
  const { gone, skipped, acts, boxes } = await check({ miadi: miadi && existsSync(miadi) ? miadi : undefined, live: args.includes("--live") });
  for (const line of gone) console.log(`GONE  ${line}`);
  for (const file of skipped) console.log(`not checked, no checkout of its repository here: ${file}`);
  console.log(`${acts} acts, ${boxes} boxes, ${gone.length} gone, ${skipped.length} not checked${args.includes("--live") ? ", tool servers asked" : ""}`);
  process.exitCode = gone.length ? 1 : 0;
}
