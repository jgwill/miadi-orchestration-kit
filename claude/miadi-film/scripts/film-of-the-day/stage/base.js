// What every film draws with. A film's own stage.js comes after it, and calls scene(id, build) once for each scene.
// The picture is a function of time: window.seek(seconds) draws one frame, always the same one.
const FILM = window.FILM, { scenes, icons, data, seconds: TOTAL } = FILM;
const NS = "http://www.w3.org/2000/svg", stage = document.getElementById("stage"), S = Object.fromEntries(scenes.map((s) => [s.id, s]));
const GOLD = "#d4a843", GREEN = "#6cc28a", RED = "#ff7b72", LINE = "#404040", FAINT = "#a3a3a3", DIM = "#d0d0d0", MONO = "JetBrains Mono";
const clamp = (v) => Math.max(0, Math.min(1, v)), mix = (a, b, p) => a + (b - a) * p;
/** 0 before `at`, 1 after `at + took`, soft at both ends. */
const ease = (t, at, took = .6) => { const p = clamp((t - at) / took); return p * p * (3 - 2 * p); };
const el = (parent, tag, { css = "", cls = "", html = "", ...attributes } = {}) => {
  const node = document.createElement(tag); if (cls) node.className = cls; if (css) node.style.cssText = css; if (html) node.innerHTML = html;
  for (const [k, v] of Object.entries(attributes)) node.setAttribute(k, v); parent.append(node); return node;
};
const svg = (parent, tag, attributes = {}) => { const node = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attributes)) node.setAttribute(k, v); parent.append(node); return node; };
const icon = (name, size) => `<svg class="icon" width="${size}" height="${size}" viewBox="0 0 24 24">${icons[name]}</svg>`;
const show = (node, p, dy = 14) => { node.style.opacity = p; node.style.transform = `translateY(${(1 - p) * dy}px)`; };
const fade = (node, p) => { node.style.opacity = p; };
const canvas = (node) => svg(node, "svg", { width: 1920, height: 1080, viewBox: "0 0 1920 1080", style: "left:0;top:0;position:absolute" });
const write = (parent, x, y, text, { size = 34, fill = "#f9f9f9", weight = 500, anchor = "start", font = "Inter" } = {}) => { const node = svg(parent, "text", { x, y, fill, "font-size": size, "font-weight": weight, "text-anchor": anchor, "font-family": font }); node.textContent = text; return node; };
const glyph = (parent, name, x, y, size, colour) => { if (!icons[name]) throw new Error(`no icon is named ${name}`); const g = svg(parent, "g", { transform: `translate(${x} ${y}) scale(${size / 24})`, fill: "none", stroke: colour, "stroke-width": 1.9, "stroke-linecap": "round", "stroke-linejoin": "round" }); g.innerHTML = icons[name]; return g; };
const disc = (map, x, y, name, r = 100) => { const g = svg(map, "g"), ring = svg(g, "circle", { cx: x, cy: y, r, fill: "#1c1c1c", stroke: LINE, "stroke-width": 4 }), sign = glyph(g, name, x - r * .5, y - r * .5, r, DIM); return { g, tint: (colour, fill = "#1c1c1c") => { ring.setAttribute("stroke", colour); ring.setAttribute("fill", fill); sign.setAttribute("stroke", colour); } }; };
const heading = (node, s, width = 1680) => { const box = el(node, "div", { css: `left:120px;top:84px;width:${width}px` }); el(box, "h1", { html: s.title }); return box; };
const fact = (node, html, top = 850) => el(node, "p", { css: `left:120px;top:${top}px;width:1680px;font-size:34px;color:${FAINT}`, html });

const draw = {}, under = [];
/** One scene: build(node, scene) makes its shapes once and gives back at(t), t in seconds of the scene. */
const scene = (id, build) => { if (!S[id]) throw new Error(`film.json has no scene ${id}`); const node = el(stage, "section", { cls: "scene" }); node.id = id; draw[id] = { node, at: build(node, S[id]) }; };
/** What stays under every scene, a line of the week for instance: at(t), t in seconds of the film. */
const always = (node, at) => under.push({ node, at });

window.seek = (t) => {
  for (const { at } of under) at(t);
  scenes.forEach((s, i) => {
    const { node, at } = draw[s.id], first = i === 0, last = i === scenes.length - 1;
    const on = (first ? 1 : ease(t, s.from, .4)) * (last ? 1 - ease(t, TOTAL - 1, 1) : 1 - ease(t, s.to - .4, .4));
    node.style.opacity = on; node.style.visibility = on > 0 ? "visible" : "hidden"; if (on > 0) at(t - s.from);
  });
};
/** What the stage holds now, as one number: two frames that hold the same are the same picture. */
window.holds = () => {
  const held = [...under.map(({ node }) => node), ...scenes.map((s) => draw[s.id].node).filter((node) => node.style.visibility !== "hidden")].map((node) => node.outerHTML).join("");
  let hash = 5381; for (let i = 0; i < held.length; i += 1) hash = (hash * 33 + held.charCodeAt(i)) | 0;
  return hash;
};
/** After the film's stage.js: every scene is drawn once, so a fault is said before the first frame. */
window.finish = async () => {
  const missing = scenes.filter((s) => !draw[s.id]).map((s) => s.id); if (missing.length) throw new Error(`stage.js draws no ${missing.join(", ")}`);
  await Promise.all([document.fonts.load("600 30px Inter"), document.fonts.load("400 30px 'JetBrains Mono'"), ...[...document.images].map((one) => one.decode().catch(() => { throw new Error(`${one.getAttribute("src")} is not a picture that can be shown`); }))]);
  for (const s of scenes) window.seek((s.from + s.to) / 2);
  window.seek(0);
};
