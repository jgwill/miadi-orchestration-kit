# 04 Format and compiler

> From one manifest to a Twee source, an HTML page and a receipt, and the story format the kit carries for it, **Miadi Companion** (working name, H6). Rules K6, K7 and K8 of [`SPEC.md`](./SPEC.md). Life of a build: [`companion-build.smdf.json`](./companion-build.smdf.json). Choice of the renderer: [`companion-renderer.dmdf.json`](./companion-renderer.dmdf.json).

## Creative intent

Whoever corrects a sentence corrects it once. The story a person opens in Twine, the page a reader opens beside the film and the times a player follows are written again from the same file, and a reader of the receipt can check that they agree.

## What goes in and what comes out

| file | written by | holds |
|---|---|---|
| `companion.json` | a person or an agent | the authors' manifest, as specified in `rise://jgwill/Miadi/rispecs/film-companion/03-manifest-and-graph.spec.md`, with its schema beside it |
| `audience.json` | `companion check` | what the platform answered about the audience of that manifest ([`08`](./08-distribution-and-handoff.spec.md)) |
| `authors/companion.twee` | the build | the story, in Twee 3 |
| `authors/receipt.json` | the build | what [`08`](./08-distribution-and-handoff.spec.md) lists |
| `reader/companion.reader.json` | the build | the reader's form of the manifest, for one audience |
| `reader/companion.html` | the build | the whole page, one file |
| `reader/companion.vtt` | the build | the metadata track, in film time |
| `reader/film.<ext>` | the build, with `--with-film` | a copy of the film, same digest |

The two forms, the rules AF1 to AF6 that make one from the other, and the folders are the other family's: `rise://jgwill/Miadi/rispecs/film-companion/10-two-copies-and-acceptance.spec.md`. The authors' files, a copy of the manifest and of the audience answer as built among them, go to `builds/<version>/authors/` and what a reader receives to `builds/<version>/reader/`. **No file of `authors/` is given to a reader.** Everything after step 4 below reads the reader's form and never the authors' manifest. A generated file carries the statement that it is generated, and from which digest: a comment where its format allows one, a field in the receipt. An edit made in one is found by the parity check and is not lost: read-back offers it to the manifest ([`07`](./07-agent-skills-and-doctor.spec.md)).

## The build

One run, in this order. The run works in a folder of its own. A step that refuses stops it, and the files move into `builds/<version>/` together at the end. A version whose folder exists is not written again: its manifest gets a new version first.

1. **Lock.** The lock is complete, and each tool on disk has its digest. Read first, and compared again just before the compiler runs.
2. **Lint.** LN1 to LN8 below.
3. **Checks.** C1 to C13 of the Film Companion family. Their meaning is there. Their code is here, one function per code. C11 reads `audience.json`, which must name this manifest and this film by digest and be less than 24 hours old. The build asks nobody. Without that file C11 is `not_taken`, and AF1 and AF2 of the other family's part 10 say what the reader's form keeps.
4. **Reader's form.** AF1 to AF6.
5. **Twee.** One story passage per passage of the graph.
6. **HTML.** With a story format, Miadi Companion first: the compiler, with the one format the lock names, writes the story, and the story is put inside the page as the `srcdoc` of its frame. Without one: the page alone.
7. **Track.** The metadata cues.
8. **Parity.** PA1 to PA5 below.
9. **Tests.** The viewer tests, on the page just built, in a browser without network. A test that fails stops the build like a check.
10. **Receipt.**

The build reads no clock and no random source for the content of the story, so the same manifest, audience answer and lock give the same bytes. A scratch trial with `tweego` 2.1.1 gave the same digest twice on one host [S9] [OB5]. HYPOTHESIS: two hosts give the same digest. ME8 answers for two containers in L3. L6 compares a container with the first real host, once its owner agreed (H10). The date and the build's id live in the receipt alone, so two receipts differ where two pages do not.

## The story

| Twee 3 | from the manifest |
|---|---|
| passage name | the passage's id |
| tags | the kind `concept`, and the ids of the windows in which its concept's phrases start |
| position | computed from the order of windows and links. The manifest holds no position, so two builds place a passage at the same spot |
| text | the passage's text, encoded, then an empty line, then the links block below. With Miadi Companion, one more line follows, the inserts of [its section](#miadi-companion-our-format-with-chapbooks-engine-inside) |
| script and stylesheet | none. The build writes no code in a story. What draws it is in the format |
| `StoryData.ifid` | a version 4 UUID in capitals, computed from the SHA-256 of `companion_id` with the version bits set. The same companion keeps the same identifier across its versions, as the specification asks of a story [S6] |
| `StoryData.format` and `format-version` | the story format of the lock: `Miadi Companion` and its version. `Chapbook` and `2.3.1` when the page without an engine is kept |
| passage `companion-data` | the reader's form, the bytes of `companion.reader.json`: canonical JSON (RFC 8785), so an order of fields or a final newline changes nothing. The page needs no other file, since it holds the phrases. The renderer reads it and never shows it |

**The links block.** One line per kind, in this order, and only when there is one. Targets follow the order of `links` in the manifest.

| line | in the passage of | for a link |
|---|---|---|
| `Read first:` | `to` | `prerequisite` |
| `Then:` | `from` | `prerequisite` |
| `Part of:` | `from` | `part_of` |
| `Holds:` | `to` | `part_of` |
| `Related:` | both | `related` |

The example's passage `p-loan`:

```
:: p-loan [concept w2]
A packet leaves the cupboard with someone who will grow it. Nothing is paid. What is expected is seeds, after the harvest.

Read first: [[Seed library->p-library]]
Then: [[Return->p-return]]
Related: [[Label->p-label]] · [[Notebook->p-notebook]]
```

The word of each line comes from one table per language that ships with the commands. The kind and the direction are in the line, so the graph can be read back from the story (PA3). The exact record stays in `companion-data`.

**Text is plain.** Paragraphs are separated by an empty line. Nothing else is markup. Each renderer writes the characters its engine would read as code in a form the engine shows as they are, a character reference such as `&#91;` for `[`. Its table of characters is a file, one to one, and read-back applies it the other way, so the words come back as they were written. HYPOTHESIS: Chapbook 2.3.1 shows every character so written and runs none. The fixture `words-that-look-like-code/` settles it in L3. The books of the shelf learned why: Harlowe reads `_word`, `$word` and `(word: …)` in the middle of prose [S10]. The compiler passes such text through unchanged [S9] [OB7], so the care is the renderer's.

**A companion is not a Harlowe story.** The Harlowe books stay as they are (K9).

## The track

One cue per pair of concept and phrase, in the order of the phrases, then of the concepts. Its id is `<phrase>.<concept>`, so two concepts said in one phrase make two cues with the same times. Its times are the phrase's, written with three decimals, and the manifest holds no more than three. Its text is one line of JSON that holds ids and nothing else.

```
WEBVTT

NOTE Generated from companion.reader.json, sha256 52b84023ec6c5125ea01b771748678635c6422818a873182de859b6b2cdbc4c9

L2.drawer
00:00:08.000 --> 00:00:14.000
{"concept":"drawer","passage":"p-drawer","phrase":"L2","window":"w1"}
```

Captions are another track: the phrases, made in the page from the reader's form.

## Lint: a manifest that is safe to draw

| | refuses |
|---|---|
| **LN1** | a `<` followed by a letter, a slash or `!` in any text. The text is shown as text, and an author who wants a tag wanted something the grammar does not offer |
| **LN2** | an address whose scheme is not `https`, `miadi-chronicle`, `rise` or another scheme of the reference grammar |
| **LN3** | an address or a path that names a folder of the building host |
| **LN4** | the id of a window, a concept, a passage or a source that is not lower-case letters, digits and hyphens. The id of a phrase keeps the form its cue file gives it, `U4-8` |
| **LN5** | a passage of more than 120 words, the manifest's own limit |
| **LN6** | what `companion.schema.json` refuses: a field it does not hold, a status or a kind outside its lists, a field missing. A misspelled field is said and not ignored. Also a time written with more than three decimals, which the lint reads in the text of the file because a schema compares such numbers unreliably |
| **LN7** | a text that holds the title, the address or the `words` of a source the audience may not open. Such a source is itself left out and counted when it is only in `further`. In a passage's `sources`, C11 refuses it |
| **LN8** | a passage, a window title or a concept label with no words |

In a story handed back from Twine, the lint also refuses any words in the story's own script or stylesheet, since the build writes none there, a `<script>` element inside a passage, an attribute whose name begins with `on`, and what Chapbook evaluates in a passage, typed as it is: the lines before a `--`, an insert's argument, a condition such as `[if …]`, and what follows `[JavaScript]` [S27]. The same words written by the build are encoded, so they are text and pass. A person who wants to add such words writes them in the manifest. The file Twine publishes also holds the format's own code. That part is not the person's, and read-back does not read it. The file is read as text with an HTML parser that runs nothing (K8).

## Parity

| | holds when |
|---|---|
| **PA1** | the reader's form, made again from the manifest and the audience answer, has the digest of `companion.reader.json`, and so does the one read out of the page. The receipt holds it beside the digest of the authors' manifest |
| **PA2** | the passages of the Twee, of the page and of the reader's form have the same ids and, decoded, the same words |
| **PA3** | the links read from the links blocks, with their kind and direction, are the links of the graph, and the reverse |
| **PA4** | the cues of the track, made again, are the same: ids, times and text |
| **PA5** | the format's name and version in the page are the lock's. For Miadi Companion they are ours, and the lock gives the engine inside it. With an engine, this is read in the story inside the frame. Without one, in the Twee |

## The three renderers

Three ways to draw a companion are compared. The first one is a Twine story format of ours that ships in the kit.

| in words | what a person sees in Twine | what the kit ships for it | outcome of the decision, `renderer` of the receipt |
|---|---|---|---|
| **Miadi Companion**: our format, with Chapbook's engine inside | Miadi Companion | `format.js`, its grammar page, its starter | `chapbook_extension` |
| **the page without an engine** | Chapbook, the one Twine already carries | no story format | `native_html` |
| **an engine of our own** | a name of its own, asked for if it is ever kept, and never Miadi Companion | another format, with an engine we maintain | `standalone_format` |

The identifiers are those of 2026-12-22, so a line of the ledger or a receipt keeps its meaning. In the texts of this folder, "our format" is the first and "an engine of our own" is the third.

Each is built on the fixture, as small as it can be, and each draws the same screen: the one specified in `rise://jgwill/Miadi/rispecs/film-companion/04-viewer.spec.md` and shown in its mockup.

### Miadi Companion: our format, with Chapbook's engine inside

One file, `format.js`, with four things in it. Built in slice L3 on 2026-12-26: `packages/miadi-twine/format/`.

| in the file | what it does | who maintains it |
|---|---|---|
| the engine | passages, links, the trail | Chapbook 2.3.1, upstream, unchanged and pinned [S5] |
| our inserts | the label, the button that opens the film, the two readings, the open question, the sources, the flag, the return, the list of scenes | the kit |
| our link with the page | sends and receives the messages of the other family's 04 | the kit |
| our look | the tokens of the mockup. Chapbook's own theme is not used | the kit |

- **Behavior** In Twine, a person finds Miadi Companion in the list of formats, and Chapbook beside it as before. The story they open names Miadi Companion. How they add it, once, is in [`03`](./03-upstream-and-install.spec.md#adding-miadi-companion-to-twine). The Twine application is not changed.
- **Behavior** An agent needs no Twine window. The compiler uses the same file.

**The inserts.** Seven, added through Chapbook's documented `engine.extend`. The name an insert matches contains a space, and an insert is defined before the passage that uses it is shown [S5] [OB16]. The build writes them on one last line of the passage, after the links block. `{miadi reading …}` is written when the passage makes a claim or leaves a question, and draws both. The label is the header of each page and the list of scenes its footer, both drawn from `companion-data`. The passage `p-loan` has neither, and ends with:

```
{miadi film p-loan} {miadi sources p-loan} {miadi flag p-loan} {miadi return}
```

A passage that has one holds `{miadi reading p-label}` after the film. The id is part of the insert's name, and not an argument after a colon: Chapbook evaluates an argument as JavaScript, which the frame's policy refuses (I4 of the other family's 04) [S27] [OB38]. That policy is not widened for it. The inserts take ids only and read the rest in `companion-data`. The words of a passage are those before the links block, for parity and for read-back.

**Read alone, and beside the page.** A story opened as a file, at an address or in Twine has no page and no film around it. There, `{miadi film …}` is a button that opens the film at the whole second of the page's first phrase, in another tab, at the https address of `film.media_ref`. Back in the book, a line says when the film was opened. The list of scenes opens the film at each scene. When `media_ref` is not an https address, the page says the time and offers no button. The flag and the return are not shown, because nothing would answer them. Once the page of the Film Companion family has sent its first message, it holds the film: the button and the list go, and the flag and the return come. No insert draws a player: the film stays where it plays, and nothing in the frame can load it [S2].

**What carries over from Chapbook, and what does not.** Chapbook saves its state in the browser's storage unless told otherwise [S5] [OB15]. A frame with an opaque origin has no such storage [S17]. The format turns the saving off where the storage is refused, and the page keeps the flags, as the other family's rule I3 says. Read alone, the saving stays: it is what keeps a reader's place. Our options are given to Chapbook as defaults and never set: a set value is saved at once, and would replace the place before Chapbook reads it back. Chapbook's file also holds an editor part, `hydrate`, which gives Twine a toolbar and colours for its syntax [S27] [OB32]. The first version leaves it out, because that toolbar offers JavaScript, CSS, embeds and bold text, which a companion refuses or shows as typed.

**How `format.js` is made.** A small program of ours, with no bundler and nothing fetched:

1. read Chapbook's `format.js` at the digest of the lock, as JSON
2. write our name, our version, the authors, the licence, and a description that names the engine, its version and its author. Chapbook's file names an image, `logo.svg`, which our folder lacks: ours names none until there is a drawing of ours [OB45]
3. put two marked blocks in `source`. The first is at the end of the head: the licence notices as a comment, and our look, so that nothing is drawn or asked for before it. The second is right after `{{STORY_DATA}}`: one plain script. The script runs while the page is read, before the engine exists. It removes the story's own script element when it is empty, because Chapbook evaluates even an empty one [OB40]. Then it waits for the event `state-change` of a `trail` that is not empty, which Chapbook sends before it draws and after it has read the reader's place, and there it gives our options and adds our inserts through `engine.extend` [S27] [OB39]
4. leave `hydrate` out, and write the file with its fields in a fixed order

The engine is unchanged when the blocks, taken out again, leave Chapbook's `source` byte for byte. The build itself checks that. In Chromium, Firefox and WebKit, in the frame and under its policy, this happens before Chapbook draws its first passage (V18).

**A link's words.** Chapbook escapes the words of a link itself, so a character the build wrote as a reference would be shown as its number. The format reads it back once the link is drawn. Found on 2026-12-26 with the fixture `words-that-look-like-code`.

**The contract**

| | |
|---|---|
| name | `Miadi Companion` (H6), used by no other format in the lists read [S8] |
| version | ours, semantic, and not Chapbook's. A major version changes the grammar. Twine gives a story the newer minor version when the earlier one is not in its list [OB27], so a minor version always reads the stories of the ones before it. The first version given to a person is 1.0.0: for a story of 0.1.0 Twine accepts 0.1.1 and not 0.2.0 [S4] [OB30] |
| engine | a new patch or minor version of Chapbook makes a new minor version of ours. A new major version of Chapbook makes a new major version of ours |
| grammar | `GRAMMAR.md`, one page that says what a passage may hold, with an example for each insert |
| starter | the example companion as a story ready to open in Twine, to learn the format. A companion still starts from a manifest (K7): a story begun in Twine is drawn, and has no checks and no receipt |
| fixtures | the folder below, built at each version |
| build | `format.js` built again from its source and the engine's file gives the digest in the lock |
| upgrade | a story of an earlier major version is refused by name, with the command that brings it up |
| notices | Chapbook's MIT notice stands beside the file and inside it, because each story built or published carries the engine ([`03`](./03-upstream-and-install.spec.md)) |

**What is known of it.** On 2026-12-26 it was built, added to Twine 2.12.0 and walked in three browsers: [`STATUS.md`](./STATUS.md). Before that, reported on 2026-12-24 and not verified here: Chapbook 2.3.1, repackaged under another name with one insert that opens a film, walked a two-passage story in jsdom without an error [S26]. The same day a second reader tried the inserts and the block as they are written above, in jsdom with the evaluation of text refused, and the seven passages of the shared example were drawn [S30]. Neither trial was run again here. That insert drew its own player and is not taken here, for the reason given above [OB34].

### The page without an engine

- **Behavior** The page is written from the reader's form by a template of ours, with a script of ours and no engine. The Twee is still written, without the line of inserts.
- **The story still names Chapbook, and no Miadi format ships.** Twine 2.12.1 carries Chapbook 2.3.1 [S4] [OB10], so a person opens the story there with nothing to add, and sees "Chapbook". What they see when they play it is Chapbook's drawing and not this page.
- It needs no frame: no HTML of a story format is in it. The other family's viewer says the same.

### An engine of our own

- **Behavior** A story format whose engine is ours too: a file that calls `window.storyFormat({…})` with a name, a version and a source that holds `{{STORY_NAME}}` and `{{STORY_DATA}}`, as the specification asks [S6]. Its runtime reads the story's passages and `companion-data`, and nothing of Chapbook is in it.
- A trial format of a few lines compiled with `tweego` from a folder of its own, without touching the installed formats [S9] [OB4]. The compiler takes the format's description as JSON from the text of the file and does not run it [S7] [OB3]. It shows that the route is open for any format of ours, and nothing of an engine.
- If it is kept (H7), it owes its readers the contract above, except the engine's row, under a name of its own.

## The measures

Taken on the same fixture for the three. *Required* must pass. The others are written down and compared, and one of them that could not be taken stops nothing.

| | measure | how | |
|---|---|---|---|
| **ME1** | the current concepts are right at each edge of each window | the player is set 0.05 s before and after each edge | required |
| **ME2** | the map and its list hold the same concepts and links | read from the page and compared with the graph | required |
| **ME3** | return is exact | T1 of the viewer | required |
| **ME4** | what is kept survives a seek, a reload and a closed tab | T2 of the viewer | required |
| **ME5** | the export holds the flags and the film's version | the file is read and compared | required |
| **ME6** | everything is done by keyboard, and each control has a name | the keyboard half of T5, and the accessibility tree. The half done with a screen reader is taken on the first real companion, before it is offered | required |
| **ME7** | the Twee opens in Twine 2.12.1, and the file it publishes comes back with the same passages | by a person, once per renderer, then read-back | required |
| **ME8** | the same input gives the same bytes | two builds in two clean containers. A real host is compared in L6 | required |
| **ME9** | no request leaves the page | the browser's network log, with the film beside the page | required |
| **ME10** | it works in a frame with `sandbox="allow-scripts"` | T6 of the viewer. A page that needs no frame passes | required |
| **ME11** | the size of the page without the manifest, and of the code we maintain | bytes and lines | compared |
| **ME12** | what a new upstream version changes | the fixtures built with the next release of the engine | compared |

Browser engines: Chromium, Firefox and WebKit. A required measure that could not be taken is written as not taken, and `all_measured` is then false. ME11 and ME12 do not count in it.

ME3 to ME6 and ME10 take T1, T2, T5 and T6 on the fixture. They choose a renderer. They are not the tests of a companion: T1 to T7 are run again on each one, with its own film, and its receipt says so.

## The choice

[`companion-renderer.dmdf.json`](./companion-renderer.dmdf.json) reads five results and asks no engine. First rule that applies:

| when | outcome |
|---|---|
| a required measure is missing | `measure_again` |
| no candidate's story opened in Twine and came back | `hold_for_person` |
| Miadi Companion passes, our format with Chapbook's engine inside | `chapbook_extension` |
| the page without an engine passes | `native_html` |
| only an engine of our own passes | `standalone_format` |
| otherwise | `hold_for_person` |

The order puts first what leaves the least to maintain and keeps the author's tool. An engine of our own comes last because someone maintains it afterwards. The answer goes to a person with the table of measures, and their decision is the one in force (H7).

**What H7 decides about the format.** With `chapbook_extension`, the kit ships Miadi Companion. With `native_html`, the story still names Chapbook and no Miadi format ships. Guillaume said on 2026-12-24 that a format belongs in the kit itself [S29], so this line is shown with the table of measures when H7 is asked.

The table was tried on 2026-12-22 with six made-up sets of results, one per rule, and gave the six outcomes above [S18]. No renderer has been measured.

## Fixtures

`fixtures/companion/`, synthetic, free of any episode's words. The seed library of the other family's mockup is the example. The mockup's digests are stand-ins, so the example gets a real film file and real digests.

| fixture | expected |
|---|---|
| `example/` | passes. The example of the two families, with a film drawn by a script and its real digests |
| `c01-render-mismatch/` to `c13-language-missing/` | refused, each by its own check |
| `script-in-text/`, `handed-back-with-script/` | refused by the lint |
| `handed-back-in-another-format/` | the words are read, and the change of format is listed and not kept |
| `format/` | `format.js` built twice gives the digest of the lock. With our blocks taken out, its `source` is Chapbook's |
| `source-not-open/` | builds with one source fewer. No file of `reader/` holds its id, title, address or words |
| `source-not-open-in-a-passage/` | refused by C11 |
| `answer-of-another-manifest/`, `answer-too-old/` | the audience answer is refused, by its digest and by its date |
| `receipt-other-page/`, `receipt-failed-test/`, `receipt-missing-code/` | refused by the other family's RA4, RA7 and RA6 |
| `earlier-version/` | the same companion on an earlier film, for T4 |
| `words-that-look-like-code/` | passes, comes back from Twee with the same words, and shows as written `word_with_underscore`, `(edge: presupposes)`, `$money`, a line `[JavaScript]` and `{embed passage: 'x'}`. The first three are Harlowe's, the last two Chapbook's [S5] [OB28] |
| `second-film/` | passes, with another length and another number of windows. The format is not made for one film |
