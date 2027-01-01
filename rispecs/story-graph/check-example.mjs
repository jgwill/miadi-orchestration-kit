// The rules of SPEC.md, run on the invented example of packages/miadi-twine. No dependency, and nothing is built from here.
//   node rispecs/story-graph/check-example.mjs            compares examples/seed-library.graph.json with what the rules give
//   node rispecs/story-graph/check-example.mjs --write    writes it
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";

const here = (path) => new URL(path, import.meta.url);
const companion = JSON.parse(readFileSync(here("../../packages/miadi-twine/fixtures/companion/example/companion.json"), "utf8"));

/** The last scene goes on to the film's end, which may come a little after its own. */
const sceneAt = (form, t) => form.windows.find((w, i) => w.start_s <= t && (t < w.end_s || i === form.windows.length - 1));

/** The points and the links of a companion, in the manifest's order. The words, sources and claims stay in the companion. */
export function graphOf(form) {
  const phrase = new Map(form.phrases.map((p) => [p.id, p])), page = new Map(form.concepts.map((c) => [c.id, `page:${c.passage}`]));
  return {
    companion: form.companion_id,
    companion_version: form.companion_version,
    film: { version: form.film.version, sha256: form.film.sha256, duration_s: form.film.duration_s },
    points: [
      ...form.windows.map((w) => ({ name: `scene:${w.id}`, label: w.title, at: [[w.start_s, w.end_s]] })),
      ...form.concepts.map((c) => {
        const said = c.cues.map((id) => phrase.get(id));
        return { name: page.get(c.id), label: c.label, scenes: [...new Set(said.map((p) => `scene:${sceneAt(form, p.start_s).id}`))], at: said.map((p) => [p.start_s, p.end_s]) };
      }),
    ],
    links: form.links.map((l) => ({ name: `link:${l.from}.${l.kind}.${l.to}`, from: page.get(l.from), to: page.get(l.to), kind: l.kind })),
  };
}

/** Where a person is when they stop the film at `t`: the scene, and the pages it named last in that scene. */
export function placeAt(form, t) {
  const scene = sceneAt(form, t), pagesOf = (phrase) => form.concepts.filter((c) => c.cues.includes(phrase.id)).map((c) => `page:${c.passage}`);
  const last = form.phrases.filter((p) => p.start_s >= scene.start_s && p.start_s <= t && pagesOf(p).length).sort((a, b) => b.start_s - a.start_s)[0];
  return { t, scene: `scene:${scene.id}`, pages: last ? pagesOf(last) : [] };
}

const { points, links, ...head } = graphOf(companion), lines = (list) => `[\n${list.map((one) => `  ${JSON.stringify(one)}`).join(",\n")}\n ]`;
const graph = `{\n${Object.entries(head).map(([key, value]) => ` "${key}": ${JSON.stringify(value)},\n`).join("")} "points": ${lines(points)},\n "links": ${lines(links)}\n}\n`, file = here("examples/seed-library.graph.json");
if (process.argv.includes("--write")) writeFileSync(file, graph);
assert.deepEqual(JSON.parse(graph), graphOf(companion));
assert.equal(readFileSync(file, "utf8"), graph, "examples/seed-library.graph.json is not what the rules give: run with --write");

const names = [...points, ...links].map((one) => one.name);
assert.equal(new Set(names).size, names.length, "two parts of the graph have one name");
for (const [t, scene, pages] of [
  [38, "scene:w2", ["page:p-label"]], // while the phrase is said
  [24, "scene:w1", ["page:p-keeper"]], // in the silence after it
  [27, "scene:w2", []], // before the first phrase of a scene
  [80, "scene:w3", ["page:p-return"]], // during a phrase that has no page
  [84, "scene:w3", ["page:p-return"]], // at the film's end
]) assert.deepEqual(placeAt(companion, t), { t, scene, pages });

const drawing = readFileSync(here("the-graph-of-a-story.svg"), "utf8");
for (const { label } of points) for (const word of label.split(" ")) assert.ok(drawing.includes(word), `the drawing does not show "${label}"`);
console.log(`the example holds: ${points.length} points, ${links.length} links, and its drawing names them all`);
