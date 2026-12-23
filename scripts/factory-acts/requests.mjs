// The raw requests a shell command or a script sends to the factory.
//
// One command can hold several requests, a loop over paths, a helper that takes the method and
// the path as arguments, or a program given to node or python. Each form that was found in the
// capture of 2026-12 is read here. A request whose address cannot be read is returned with
// `path: null`, so the measure counts what it could not read and does not hide it.

/** The factory's services, by what an address starts with. The first that matches wins. */
export const SERVICES = [
  ["site", /^(https?:\/\/)?((localhost|127\.0\.0\.1|gaia):3335|miadi\.sanctuaireagentique\.com|miadi\.tail3b11eb\.ts\.net|miadi\.jgwill\.com)(?=[/?]|$)/],
  ["wheel", /^(https?:\/\/)?((localhost|127\.0\.0\.1|100\.122\.84\.81):8040)(?=[/?]|$)/],
  ["connector", /^(https?:\/\/)?((localhost|127\.0\.0\.1):3337|mcp\.sanctuaireagentique\.com)(?=[/?]|$)/],
  ["review", /^(https?:\/\/)?miadi-review-service\.vercel\.app(?=[/?]|$)/],
];

/** The host's own variables that hold one of these addresses. */
const HOST_VARIABLES = {
  MIADI_API_URL: "http://127.0.0.1:3335",
  MIADI_PUBLIC_URL: "http://127.0.0.1:3335",
  MIADI_BASE_URL: "http://127.0.0.1:3335",
  MIADI_CHRONICLE_MW_URL: "http://127.0.0.1:8040",
  MW_API_URL: "http://127.0.0.1:8040",
  MIADI_CONNECTOR_PUBLIC_URL: "http://127.0.0.1:3337",
  MIADI_REVIEW_SERVICE_URL: "https://miadi-review-service.vercel.app",
};

export function serviceOf(url) {
  for (const [name, re] of SERVICES) {
    const m = re.exec(url);
    if (m) return { service: name, path: url.slice(m[0].length).replace(/[?#\s].*$/s, "") || "/", query: (/\?([^#]*)/.exec(url) || [])[1] || "" };
  }
  return null;
}

/** Heredoc bodies that are written to a file or a message are text, not requests. */
export function dropWrittenText(command) {
  const lines = command.split("\n");
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    out.push(line);
    const m = /<<-?\s*(['"]?)([A-Za-z_][A-Za-z0-9_]*)\1/.exec(line);
    if (!m) continue;
    const runs = /\b(python3?|node|bash|sh|zsh|deno|bun|tsx)\b[^|;&]*<<-?/.test(line) && !/\b(cat|tee)\b[^|;&]*<<-?/.test(line);
    let end = i + 1;
    while (end < lines.length && lines[end].trim() !== m[2]) end++;
    if (runs) for (let j = i + 1; j < Math.min(end, lines.length); j++) out.push(lines[j]);
    i = end;
  }
  return out.join("\n");
}

/** Read shell words from `from` to the end of that simple command. */
function shellWords(text, from) {
  const words = [];
  let word = "";
  let started = false;
  let i = from;
  const push = () => { if (started) words.push(word); word = ""; started = false; };
  for (; i < text.length; i++) {
    const c = text[i];
    if (c === "\\" && text[i + 1] === "\n") { push(); i++; continue; }
    if (c === "\\") { word += text[i + 1] ?? ""; started = true; i++; continue; }
    if (c === "'") { const e = text.indexOf("'", i + 1); word += text.slice(i + 1, e < 0 ? undefined : e); started = true; if (e < 0) { i = text.length; break; } i = e; continue; }
    if (c === '"') {
      started = true;
      let j = i + 1;
      while (j < text.length && text[j] !== '"') {
        if (text[j] === "\\") { word += text[j + 1] ?? ""; j += 2; continue; }
        if (text[j] === "$" && text[j + 1] === "(") { let d = 1; let k = j + 2; while (k < text.length && d > 0) { if (text[k] === "(") d++; if (text[k] === ")") d--; k++; } word += "$(…)"; j = k; continue; }
        word += text[j++];
      }
      i = j;
      continue;
    }
    if (c === "$" && text[i + 1] === "(") { let d = 1; let k = i + 2; while (k < text.length && d > 0) { if (text[k] === "(") d++; if (text[k] === ")") d--; k++; } word += "$(…)"; started = true; i = k - 1; continue; }
    if (/\s/.test(c)) { push(); if (c === "\n") break; continue; }
    if (c === "|" || c === ";" || c === ")" || c === "`" || c === "<") { push(); if (c === "<") { while (i < text.length && !/[|;\n]/.test(text[i])) i++; i--; continue; } break; }
    if (c === "&") { if (text[i - 1] === ">" || text[i + 1] === ">") { word += c; continue; } push(); break; }
    word += c; started = true;
  }
  push();
  return { words, end: i };
}

const VAR = /\$\{?([A-Za-z_][A-Za-z0-9_]*)(?:[:][-=?][^}]*)?\}?/g;

function assignments(text) {
  const vars = {};
  for (const m of text.matchAll(/(?:^|[\s;&(])(?:export\s+|const\s+|let\s+|var\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(["'`]?)([^\s"'`;&|()]*)\2/g)) {
    if (!(m[1] in vars) || /^https?:/.test(m[3])) vars[m[1]] = m[3];
  }
  return vars;
}

function expand(text, vars, depth = 0) {
  if (depth > 4) return text;
  const next = text.replace(VAR, (all, name) => (name in vars && vars[name] !== undefined && !vars[name].includes(all) ? vars[name] : HOST_VARIABLES[name] ?? all));
  return next === text ? text : expand(next, vars, depth + 1);
}

/** `for p in a b c; do … done`: the values each loop gives its name. */
function loops(text) {
  const found = {};
  for (const m of text.matchAll(/\bfor\s+([A-Za-z_][A-Za-z0-9_]*)\s+in\s+([^;\n]*?)\s*[;\n]\s*do\b/g)) {
    const words = shellWords(m[2], 0).words.filter((w) => !w.includes("$("));
    if (words.length > 0) found[m[1]] = words.slice(0, 60);
  }
  return found;
}

const VALUE_FLAGS = /^(-H|--header|-m|--max-time|-w|--write-out|-u|--user|-A|-e|-b|--cookie|-c|--cookie-jar|-K|--connect-timeout|--retry|--retry-delay|-F|--form|--form-string|--resolve|-x)$/;
const DATA_FLAGS = /^(-d|--data|--data-raw|--data-binary|--data-urlencode|--json|-T|--upload-file)$/;

function readCurl(words) {
  let method = null;
  let data = false;
  let getFlag = false;
  let discards = false;
  let auth = false;
  const urls = [];
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (w === "-X" || w === "--request") { method = words[++i] ?? null; continue; }
    if (/^-X./.test(w)) { method = w.slice(2); continue; }
    if (/^--request=/.test(w)) { method = w.slice(10); continue; }
    if (w === "-I" || w === "--head" || /^-[a-zA-Z]*I[a-zA-Z]*$/.test(w)) { method ??= "HEAD"; continue; }
    if (w === "-G" || w === "--get" || /^-[sSfLk]*G[sSfLk]*$/.test(w)) { getFlag = true; continue; }
    if (DATA_FLAGS.test(w)) { data = true; i++; continue; }
    if (/^--data[a-z-]*=/.test(w)) { data = true; continue; }
    if (w === "-F" || w === "--form") data = true;
    if (w === "-o" || w === "--output" || /^-[a-zA-Z]*o$/.test(w)) { if ((words[i + 1] ?? "") === "/dev/null") discards = true; i++; continue; }
    if (/^-[a-zA-Z]*o\/dev\/null$/.test(w)) { discards = true; continue; }
    if (VALUE_FLAGS.test(w)) { if (/authorization|cookie/i.test(words[i + 1] ?? "")) auth = true; i++; continue; }
    if (/^-/.test(w)) continue;
    if (/^\d*>/.test(w) || w === "&") continue;
    urls.push(w);
  }
  const verb = (method || (data && !getFlag ? "POST" : "GET")).toUpperCase();
  return { method: verb, discards, auth, urls };
}

/** Requests of a program in JavaScript or Python: fetch, requests, urllib, httpx. */
function readProgram(text, vars) {
  const out = [];
  const seen = new Set();
  const call = /\b(fetch|requests\.(get|post|put|patch|delete|request)|httpx\.(get|post|put|patch|delete)|urlopen|urllib\.request\.Request|Request|axios\.(get|post|put|patch|delete))\s*\(\s*(?:["'](GET|POST|PUT|PATCH|DELETE)["']\s*,\s*)?f?(["'`]?)([^\n]*)/g;
  for (const m of text.matchAll(call)) {
    const rest = m[7] ?? "";
    let url = m[6] ? rest.split(m[6])[0] : rest.split(/[,)\s]/)[0];
    const after = text.slice(m.index, m.index + 420);
    if (!m[6]) url = `\${${url}}`;
    const named = /method\s*[:=]\s*["'`]([A-Za-z]+)["'`]/.exec(after.slice(0, 320));
    const method = (m[2] || m[3] || m[4] || m[5] || (named && named[1]) || (/\bdata\s*=/.test(after.slice(0, 200)) && /urllib|Request/.test(m[1]) ? "POST" : "GET")).toUpperCase();
    const concat = /^\s*\+\s*["'`]([^"'`]+)["'`]/.exec(m[6] ? rest.slice(url.length + 1) : rest.slice(rest.split(/[,)\s]/)[0].length));
    const full = expand((url + (concat ? concat[1] : "")).replace(/\{([A-Za-z_][A-Za-z0-9_]*)\}/g, "${$1}").replace(/\$\$\{/g, "${"), vars);
    const key = `${method} ${full}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ method, url: full, discards: false, auth: /authorization/i.test(text), form: "program" });
  }
  return out;
}

/**
 * Every request of one command. `form` is `curl` or `program`.
 * `path: null` marks a request whose address holds a value the command does not say.
 */
export function requestsOf(command) {
  const text = dropWrittenText(command);
  const vars = assignments(text);
  const loop = loops(text);
  const found = [];

  // sh -c '… "$0" … "$1"' 'POST' '/api/…': the helper's own arguments hold the method and the path.
  let body = text;
  const helper = /\b(?:ba)?sh -l?c (?=['"])/.exec(text);
  if (helper) {
    const from = helper.index + helper[0].length;
    const { words, end } = shellWords(text, from);
    if (/\bcurl\b/.test(words[0] ?? "")) {
      const args = words.slice(1);
      body = `${text.slice(0, helper.index)}\n${words[0].replace(/\$\{?(\d)\}?/g, (all, n) => args[Number(n)] ?? all)}\n${text.slice(end)}`;
    }
  }

  for (const m of body.matchAll(/(^|[\s;|&(`"'!=])curl(?=\s)/g)) {
    const at = m.index + m[1].length;
    const before = body.slice(Math.max(0, at - 40), at);
    if (/(grep|rg|which|command -v|man|type|apt|install|echo|test)\s+[^|;&\n]*$/.test(before)) continue;
    const { words } = shellWords(body, at + 4);
    const req = readCurl(words);
    for (const raw of req.urls) {
      const names = [...raw.matchAll(VAR)].map((v) => v[1]).filter((n) => n in loop);
      const variants = names.length > 0 ? loop[names[0]].map((v) => ({ ...vars, [names[0]]: v })) : [vars];
      for (const scope of variants) {
        const url = expand(raw, scope);
        if (/^[^/$]*$/.test(url) && !/[.:]/.test(url)) continue;
        found.push({ method: req.method.includes("$") ? "?" : req.method, url, discards: req.discards, auth: req.auth, form: "curl" });
      }
    }
  }
  if (/\b(fetch|urlopen|Request|requests\.|httpx\.|axios\.)/.test(body)) found.push(...readProgram(body, vars));

  return found
    .map((r) => {
      const at = serviceOf(r.url);
      if (at) return { ...r, ...at, url: undefined };
      return /\/api\//.test(r.url) && /^\$/.test(r.url) ? { ...r, service: null, path: r.url.slice(r.url.indexOf("/api/")).replace(/\?.*$/, ""), query: "", url: undefined } : null;
    })
    .filter(Boolean);
}

/** An address with the ids taken out, so two episodes make one row. */
export function shapeOf(path) {
  return (
    path
      .replace(/%3A/gi, ":")
      .split("/")
      .map((s, i, all) => {
        if (i < 2 || s === "") return s;
        if (/[$`]|\(…\)|\{/.test(s)) return ":id";
        if (/^(fu-\d+|undefined|null)$/.test(s) || /await\b/.test(s)) return ":id";
        if (/^\d+$/.test(s) || /^\d{4}-\d{2}-\d{2}/.test(s) || /^[0-9a-f]{8}-[0-9a-f-]{8,}/i.test(s) || /^(node|circle|edge|ceremony|beat|chart|person|human|agent)[:_]/.test(s) || /^2\d{11}/.test(s) || /\d{6,}/.test(s)) return ":id";
        if (/\.(md|txt|json|ya?ml|png|jpg|html|mp3|m4a)$/i.test(s)) return ":file";
        return s;
      })
      .join("/")
      .replace(/(\/:id)+(\/:file)?$/, (m) => m.replace(/(\/:id){2,}/, "/:id"))
      .replace(/\/$/, "") || "/"
  );
}

/** A request that only asks whether the site answers, or draws a page. */
export function isSiteTest(r) {
  if (r.discards || r.method === "HEAD" || r.method === "OPTIONS") return true;
  if (r.path === "/health" || /^\/api\/health\b/.test(r.path)) return true;
  if (r.service === "site" && !r.path.startsWith("/api/")) return true;
  if (r.service === "connector" && !r.path.startsWith("/api/")) return true;
  if (r.service === "review" && !r.path.startsWith("/api/")) return true;
  if (r.service === "wheel" && !r.path.startsWith("/api/")) return true;
  return false;
}
