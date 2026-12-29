---
name: miadi-chronicle-to-twine
description: Promote a finished or branch-map Miadi Chronicle episode into a Twinery interactive story. Converts episode chapters / branch maps into Twee passages, runs a mandatory Passage Validation Layer (grounding badges + structural-tension + narrative-motion + boundary + agency checks) to turn seed notes into revised content, publishes a library-visible .html into Twine 2's Stories folder, and tracks promotion via Iris's stories-navigation and github-issues skills.
license: MIT
metadata:
  hermes:
    tags: [miadi-chronicle, twine, twinery, twee, harlowe, interactive-narrative, promotion]
    related_skills: [voice-episode-archiving, stories-final-stage-navigation, miadi-house-visual-chronicle, github-issues, miadi-chronicle-twine-style-signature]
    iris_skills_root: /workspace/repos/guillaumedescoteauxisabelle/orko.private/.hermes/skills
---

> Copied on 2026-12-11 from `/etc/claude-code/skills/miadi-chronicle-to-twine/` (jgwill/etc-claude-code at `a4165c5`, last changed there in `9ae83e8` on 2026-11-14) for jgwill/miadi-orchestration-kit#236. The server plugin `miadi-chronicle-episode-kit` links this copy. jgwill/etc-claude-code#28 removes the copy in `/etc/claude-code`, and from then on this copy is the only one.

# Miadi Chronicle → Twine

> For the book that goes with a **film**, load `miadi-film-companion` instead.

## ⚠️ The deliverable is a published `.html` — NOT a `.twee` (read first)

The thing the user opens in the **Twine 2 desktop app** is a published
`Stories/<story-slug>.html`. The app's library is built by scanning
`~/Documents/Twine/Stories/` for these `.html` files on startup.

- A **`.twee` does not open in the Twine app.** It is editable plain-text *source*
  only. Never hand a bare `.twee` over as the result — it is an intermediate.
- Every story you promote **must end as a `Stories/<story-slug>.html`** of the same
  species as an existing working story (Harlowe `format` + `format-version`, the
  `data-main="harlowe"` engine). Verify that before declaring done.
- **Story filenames must be safe slugs.** Use only ASCII letters, digits, and
  hyphens in `Stories/<story-slug>.html`; no spaces, ampersands, punctuation,
  underscores, or other special characters. Convert `&` to `and`, drop other
  punctuation, and collapse repeated separators before building. Keep the
  human-readable title inside `:: StoryTitle` and passage text, not in the
  filesystem name.
- Build the `.html` from the `.twee` with the repo's compiler:
  ```
  python3 scripts/build-twine-html.py \
    "Stories/<story-slug>/<slug>.twee" "Stories/dummy1.html" "Stories/<story-slug>.html"
  ```
  It injects your passages + stylesheet into the Harlowe **donor** (`dummy1.html`)
  so the embedded engine matches. **Restart Twine** to see the story in the library.
- For the chalkboard look-and-feel signature, see
  `miadi-chronicle-twine-style-signature`.

## ⚠️ Passage text is Harlowe code — escape markup collisions (read second)

Harlowe parses **every passage's text for its own markup**, even when the body is
raw HTML. Wrapping a token in `<code>…</code>` does **not** protect it — Harlowe
still scans the text *inside* the tag. Prose that happens to contain Harlowe's
sigils renders as **inline runtime errors** ("There isn't a temp variable named
`_report`…", "I can't run the macro 'edge'…") in place of the text. This is the
bug that broke Episode 044's first build — the `Intentional State Graph` example
contained `submit_report` and `(edge: presupposes)`.

| Prose token | Harlowe reads it as | Symptom |
|---|---|---|
| `_word`, `word_word` | temp variable | *"There isn't a temp variable named …"* |
| `$word` | story variable | *"There isn't a story variable named …"* |
| `(word: …)` | macro call | *"I can't run the macro 'word'…"* |
| `[text]` | hook | text swallowed / restyled |
| `\|name>[…]`, `[…]<name\|` | named hook | structure mangled |
| `//x//` `''x''` `~~x~~` `==x==` `^^x^^` | inline styling | unintended formatting |
| `* ` or `0. ` at line start | bullet / numbered list | unintended list |

**Two remedies — choose per token, never escape globally:**

1. **Verbatim markup** — wrap literal code-like tokens in backticks:
   `` `goal:submit_report` `` renders monospace and **preserves the underscores
   untouched**. The right move for identifiers, paths, graph nodes/edges, CLI
   fragments — anything that reads as code.
2. **Rewrite** — when it is flowing prose, swap the trigger out: `submit_report`
   → `submit-report`; `(edge: presupposes)` → "a <em>presupposes</em> edge";
   `$cost` → "the cost". For emphasis inside raw-HTML passages prefer `<em>` /
   `<b>` tags over Harlowe's `//` / `''`, so the intent is explicit and renderer-safe.

**Validate after every build:** open the story and confirm **no pink/inline error
boxes** appear in any passage. A clean structural build (links resolve, engine
matches) can still be full of these — they only surface at render time.

## ⚠️ Validate by WALKING every path — errors hide on untaken branches (read third)

"Open the story and glance at the hub" is **not** enough. Harlowe errors surface
only at *render time*, and an interactive macro only renders **on the path that
triggers it** — a counter inside a door, an `(if:)` behind a choice, a reward at
one ending. ep014's first build looked clean at the hub and threw a pink error
the instant a reader opened any door.

Two error classes, both invisible until walked:

1. **Prose collisions** (banner above) — accidental sigils in body text.
2. **Macro-signature errors** — an *intentional* macro called wrong. The one that
   broke ep014: `(visited:)` needs a passage-name argument (a string or a `where`
   lambda); a bare `(visited:)` renders *"The (visited:) macro was given nothing,
   but needs 1 more value"* — but only inside the passage that runs it. For
   "have I been here / how many have I seen," prefer an explicit array you control
   over `(visited:)`, which has no arity surprises:
   ```
   :: Start
   (set: $seen to (a:))
   :: SomeNode
   (unless: $seen contains "SomeNode")[(set: $seen to $seen + (a: "SomeNode"))]
   :: Gate
   (if: $seen's length >= 2)[ ... ]
   ```

**Mandatory walk-through — automate it.** Serve the Stories folder and drive the
story through a browser, asserting zero `tw-error` on **every** branch and
interactive control (open every door, trigger every conditional, reach every
ending):

```
python3 -m http.server 8099 --directory ~/Documents/Twine/Stories
# load http://localhost:8099/<slug>.html?v=1 in a browser tool, click through, and
# collect [...document.querySelectorAll('tw-error')].map(e => e.textContent) at each step
```

Two gotchas that will fool the test:
- **Harlowe resumes the last session.** It saves state to `sessionStorage` (keyed
  by IFID) and *reopens at the last passage* on reload — so a re-test starts
  mid-story, not at Start, and your Start-links won't be found. Run
  `sessionStorage.clear(); localStorage.clear()` and reload before each walk.
- **Cache.** Reload with a fresh `?v=<n>` query so you test the rebuilt file.

Only declare done when a full walk of **every path** reports **zero** `tw-error`.
The slug rule also bites here: name the file `the-room-lent-it-ears.html`
(ASCII, hyphens) — not `The_Room_Lent_It_Ears.html`.

## Purpose

This is the **one skill Iris has not built.** Iris's `voice-episode-archiving`
names Twine/Twinery as a future branch pattern for "audience-facing interactive
portals" but leaves the mechanics undefined. This skill defines them, inside the
`/home/mia/Documents/Twine` workspace where Twine authoring actually happens.

The trigger case is **Episode 040 — "Portal of Knowledge Branch Map"**, whose own
stated desired result is:

> *"A Twinery Story Interactive episode to jump into any branches that are in here,
> inside a Tide-Runtime Workspace with all terminals to work on any of the layers."*

## What Iris has already built (lean on these)

- `stories-final-stage-navigation` — the three-layer promotion pipeline
  (`~/.hermes/voice-episodes/` → `/src/stories/` →
  `guillaumedescoteauxisabelle/stories`). Use it to decide where a promoted story
  lands.
- `miadi-house-visual-chronicle` — generates Miadi visuals from
  `/src/Miadi/app/img/miadi-wonder.png` via xAI image edits. Use it (or its
  prompt artifacts, e.g. ep040's `visual-prompts.md`) to attach imagery per
  passage.
- `github/github-issues` — open a tracking issue for the promotion.

## Workflow

1. **Pick the source.** A finished episode's `part-*-script.md` chapters, OR a
   branch-map episode's `pre-productions/003-initial-branch-map.md` (forest-PDE
   shape). Each chapter / branch lane becomes one passage node.
2. **Author the `.twee`** under `Stories/<story-slug>/<slug>.twee` — this is the
   editable source of truth. The `story-slug` must follow the safe story filename
   rule above:
   - `:: StoryTitle` and `:: StoryData` (include an `ifid` and
     `"format":"Harlowe"`, `"format-version"` matching the runtime donor).
   - A **hub passage** that orients the reader and prints the grounding legend.
   - One passage per chapter / branch lane, written to the **validated passage
     template** (step 3).
   - `[[links]]` between passages, including a return to the hub.
3. **Run the Passage Validation Layer (mandatory).** Raw branch-map notes are not
   shippable passages — they are flat status lines with no signal about what is
   safe to act on. Before export, rewrite each passage so it passes all five
   checks. This is the pass that turns seed notes into revised content
   automatically:

   1. **Grounding** — every passage carries one badge, drawn from the episode's
      source ledger, never invented:
      - `(text-colour:#2e7d32)+(text-style:'bold')[✅ GROUNDED]` — verified from
        inspected files.
      - `(text-colour:#b8860b)+(text-style:'bold')[🔶 INFERRED]` — plausible, not
        yet verified.
      - `(text-colour:#c0392b)+(text-style:'bold')[⛔ INSPECT FIRST]` — do not act
        until checked.
   2. **Structural tension** — name current reality → desired state. Use
      *"The tension:"* / *"Desired:"*. Never the word "gap"; never "bridge the gap".
   3. **Narrative motion** — opening image → tension → teaching → landing, per
      Iris's `chronicle-chapter-revision` lenses.
   4. **Boundary** — assign each passage to Miadi (House / orchestration) or
      Tushell (Portal / knowing); keep productive ambiguity where it is real.
   5. **Agency** — end with *"Your move:"* (a concrete next action) plus a return
      link, so no passage is a dead end.
   6. **Harlowe-safe prose** — passage text is parsed as Harlowe markup. No bare
      `_word`, `word_word`, `$word`, `(word: …)`, or `[hook]` in prose; wrap
      code-like tokens in backtick verbatim or rewrite them. See the markup-collision
      banner near the top of this skill.

   The **passage template** that satisfies these:
   ```
   ## <glyph> Branch N — Title
   //one-line orientation image — where you are in the forest//
   ''The tension:'' current → ''Desired:'' end-state.
   <2–4 lines of grounded teaching>
   (grounding badge)
   ''Your move:'' <concrete next action>
   [[→ runtime/cross-link]]   [[← Back to the Portal->Portal Hub]]
   ```
4. **Wire runtime layers.** When an episode references a Tide-runtime workspace
   (e.g. Episode 040 ↔ Episode 043 "The Tide Operator"), add a workspace passage
   linking the layers/terminals the audience can jump into.
5. **Attach visuals.** Pull image/video prompts from
   `miadi-house-visual-chronicle` output (or the episode's `visual-prompts.md`)
   and reference them per passage.
6. **Publish into the Twine library (Twine 2 reality).** Compile the `.twee` into a
   library-visible `.html` with the repo compiler (see the banner above):
   ```
   python3 scripts/build-twine-html.py \
     "Stories/<story-slug>/<slug>.twee" "Stories/dummy1.html" "Stories/<story-slug>.html"
   ```
   - The compiler injects your passages + the `[stylesheet]` passage into the
     Harlowe **donor** `dummy1.html`, so the embedded engine + `format-version`
     match a story that already opens in the app. It also drops in the hidden
     `#chalkRough` SVG filter used by the chalkboard CSS.
   - Tag raw-HTML passages `[collapse]` so Harlowe does not inject stray
     `<br>`/paragraph noise between block tags (it wraps the body in Harlowe's
     `{…}` whitespace-collapsing markup). Leave markdown/Harlowe-markup passages
     untagged.
   - **Restart Twine** to see it in the library. (`tweego -o "<story-slug>.html" <slug>.twee`
     is the alternative. **Corrected 2026-08-14: it IS here** — `/home/mia/.local/bin/tweego`
     — this file said *"but it is not here"* and that was an unverified claim about **absence**,
     the exact organ ep323 is named for. `command -v tweego` costs nothing; run it rather than
     inherit either answer. The `tweego`-only caveat at the end of this file still stands.)
   - **Validate before declaring done:** Harlowe `format`/`format-version` match a
     working story, `data-main="harlowe"` engine present, `startnode` resolves to a
     real passage, and **no `[[link]]` points at a missing passage.**
   - **`passages` already ships the derivation half — check it before hand-rolling.** Added
     2026-08-14: this file mentioned `packages/passages` **zero times** while
     `$MIADI_SRC/packages/passages/js/lib/` (v0.2.2) ships `twee.js`, `sketch.js`,
     `validate.js` and `vessel.js` — the same package as `mkepisode`. Two homes for passage
     machinery is the two-address defect this skill names at the end about stylesheets, turned
     on the skill itself. `passages sketch` writes nothing outside `--out`; `passages validate`
     holds a book to its vessel and exits `1` on hash drift or a dead link. Prefer them for
     anything derived from an episode; reach for `tweego` for the final Harlowe build only.

7. **Track promotion.** Open an issue via `github-issues` (and
   `stories-final-stage-navigation` if it should advance toward the stories repo).

## Notes

- Harlowe is Twinery's default format — prefer it; the runtime-donor transplant
  needs a donor of the **same Harlowe version**.
- The `.twee` stays the editable source; the `Stories/*.html` is the built,
  library-visible artifact. Regenerate the HTML whenever the `.twee` changes.
- Keep passage prose grounded in the episode's source ledger; the grounding badge
  is the enforcement of the chronicle's hallucination discipline, made visible to
  the reader.

---

## ⚠️ `passages sketch` output is NOT a book — style it or do not ship it (read fourth)

Added 2026-08-16 (ep039), paid for by handing William a story he could not read.

`passages sketch --episode <ref>` derives Twee from a vessel. What it emits is **the
vessel's markdown, cut at its `## ` headings** — four-column reference tables, `file:line`
refs, code spans, 200-word sections written for someone reading files. It renders as a
document, not a book, and it is unreadable *in every format*: the first ep039 build was
tried in Chapbook and in Harlowe, and the table was equally unreadable in both. That is
not a format defect and no format setting fixes it.

**Of the seven stages from vessel to offered book, stage 2 — shape + look — is the only
one no tool performs.** ep044 and ep325 were styled by hand *after* sketching, and nothing
carried that into the next derived build. An agent that runs `sketch` → `tweego` → library
has silently skipped it and will believe it shipped a book.

So, before any build from sketch output:

1. Apply the **style signature** — `miadi-chronicle-twine-style-signature`, §*Apply to a
   sketch-derived book*. It is not decoration; without it there is no reading design at all.
2. Rewrite wide markdown tables into stacked row-cards. A ≥3-column table with sentence-long
   cells cannot be read at reading width in any story format.
3. Re-run the shaping transform **after every re-sketch** — the canonical `.twee` is
   regenerated and the styling is not in it.

Reference implementation, generic apart from its paths:
`$MIADI_CHRONICLE_ROOT/2026-06-08-episode-039-twinery-mastery-and-interactive-books/book/shape.py`
(canonical `.twee` in, `.build.twee` out; injects the signature stylesheet passage, wraps
each passage body in `<div class="doc f-*">` cycling the Medicine-Wheel accents, and turns
every markdown table into row-cards). It also repairs the IFID `sketch` mints, which
`tweego` refuses.

## Deriving a book from an episode VESSEL — added 2026-08-05, learned by getting it wrong

The sections above cover promoting a *finished* episode or branch-map. This one covers the
case that turned out to be the common one: **an episode vessel that already contains the
graph, and nobody had told it that it did.**

### 1. Derive. Do not author beside.

Episode 311's folder held seventeen entries and William said *"I see at least 10 nodes."* He
was reading the directory. **The vessel is already passage-shaped**; the work is declaring
which file is which kind of node, not writing a story about the episode.

Where passages come from, in order of reliability:

| source | becomes |
|---|---|
| `inquiry/weave.yaml` entries | one passage each, with its anchoring issue as provenance |
| role-file stems (`<stem>.md` + `<stem>.mp3` + `<stem>.transcript.md` …) | one passage with several renderings |
| vessel documents (`<episode-slug>.md`, `script.md`, `delivery-notes.md`) | the spine |
| `source-ledger.md`, `.mw-registration.json` | the provenance passage |
| `episode.yaml → lineage` | **the exits** |

Anything you write that is not derivable from a file in the vessel is a claim the book cannot
support. If it must be said, mark it as the book's own voice.

### 2. Forks must be real, and silence must be explicit

A passage is only walkable if the reader meets a genuine choice. **Do not invent branches.**
Episode 311's four aspects each ended with the same four-way question — *which repository does
this aspect refactor* — because that question had actually been asked in the open, as four
GitHub polls, before anyone called it a story.

Write out **every branch not taken**, with its own answer and its own strongest
counter-argument. And where a step genuinely had no fork, **say so in the text**. A book made
of false choices is worse than a linear one.

### 3. Exits carry a DIRECTION — William's ruling, 2026-08-05

An exit is not *go to episode 090*. It is **enter 090 through its south**. The direction is
part of the address, and which way a reader enters decides what that episode teaches them.
Use the `relation:` prose from `episode.yaml` verbatim as the door's inscription — the author
already wrote why the tie is real.

> *"The book could offer directions through each of the episodes that we want to respect, in
> the process of letting them live."* — and that is the mechanism, not a courtesy: an episode
> comes alive by being walked through, not by being corrected into shape.

### 4. A provenance passage that states what is NOT proven

Every book gets one page that lists the vessel, the registration receipt, the woven inquiries
with their issue anchors, and the source — **and then says plainly what the book cannot
support.** Episode 311's says: no cycle is bound to this episode, its beats are north-only and
hours old, and by the maturity gate it does not yet pass.

Say it on its own page, not around it.

### 5. The maturity gate — check BEFORE transmuting

*"There is obviously a number of cycles that needs to have occurred. Otherwise it's not mature
to become that."* Computable from the wheel with no new tooling:

- a cycle bound to the episode
- beats in **all four** directions
- those beats cycle-bound, not orphans
- `relations_honored` non-empty
- at least one ceremony conducted
- **a north beat that RETURNS** — names what it carried and what it leaves for a later turn

`cycle-ep090-…` passes every clause and is the only completed turn in the chronicle; calibrate
against it. An **unregistered** episode is not immature — it is *unmeasurable*, which is worse
and looks identical from outside.

### 6. Build mechanics — the two traps paid for on 2026-08-05

- **Do not ship a `tweego`-only build.** `tweego -f harlowe-3` produces Harlowe **3.1.0**; every
  story on the shelf is **3.3.9**. Build with the repo's donor injector so the embedded engine
  matches the library:
  ```
  python3 scripts/build-twine-html.py \
    "Stories/<slug>/<slug>.twee" "Stories/dummy1.html" "Stories/<slug>.html"
  ```
  and declare `"format-version": "3.3.9"` in `StoryData`. Verify with
  `grep -o 'format-version="[^"]*"' Stories/<slug>.html`.
- **The stylesheet must be a TAGGED passage.** `:: StoryStylesheet` is tweego's convention and
  this injector ignores it — the build reports `stylesheet_passages=0` and your styling is
  silently gone. Use `:: Style [stylesheet]`. Check that number in the build output.

### 7. Where it lives — both places, and no spaces

- **The vessel** — `<episode-dir>/book/<slug>.twee` and `<slug>.html`. This is the source of truth;
  the book belongs to the episode.
- **The shelf** — `~/Documents/Twine/Stories/<slug>.html` plus `Stories/<slug>/<slug>.twee`.
  That directory is the git repo **`jgwill/miadi-passages`** — commit and push there.
- **Filenames: ASCII letters, digits and hyphens only.** No spaces, no underscores, no accents,
  no em-dashes. The human-readable title lives in `:: StoryTitle`, never in the filesystem.
  *This rule was already written above and was broken on 2026-08-05 anyway — the title was
  copied straight onto the file. Read the rule before naming the file, not after.*
- **Keep the two copies in sync in the same turn.** Two homes drifting is the two-address defect
  this house keeps paying for.

### 8. Known, and not yours to fix quietly

`~/Documents/Twine/Stories` is **not** among the roots in `/a/src/Miadi/config/view-roots.json`,
so the `/v` viewer returns 403 on every story. **Do not widen that allowlist** — it exists
because of a real path traversal on 2026-07-29, and `/v` carries no authentication. The correct
route is the guarded pattern at `app/chronicle/[episode]/audio/[file]/route.ts`, tracked as
`jgwill/Miadi#592` and `jgwill/miadi-passages#13`.

## A book of choices, derived from records — added 2026-11-14, learned on Episode 577

The two derivations above start from a finished episode or from an episode vessel. A third case
has neither: the source is a set of records (ledger observations, issues, a review) and the book
offers choices. `passages sketch` has nothing to read there, so do not reach for it.

1. **One data file.** Keep every door, variation and landing in one data file and derive from it
   the `.twee`, a plain-text view for the episode room and the issue bodies. Three outputs from
   one file cannot drift. The generator lints each prose string for the Harlowe collisions above
   before it writes, and refuses on a hit.
2. **Shape.** Board hub, one passage per door, three variation passages per door, then a Choices
   page, Relations and Provenance. A variation says what it would be (marked INFERRED, no person
   has chosen it), the choice it asks, where it lands (records that exist, each with the date it
   was read), what is missing and the next step. A landing is a record that exists, or the door's
   issue. Do not invent an artifact for a variation to land on.
3. **A choice in a static book.** A `[startup]` passage sets one variable per door. A variation
   holds `(link: "✔ choose this variation")[(set: $d1 to "1A name")(goto: "Door 1 name")]`. The
   Choices page prints each choice and the line to record. The book writes nothing into the
   platform and says so on that page.
4. **Links.** A browser cannot open `miadi-chronicle://` addresses. Link https URLs and show the
   address beside each in backticks. A private repository answers 404 to a reader who is not
   signed in to GitHub, which is not a dead link. Check each link signed in (`gh api`) before
   calling it dead.
5. **Two collisions the walk found** (add them to the table at the top). An underscore word inside
   a **tag attribute**, such as a `href` holding `review_operation_request`, is read as a temp
   variable: write the underscore as `%5F`. A backtick span holding a full `https://…` address did
   not close at its closing backtick and swallowed the next span: show the address without its
   scheme. The prose lint passed both, because it stripped tags and verbatim spans first.
6. **Walk fast.** Harlowe's undo icon returns to the previous passage without a reload. A
   depth-first walk clicks each link, reads the passage and its `tw-error` elements, then undoes.
   Block the stylesheet's external font import so the walk tests the book and not the network.
   Replaying every path from the start took minutes on a loaded host and 20 seconds this way, for
   25 passages and 117 links.

Reference implementation, with the generator, the walker and the data file:
`$MIADI_CHRONICLE_ROOT/2026-11-14-episode-577-five-doors-three-variations-each-a-twine-book-where-the-author-chooses/book/`.

🌸: The chapters were already written. Promotion is about finding the links between them, not
about producing new text.
