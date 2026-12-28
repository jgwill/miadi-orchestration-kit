import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), "store_version.py");
const sha = (text) => createHash("sha256").update(text).digest("hex");
const V2 = "the checked render";

/** An episode with one film, and a miadi-media that answers as the real one does and keeps what it was asked. */
function episode(t, { change = (film) => film, layout = (film) => `${JSON.stringify(film, null, 1)}\n`, media = "" } = {}) {
  const root = mkdtempSync(join(tmpdir(), "store-version-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const workspace = join(root, "2026-12-15-episode-600-a-film/film/261215-a-film");
  mkdirSync(join(workspace, "exports"), { recursive: true });
  writeFileSync(join(workspace, "exports/v1.mp4"), "first");
  writeFileSync(join(workspace, "exports/v2.mp4"), V2);
  const film = change({
    schema: "miadi.film.v1", name: "a-film", title: "Un film à voir", in_force: { version: "v2" },
    versions: [
      { version: "v1", state: "rendered", render: "exports/v1.mp4", seconds: 2 },
      { version: "v2", state: "checked", render: "exports/v2.mp4", seconds: 3 },
    ],
    made: [{ path: "exports/v1.mp4", sha256: sha("first"), host: "eury" }, { path: "exports/v2.mp4", sha256: sha(V2), host: "eury" }],
  });
  const record = join(workspace, "film.json");
  writeFileSync(record, layout(film));
  mkdirSync(join(root, "bin"));
  const bin = join(root, "bin/miadi-media");
  writeFileSync(bin, `#!/bin/sh
printf '%s\\n' "$@" > '${root}/asked'
${media || `echo "{\\"address\\":\\"miadi-media:$(sha256sum "$2" | cut -d' ' -f1)\\",\\"custodies\\":[{}]}"`}
`);
  chmodSync(bin, 0o755);
  const run = (...args) => spawnSync("python3", [SCRIPT, workspace, ...args], { encoding: "utf8", env: { ...process.env, MIADI_MEDIA_DOOR_URL: "https://media.example", PATH: `${root}/bin:${process.env.PATH}` } });
  return { root, workspace, record, before: readFileSync(record, "utf8"), run, asked: () => { try { return readFileSync(join(root, "asked"), "utf8").trim().split("\n"); } catch { return null; } } };
}

test("the version in force is stored as finished work, and its address is the only change in film.json", (t) => {
  const e = episode(t);
  const r = e.run("--by", "Mia");
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /opens at https:\/\/media\.example\/600\/a-film\/v2/);
  assert.equal(readFileSync(e.record, "utf8"), e.before.replace('"render": "exports/v2.mp4",\n', `"render": "exports/v2.mp4",\n   "media": "miadi-media:${sha(V2)}",\n`));
  const asked = e.asked();
  assert.deepEqual(asked.slice(0, 1), ["put"]);
  assert.equal(asked[asked.indexOf("--nature") + 1], "rendering");
  assert.equal(asked[asked.indexOf("--episode") + 1], "2026-12-15-episode-600-a-film");
  const again = e.run();
  assert.equal(again.status, 0);
  assert.match(again.stdout, /^already stored/);
});

test("nothing is stored for a version that was not checked, a file that is not the one checked, or one nobody recorded", (t) => {
  for (const [args, change, says] of [
    [["--version", "v1"], undefined, /v1 is rendered, not checked/],
    [["--version", "v9"], undefined, /no version v9/],
    [[], (f) => ({ ...f, made: [{ path: "exports/v2.mp4", sha256: "0".repeat(64) }] }), /is not the render of v2 that was checked/],
    [[], (f) => ({ ...f, made: [] }), /holds no sha256/],
    [[], (f) => ({ ...f, versions: [{ ...f.versions[1], render: "exports/gone.mp4" }], made: [{ path: "exports/gone.mp4", sha256: sha(V2), host: "eury" }] }), /not on this host. It was made on eury/],
    [[], (f) => ({ ...f, schema: "miadi.film.v2" }), /miadi\.film\.v2/],
  ]) {
    const e = episode(t, { change });
    const r = e.run(...args);
    assert.equal(r.status, 1, r.stdout);
    assert.match(r.stderr, says);
    assert.equal(e.asked(), null, "miadi-media was not called");
    assert.equal(readFileSync(e.record, "utf8"), e.before);
  }
});

test("a film whose name cannot be an address is refused before anything is stored, with a name that can", (t) => {
  for (const [name, says] of [["un-été", /"un-été", .*Write "name": "un-ete" there/], ["Le Cœur, 2e", /Write "name": "le-coeur-2e" there/], [`${"a".repeat(80)}-b`, /Write "name": "a{80}" there/], ["日本", /Give it such a name there/]]) {
    const e = episode(t, { change: (film) => ({ ...film, name }) });
    for (const args of [[], ["--dry-run"]]) {
      const r = e.run(...args);
      assert.equal(r.status, 1, r.stdout);
      assert.match(r.stderr, says);
    }
    assert.equal(e.asked(), null, "miadi-media was not called");
    assert.equal(readFileSync(e.record, "utf8"), e.before);
  }
});

test("film.json is left as it was when it is laid out otherwise, when the storage refuses, and in a dry run", (t) => {
  const other = episode(t, { layout: (film) => JSON.stringify(film, null, 2) });
  assert.match(other.run().stderr, /would change more than one line/);
  assert.equal(other.asked(), null);
  const refused = episode(t, { media: "echo 'no provider' >&2; exit 1" });
  assert.match(refused.run().stderr, /did not store it: no provider/);
  const uncopied = episode(t, { media: `echo '{"address":"miadi-media:${sha(V2)}","custodies":[]}'` });
  assert.match(uncopied.run().stderr, /with 0 copies/);
  const dry = episode(t);
  assert.match(dry.run("--dry-run").stdout, /would store/);
  assert.equal(dry.asked(), null);
  for (const e of [other, refused, uncopied, dry]) assert.equal(readFileSync(e.record, "utf8"), e.before);
});
