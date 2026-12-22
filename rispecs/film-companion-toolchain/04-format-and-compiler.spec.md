# 04 Format and compiler

> From one manifest to a Twee source, an HTML page and a receipt. Rules K6, K7 and K8 of [`SPEC.md`](./SPEC.md). Life of a build: [`companion-build.smdf.json`](./companion-build.smdf.json). Choice of the renderer: [`companion-renderer.dmdf.json`](./companion-renderer.dmdf.json).

## Creative intent

Whoever corrects a sentence corrects it once. The story a person opens in Twine, the page a reader opens beside the film and the times a player follows are written again from the same file, and a reader of the receipt can check that they agree.

## What goes in and what comes out

| file | written by | holds |
|---|---|---|
| `companion.json` | a person or an agent | the manifest, as specified in `rise://jgwill/Miadi/rispecs/film-companion/03-manifest-and-graph.spec.md` |
| `companion.twee` | the build | the story, in Twee 3 |
| `companion.html` | the build | the page, one file |
| `companion.vtt` | the build | one metadata cue per concept cue, in film time |
| `receipt.json` | the build | what [`08`](./08-distribution-and-handoff.spec.md) lists |

All five live in one `companion/` folder. Where that folder waits before a companion is offered is the other family's rule. A generated file carries the statement that it is generated, and from which digest: a comment where its format allows one, a field in the receipt. An edit made in one is found by the parity check and is not lost: read-back offers it to the manifest ([`07`](./07-agent-skills-and-doctor.spec.md)).

## The build

One run, in this order. The run works in a folder of its own. A step that refuses stops it, and the files move into `companion/` together at the end.

1. **Lock.** The lock is complete, and each tool on disk has its digest. Read first, and compared again just before the compiler runs.
2. **Lint.** LN1 to LN8 below.
3. **Checks.** C1 to C13 of the Film Companion family. Their meaning is there. Their code is here, one function per code.
4. **Twee.** One story passage per passage of the graph.
5. **HTML.** The compiler, with the one format the lock names.
6. **Track.** The metadata cues.
7. **Parity.** PA1 to PA5 below.
8. **Tests.** The viewer tests, on the page just built, in a browser without network.
9. **Receipt.**

The build reads no clock and no random source for the content of the story, so the same manifest and lock give the same bytes. A scratch trial with `tweego` 2.1.1 gave the same digest twice on one host [S9] [OB5]. HYPOTHESIS: two hosts give the same digest. ME8 answers for two containers in L3. L5 compares a container with gaia. The date lives in the receipt alone.

## The story

| Twee 3 | from the manifest |
|---|---|
| passage name | the passage's id |
| tags | the kind `concept`, and the ids of its windows |
| position | computed from the order of windows and links. The manifest holds no position, so two builds place a passage at the same spot |
| text | the passage's text, then its links as `[[label->id]]` |
| `StoryData.ifid` | a version 4 UUID in capitals, computed from the SHA-256 of `companion_id` with the version bits set. The same companion keeps the same identifier across its versions, as the specification asks of a story [S6] |
| `StoryData.format` and `format-version` | the format of the lock |
| passage `companion-data` | the manifest as the readers of this audience receive it: a source left out by LN7 is not in it. Written as canonical JSON (RFC 8785), so that a final newline or an order of fields changes nothing. The page needs no other file, since the manifest holds the phrases. The renderer reads it and never shows it |

**Text is plain.** Paragraphs are separated by an empty line. Nothing else is markup. Each renderer writes the characters its engine would read as code in a form the engine shows as they are. The books of the shelf learned why: Harlowe reads `_word`, `$word` and `(word: …)` in the middle of prose [S10]. The compiler passes such text through unchanged [S9] [OB7], so the care is the renderer's.

**A companion is not a Harlowe story.** The Harlowe books stay as they are (K9).

## Lint: a manifest that is safe to draw

| | refuses |
|---|---|
| **LN1** | a `<` followed by a letter, a slash or `!` in any text. The text is shown as text, and an author who wants a tag wanted something the grammar does not offer |
| **LN2** | an address whose scheme is not `https`, `miadi-chronicle`, `rise` or another scheme of the reference grammar |
| **LN3** | an address or a path that names a folder of the building host |
| **LN4** | the id of a window, a concept, a passage or a source that is not lower-case letters, digits and hyphens. The id of a phrase keeps the form its cue file gives it, `U4-8` |
| **LN5** | a passage of more than 120 words, the manifest's own limit |
| **LN6** | a field the schema does not hold. A misspelled field is said and not ignored |
| **LN7** | a source marked for an audience narrower than the build's. It is left out and counted, and the build says how many. When a claim rests on it, C11 refuses instead |
| **LN8** | a passage, a window title or a concept label with no words |

In a story handed back from Twine, the lint also refuses a script or a style that is not, by digest, the one this build wrote, a `<script>` element inside a passage, an attribute whose name begins with `on`, and a passage line that Chapbook would run, such as `[JavaScript]`. The file is read as text with an HTML parser that runs nothing (K8).

## Parity

| | holds when |
|---|---|
| **PA1** | the manifest inside the page has the digest of the audience's form of `companion.json`, computed again. The receipt holds both digests |
| **PA2** | the passages of the Twee, of the page and of the manifest have the same ids and the same words |
| **PA3** | every link in the story is a link of the graph, and the reverse |
| **PA4** | the times of the track are the times of the cues, to the millisecond |
| **PA5** | the format's name and version in the page are the lock's. For the page without an engine, this is read in the Twee |

## The three renderers

Each is built on the fixture, as small as it can be, and each draws the same screen: the one specified in `rise://jgwill/Miadi/rispecs/film-companion/04-viewer.spec.md` and shown in its mockup.

### A Chapbook extension

- **Behavior** Chapbook 2.3.1 draws the passage, the links and the trail. Four custom inserts, added through `engine.extend`, draw what it does not have: the two readings, the sources, the flag, the return. They are named `{miadi reading: …}`, `{miadi sources: …}`, `{miadi flag: …}` and `{miadi return}`.
- Two rules of the engine shape them: the name an insert matches contains a space, and an insert is defined before the passage that uses it is shown [S5] [OB16]. The definitions go in the story's script, which the build writes.
- Chapbook saves its state in the browser's storage unless told otherwise [S5] [OB15]. A frame with an opaque origin has no such storage [S17]. The build turns the saving off, and the page keeps the flags, as the other family's rule I3 says.
- **Styling** The tokens of the mockup. Chapbook's own theme is not used.

### A page without a story engine

- **Behavior** The page is written from the manifest by a template of ours, with a script of ours and no engine. The Twee is still written, and names the lock's Chapbook, which Twine 2.12.1 carries [S4] [OB10]. A person opens the story there and edits the words. What they see when they play it in Twine is Chapbook's drawing and not this page.
- It needs no frame: no HTML of a story format is in it. The other family's viewer says the same.

### A story format of our own

- **Behavior** A file that calls `window.storyFormat({…})` with a name, a version and a source that holds `{{STORY_NAME}}` and `{{STORY_DATA}}`, as the specification asks [S6]. The runtime reads the story's passages and the manifest in `companion-data`.
- A trial format of a few lines compiled with `tweego` from a folder of its own, without touching the installed formats [S9] [OB4]. The compiler takes the format's description as JSON from the text of the file and does not run it [S7] [OB3]. It shows that the route is open, and nothing of the renderer.

If this one is kept (H7), it owes its readers:

| | the contract |
|---|---|
| name | `Miadi Companion`, used by no other format in the lists read [S8] |
| version | semantic. A major version changes the grammar. Twine removes an older minor version of a format when a newer one is installed [S6] [OB17], so a minor version always reads the stories of the ones before it |
| grammar | one page that documents what a passage may hold, with an example for each |
| fixtures | the folder below, built at each version |
| build | `format.js` rebuilt from source gives the digest in the lock |
| upgrade | a story of an earlier major version is refused by name, with the command that brings it up |

## The measures

Taken on the same fixture for the three. *Required* must pass. The others are written down and compared.

| | measure | how | |
|---|---|---|---|
| **ME1** | the current concepts are right at each edge of each window | the player is set 0.05 s before and after each edge | required |
| **ME2** | the map and its list hold the same concepts and links | read from the page and compared with the graph | required |
| **ME3** | return is exact | T1 of the viewer | required |
| **ME4** | what is kept survives a seek, a reload and a closed tab | T2 of the viewer | required |
| **ME5** | the export holds the flags and the film's version | the file is read and compared | required |
| **ME6** | everything is done by keyboard, and each control has a name | T5 of the viewer, and the accessibility tree | required |
| **ME7** | the Twee opens in Twine 2.12.1, and the file it publishes comes back with the same passages | by a person, once per renderer, then read-back | required |
| **ME8** | the same input gives the same bytes | two builds in two clean containers. A real host is compared in L5 | required |
| **ME9** | no request leaves the page | the browser's network log, with the film beside the page | required |
| **ME10** | it works in a frame with `sandbox="allow-scripts"` | T6 of the viewer. A page that needs no frame passes | required |
| **ME11** | the size of the page without the manifest, and of the code we maintain | bytes and lines | compared |
| **ME12** | what a new upstream version changes | the fixtures built with the next release of the engine | compared |

Browser engines: Chromium, Firefox and WebKit. A measure that could not be taken is written as not taken, and `all_measured` is then false.

## The choice

[`companion-renderer.dmdf.json`](./companion-renderer.dmdf.json) reads five results and asks no engine. First rule that applies:

| when | outcome |
|---|---|
| a measure is missing | `measure_again` |
| no candidate's story opened in Twine and came back | `hold_for_person` |
| the Chapbook extension passes | `chapbook_extension` |
| the page without an engine passes | `native_html` |
| only a format of our own passes | `standalone_format` |
| otherwise | `hold_for_person` |

The order puts first what leaves the least to maintain and keeps the author's tool. A format of our own comes last because someone maintains it afterwards. The answer goes to a person with the table of measures, and their decision is the one in force (H7).

The table was tried on 2026-12-22 with six made-up sets of results, one per rule, and gave the six outcomes above [S18]. No renderer has been measured.

## Fixtures

`fixtures/companion/`, synthetic, free of any episode's words. The seed library of the other family's mockup is the example. The mockup's digests are stand-ins, so the example gets a real film file and real digests.

| fixture | expected |
|---|---|
| `example/` | passes. Three windows, seven concepts, a film drawn by a script |
| `c01-render-mismatch/` to `c13-language-missing/` | refused, each by its own check |
| `script-in-text/`, `handed-back-with-script/` | refused by the lint |
| `words-that-look-like-code/` | passes, and shows as written `word_with_underscore`, `(edge: presupposes)`, `$money`, a line `[JavaScript]` and `{embed passage: 'x'}`. The first three are Harlowe's, the last two Chapbook's [S5] [OB28] |
| `second-film/` | passes, with another length and another number of windows. The format is not made for one film |
