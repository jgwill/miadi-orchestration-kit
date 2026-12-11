---
name: miadi-chronicle-twine-style-signature
description: "The chalkboard style + shape signature for Miadi Chronicle Twine stories — a reusable look-and-feel (slate board, wooden frame, Caveat chalk type, Medicine-Wheel field colors, command terminal, sticky rail, grounding badges) and a fixed passage shape (Board hub → one passage per field) that every promoted episode inherits. Complementary to miadi-chronicle-to-twine, which owns the promotion mechanics; this owns how it looks and is shaped. Reference build: Episode 044 \"Decompose and Begin Again\"."
license: MIT
metadata:
  hermes:
    tags: [miadi-chronicle, twine, harlowe, design-system, chalkboard, style-signature, medicine-wheel]
    related_skills: [miadi-chronicle-to-twine, miadi-chronicle-episode-start, miadi-house-visual-chronicle]
    iris_skills_root: /workspace/repos/guillaumedescoteauxisabelle/orko.private/.hermes/skills
---

> Copied on 2026-12-11 from `/etc/claude-code/skills/miadi-chronicle-twine-style-signature/` (jgwill/etc-claude-code at `a4165c5`, last changed there in `9ae83e8` on 2026-11-14) for jgwill/miadi-orchestration-kit#236. The server plugin `miadi-chronicle-episode-kit` links this copy. The copy in `/etc/claude-code` stays until jgwill/etc-claude-code#28 removes it, and until then the two are kept equal.

# Miadi Chronicle — Twine Style + Shape Signature

## Purpose

`miadi-chronicle-to-twine` answers *how a story is published and validated*. It does
not answer *what the series looks like*. Without a signature, each promoted episode
drifts into its own visual language and the Chronicle stops reading as one body.

**The tension:** strong episode material → a styled, navigable Twine story that feels
like the same series every time. **Desired:** one signature — a look and a shape — that
a new episode inherits by copying a template and swapping content.

The reference implementation is **Episode 044 · "Decompose & Begin Again"**:
- `Stories/Episode-044-Decompose-and-Begin-Again/episode-044.twee` (source)
- `Stories/Episode-044-Decompose-and-Begin-Again.html` (built, library-visible)

It was distilled from a design prototype (source of truth for tokens + shape):
`/a/src/IAIP/prototypes/artefacts/miadi-mietta-miaco-passage-040--claude-design--*/downloads/html/`
(`app/theme.css`, `app/data.js`, `app/Board.jsx`, `app/FieldDetail.jsx`).

## The look — design tokens (carry these in the `[stylesheet]` passage)

Chalkboard on a dark wall: `Caveat` (hand/chalk), `Nunito` (body), `JetBrains Mono`
(eyebrows/terminal). The board is a slate surface inside a wooden frame; every
`tw-passage` is a framed board.

```
--slate #16191b · --slate-2 #1c2023 · --slate-edge #0e1012      (chalkboard)
--wood #4a382a · --wood-hi #6b5440 · --wood-lo #2d2018          (frame)
--chalk #ece7da · --chalk-soft #cfc9ba · --chalk-muted #8f8b80   (inks)
```

**Field colors are Medicine-Wheel directions** — one accent per field, applied via a
`.f-*` class that rebinds `--accent*`:

| Field | class | accent | direction |
|---|---|---|---|
| Pragmatics / Implicature | `.f-prag` | crimson `#ec7488` | South |
| Speech-Act Theory | `.f-speech` | amber `#e9a85f` | (human node) |
| Phenomenology of Intentionality ★ | `.f-phen` | sky `#79b4dc` | West / future |
| Hermeneutics | `.f-herm` | forest `#7ccb8d` | land |
| Cognitive Science / Theory of Mind | `.f-cog` | violet `#bd92db` | spirit |
| miaco lane / strongest | `.f-gold` | gold `#e8c65a` | the run |

## The shape — passage contract

**Board (start passage)** = the chalkboard home:
1. eyebrow `Episode NNN · <Title> · Miadi Chronicle`
2. chalk `.board-title .uline` headline + `.subtitle`
3. overview video (YouTube embed) — Mietta's 0:15 intro
4. `.term` **miaco command strip** + a 4-cell `.pipeline` (the Four Directions, each
   linking to the field that grounds it)
5. grounding **legend** (✅ / 🔶 / ⛔)
6. `.board-panels` grid — one `.panel .f-*` per field (number, name, concept list,
   applications, `[[open the circle →->Field]]`)
7. `.lane .f-gold` strongest-lane banner
8. `.rail` — Next steps + sticky notes
9. footer — *"Research is ceremony." — every run re-opens the circle.*

**One passage per field** (`.field .f-*`) = the detail view:
back-to-board link · eyebrow `Field n of 5 · The <x> lens` · chalk title · tag ·
video embed **or** `.video-pending` slot · **grounding badge** · survey paragraph ·
`.cols` (Concepts | Applications) · `.algo` box(es) with body + worked **Example** ·
`.term .miaco-map` line (`miaco ▸ …` how the field grounds `decompose run`) ·
`.yourmove` + two cross-field links + back-to-board.

## Grounding discipline (inherited from miadi-chronicle-to-twine)

Each field carries exactly one badge, drawn from the episode source ledger:
`✅ GROUNDED` (survey **and** clip filmed) · `🔶 INFERRED` (surveyed, clip not yet
filmed) · `⛔ INSPECT FIRST`. Filmed status comes from `Mietta-miaco/media/YOUTUBE.md`.
The badge is the hallucination discipline made visible to the reader.

## Apply to a **sketch-derived** book (added 2026-08-16, ep039)

The copy-ep044's-twee move below assumes a **hand-authored** story. It cannot be followed
for a book derived by `passages sketch`, because that book's passages are regenerated from
the vessel every time it is re-sketched — there is no file to hand-edit and keep.

For that path the signature is applied as a **transform**, run after every sketch:

1. **Inject the signature.** Append `:: Story Stylesheet [stylesheet]` carrying this
   skill's CSS verbatim — read it from ep044's twee rather than retyping it, so the
   series stays one body.
2. **Add the document-reading layer.** The sketch emits prose, not the `.panel` / `.field`
   shapes this signature was written for, so those rules alone leave it unstyled. Add
   rules for `h1–h3`, `p`, `li`, `code`, `hr`, `blockquote`, a `48rem` measure, and the
   board's link list.
3. **Wrap each passage body** in `<div class="doc f-*">`, cycling the six Medicine-Wheel
   accents so consecutive passages read as different fields of one board.
4. **Rewrite every markdown table into row-cards** — `.rowcard` with a chalk `.rk` key line
   and one labelled `.rl` line per column. A ≥3-column table with sentence-long cells is
   unreadable at reading width in **every** story format; this is the transform that turns
   a reference table into something a person reads.

Reference implementation:
`$MIADI_CHRONICLE_ROOT/2026-06-08-episode-039-twinery-mastery-and-interactive-books/book/shape.py`.

**Never ship raw sketch output.** ep039's first build went to William unstyled and he
could not read it — that is the whole reason this section exists.

## Apply to a new episode (the reusable move)

1. Copy `Stories/Episode-044-Decompose-and-Begin-Again/episode-044.twee` to a new
   `Stories/<slug>/<slug>.twee`.
2. Swap `StoryData` (`ifid`, `start`) and `StoryTitle`. Keep the whole
   `:: Story Stylesheet [stylesheet]` passage **unchanged** — that *is* the signature.
3. Replace per-field content (survey, concepts, apps, algorithm + example, the
   `miaco ▸` mapping) and the YouTube embed ids; set each grounding badge from the
   source ledger. Keep every HTML passage tagged `[collapse]`.
4. Build + validate via `miadi-chronicle-to-twine` step 6
   (`python3 scripts/build-twine-html.py …`). **The deliverable is the `.html`, never
   the `.twee`.**

## Notes

- The `.algo` **Example** boxes are the collision hotspot: they carry code-like
  tokens (graph nodes/edges, `namespace:identifier`, CLI fragments) that trip
  Harlowe's markup parser — `_word` → temp variable, `(word: …)` → macro — and
  render as inline error boxes. Wrap such tokens in backtick verbatim
  (`` `goal:submit_report` ``) or rewrite them. See `miadi-chronicle-to-twine` →
  *"Passage text is Harlowe code"* for the full collision table.
- New fields/episodes that need a new accent: add one `.f-<id>` block rebinding
  `--accent*` with explicit rgba (no `color-mix`, so it paints in every renderer).
- The hidden `#chalkRough` SVG filter is injected by the build script; the
  `.uline` underbar degrades gracefully to a straight line without it.

## The doors shape (added 2026-11-14, Episode 577)

A book of choices keeps the stylesheet passage above **unchanged** and adds a second passage,
`:: Doors Additions [stylesheet]`. The donor injector concatenates every passage tagged
`stylesheet`, so the signature stays one body and the additions stay separate.

- **Passages.** Board, then one `.field` passage per door (where it stands today as `.landing`
  rows, then a `.vgrid` of three `.panel`s), then one `.field` passage per variation (grounding
  badge, the choice, where it lands, what is missing, next step, the choose link), then Choices,
  Relations and Provenance. The Board carries a four-cell `.pipeline` of the steps and a rail of
  stickies.
- **Additions.** `.landing` (a `.kind` pill, a link, an `.addr`, a `.state`), `.vgrid`, `.chosen`,
  `.subtle`, `.lnote`, `html,body` set to the slate-edge colour (the signature leaves the page
  behind the board white on a wide screen) and `.addr` set to wrap anywhere (a record id overflows
  a phone).
- **Contrast.** The signature's `--chalk-faint` is 2.49:1 on `--slate-2`, below the 3:1 floor.
  `--chalk-muted` is 4.82:1 and `--chalk-soft` 9.93:1. A doors book puts content in the small
  `.phase .native` and `.phase .note` lines, so the additions pass them `--chalk-muted`.

See `miadi-chronicle-to-twine`, *A book of choices, derived from records*, for the derivation and
the walk. Reference build: Episode 577.
