// The three layouts side by side, on one page that holds its pictures and the working layouts, so it opens from anywhere.
//   node side-by-side.mjs <folder with the pictures of shots.mjs, as .webp> <the page to write>
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const here = fileURLToPath(new URL(".", import.meta.url));
const [pictures, page] = process.argv.slice(2);
const read = (name) => readFileSync(join(here, name), "utf8");
const said = JSON.parse(read("side-by-side.json"));

const sizes = [["phone-390", "iPhone, 390 px", 390, 664], ["phone-440", "Large iPhone, 440 px", 440, 776], ["tablet-upright-820", "iPad upright, 820 px", 820, 1106], ["tablet-side-1180", "iPad on its side, 1180 px", 1180, 746]];
const states = [["words", "Reading"], ["drawing", "With a drawing"], ["recording", "Recording"], ["list", "The list"]];
const picture = (name) => "data:image/webp;base64," + readFileSync(join(pictures, `${name}.webp`)).toString("base64");
// A layout as one text: its styles and scripts inside it, for a frame that has no address of its own.
const whole = (file) => read(file).replace(/<link rel="stylesheet" href="parts.css">/, () => `<style>${read("parts.css")}</style>`).replace(/<script src="([^"]+)"><\/script>/g, (all, src) => `<script>${read(src)}</script>`);
const icon = (d) => `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const play = icon('<path d="M6 4l14 8-14 8z" fill="currentColor"/>'), cross = icon('<path d="M6 6l12 12M18 6 6 18"/>'), check = icon('<path d="M5 12.500l4.500 4.500L19 7.500"/>');
const text = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");

const card = (o) => `<article class="card${o.chosen ? " chosen" : ""}">
<h3><b>${o.code}</b> ${text(o.name)}</h3>${o.chosen ? `<p class="mark">${check} ${text(o.chosen)}</p>` : ""}
<p>${text(o.what)}</p>
<ul>${o.points.map((p) => `<li>${text(p)}</li>`).join("")}</ul>
<button type="button" class="try" data-try="${o.code}">${play} Try ${o.code} here</button></article>`;
const row = ([size, name, w, h]) => `<section><h2>${name}</h2><div class="three ${w > h ? "side" : ""}">${said.layouts.map((o) => `<figure><button type="button" class="shot" aria-label="${o.code}, ${name}, larger">${states.map(([state, words], n) => `<img decoding="sync" data-state="${state}" ${n ? "hidden" : ""} alt="${o.code}, ${text(o.name)}: ${words.toLowerCase()}, ${name}" width="${w}" height="${h}" src="${picture(`${o.code.toLowerCase()}-${size}-${state}`)}">`).join("")}</button><figcaption>${o.code}</figcaption></figure>`).join("")}</div></section>`;

writeFileSync(page, `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><meta name="theme-color" content="#151515"><title>${text(said.title)}</title>
<style>
:root { color-scheme:dark; --gold:#d4a843; }
* { box-sizing:border-box; }
body { margin:0; background:#151515; color:#f9f9f9; font:1rem/1.5 "Nunito", system-ui, sans-serif; overflow-wrap:anywhere; -webkit-text-size-adjust:100%; }
main { max-width:76rem; margin:0 auto; padding:max(20px, env(safe-area-inset-top)) max(14px, env(safe-area-inset-right)) 60px max(14px, env(safe-area-inset-left)); }
h1 { margin:0 0 8px; font-size:1.55rem; line-height:1.25; } h2 { margin:34px 0 10px; font-size:1.05rem; color:#d0d0d0; } h3 { margin:0; font-size:1.08rem; }
p { margin:8px 0; max-width:46rem; color:#d0d0d0; } .card p { max-width:none; }
.cards { display:grid; grid-template-columns:repeat(auto-fit, minmax(min(100%, 19rem), 1fr)); gap:12px; margin-top:18px; }
.card { display:flex; flex-direction:column; padding:14px 16px 16px; border:1px solid #404040; border-radius:14px; background:#1c1c1c; }
.card.chosen { border-color:var(--gold); } .mark { display:flex; gap:6px; align-items:center; color:#f9f9f9; font-weight:700; } .mark svg { flex:none; color:#6cc28a; }
.card ul { margin:4px 0 14px; padding-left:18px; color:#d0d0d0; } .card li { margin:4px 0; }
button { font:inherit; color:inherit; cursor:pointer; -webkit-tap-highlight-color:transparent; } button:focus-visible { outline:2px solid var(--gold); outline-offset:2px; }
.try { display:flex; align-items:center; justify-content:center; gap:8px; min-height:46px; margin-top:auto; border:0; border-radius:12px; background:var(--gold); color:#151515; font-weight:800; }
.states { position:sticky; top:0; z-index:2; display:grid; grid-template-columns:repeat(4, 1fr); gap:4px; margin:30px -4px 0; padding:8px 4px; background:#151515; }
.states button { min-height:48px; padding:4px 6px; border:1px solid #404040; border-radius:12px; background:#1c1c1c; color:#d0d0d0; font-size:.9rem; line-height:1.15; }
.states button[aria-pressed="true"] { border-color:var(--gold); color:#f9f9f9; font-weight:700; }
.three { display:grid; grid-template-columns:repeat(3, minmax(0, 1fr)); gap:10px; max-width:56rem; } .three.side { max-width:none; }
figure { margin:0; } figcaption { margin-top:4px; text-align:center; font-weight:700; color:#d0d0d0; }
.shot { display:block; width:100%; padding:0; border:1px solid #404040; border-radius:10px; overflow:hidden; background:#0b1512; } .shot img { display:block; width:100%; height:auto; } .shot img[hidden] { display:none; }
.over { position:fixed; inset:0; z-index:9; display:none; flex-direction:column; background:#0d0d0d; } .over.open { display:flex; }
.over header { display:flex; align-items:center; gap:8px; padding:env(safe-area-inset-top) 8px 0 16px; border-bottom:1px solid #404040; } .over header span { flex:1; min-width:0; color:#d0d0d0; font-size:.9rem; }
.over header button { display:grid; place-items:center; width:48px; height:48px; border:0; background:none; }
.over .in { flex:1; min-height:0; overflow:auto; } .over iframe { display:block; width:100%; height:100%; border:0; } .over img { display:block; max-width:100%; margin:0 auto; height:auto; }
</style></head><body><main>
<h1>${text(said.title)}</h1>
${said.opening.map((p) => `<p>${text(p)}</p>`).join("\n")}
<div class="cards">${said.layouts.map(card).join("")}</div>
<div class="states" role="group" aria-label="What the pictures show">${states.map(([state, words], n) => `<button type="button" data-show="${state}" aria-pressed="${!n}">${words}</button>`).join("")}</div>
${sizes.map(row).join("\n")}
<h2>What a reader found</h2>
${said.critic.map((p) => `<p>${text(p)}</p>`).join("\n")}
<p>${text(said.closing)}</p>
</main>
<div class="over" role="dialog" aria-modal="true"><header><span></span><button type="button" aria-label="Close" title="Close">${cross}</button></header><div class="in"></div></div>
<script>
(function () {
  var layouts = ${JSON.stringify(Object.fromEntries(said.layouts.map((o) => [o.code, [o.name, whole(o.file)]]))).replace(/</g, "\\u003c")};
  var over = document.querySelector(".over"), inside = over.querySelector(".in"), name = over.querySelector("span"), from = null;
  function open(words, el, by) { from = by; name.textContent = words; inside.textContent = ""; inside.appendChild(el); over.classList.add("open"); document.body.style.overflow = "hidden"; over.querySelector("button").focus(); }
  function close() { over.classList.remove("open"); inside.textContent = ""; document.body.style.overflow = ""; if (from) from.focus(); }
  over.querySelector("button").addEventListener("click", close);
  addEventListener("keydown", function (e) { if (e.key === "Escape") close(); });
  document.querySelectorAll("[data-try]").forEach(function (b) { b.addEventListener("click", function () { var f = document.createElement("iframe"), o = layouts[b.dataset.try]; f.title = o[0]; f.srcdoc = o[1]; open(b.dataset.try + ", " + o[0] + ". Invented; nothing is recorded.", f, b); }); });
  document.querySelectorAll("[data-show]").forEach(function (b) { b.addEventListener("click", function () {
    document.querySelectorAll("[data-show]").forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); });
    document.querySelectorAll(".shot img").forEach(function (i) { i.hidden = i.dataset.state !== b.dataset.show; });
  }); });
  document.querySelectorAll(".shot").forEach(function (b) { b.addEventListener("click", function () { var i = b.querySelector("img:not([hidden])"), big = i.cloneNode(); open(i.alt, big, b); }); });
})();
</script></body></html>
`);
