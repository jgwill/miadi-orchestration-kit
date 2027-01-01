# The graph of a story, and speaking from a place in it

> Specified on 2026-12-29, asked for by Guillaume. Step B2 of [`../miadi-companion/SPEC.md`](../miadi-companion/SPEC.md), jgwill/miadi-orchestration-kit#394.
> **Nothing here is built.** The example is invented. [`check-example.mjs`](./check-example.mjs) runs the rules of sections 3 and 4 on it.

![A film as a strip with three scenes, stopped at 0:38. A line goes from that second to the page Label, among the seven linked pages of its book. Below, the person asks a question from there, and the companion answers by opening two pages.](./the-graph-of-a-story.svg)

## 1. What will exist

A person stops a film, or stops on a page of its book, and speaks. The companion knows where they are: the film, the second, the scene and the page. It answers there, and can open the pages it speaks about.

## 2. What is true today

Read on 2026-12-29 in this kit at `3e0f40e`, jgwill/Miadi at `b0a334ac` and jgwill/smcraft at `595281b`. The three books in service were opened and read.

| | exists | is missing |
|---|---|---|
| **The graph** | It is inside each book. The page `companion-data` holds the scenes, the phrases with their seconds, the concepts with their page, and the links with their kind. It is written once, in `companion.json` | a form that another tool can take without the Twine format |
| **The place in the book** | The book tells a page around it which page is open (`passage.opened`), and opens the one it is asked for (`companion.state`) | The page of a book on the site sends and hears nothing, so it does not know where the reader is |
| **The place in the film** | The film's page at the media host opens at a second, `#t=38` | nothing says which page of the book that second is |
| **The address** | [`03`](https://github.com/jgwill/Miadi/blob/main/rispecs/film-companion/03-manifest-and-graph.spec.md) of the film companion gives a page the address `miadi-chronicle://<n>/film/<film>/companion#<page>` | The grammar reads it, and it leads nowhere. It names no second |
| **Speaking about a thing** | On a drawing, a person chooses a shape, says or types something, and the companion hears which shape it was (jgwill/smcraft rispecs 83 and 84) | A page, a scene and a link are not names a drawing knows: `page:p-label` is refused |
| **What goes with a recording** | The companion's service keeps where a person was when they recorded, and the wake says it. Tried: it accepts a page of a story as it is | It drops the second. The phone page, where films play beside the Record button, sends no place at all |

## 3. The graph

It has two kinds of points and three kinds of links, and they are those of the manifest. Nothing is renamed.

| | is | its name | in `companion.json` |
|---|---|---|---|
| **scene** | a stretch of the film | `scene:w2` | `windows` |
| **page** | a page of the book, with the seconds where the film speaks of it | `page:p-label` | a concept and its passage |
| **link** | read this one first, a part of, related | `link:label.related.loan` | `links` |

- **The film is a path through it:** its scenes in order, and in each the pages it names.
- **A name is made of ids that stay for life,** never of a rank. A page keeps its name when its words change. A link is named by its two ends and its kind, because it has no id. A `related` link has one name, in the order the manifest writes it.
- **The graph is computed.** The manifest stays the only thing that is written. The words of a page, its sources and its claims stay in the companion, and the page's name finds them. It is read from the reader's form, so it holds nothing a reader may not see.
- **Seconds are optional.** A film without a book has scenes and no pages. A book without a film has pages and links, and no seconds.

The whole graph of the example is [`examples/seed-library.graph.json`](./examples/seed-library.graph.json): 3 scenes, 7 pages, 6 links.

## 4. A place

A place is a film in one exact version, with a second, a page or both.

```
miadi-chronicle://000/film/example-seed-library/v2/companion#page=p-label&t=38
miadi-chronicle://000/film/example-seed-library/v2#t=38                          a film with no book
```

- `t` is written as W3C Media Fragments writes it, and `page=` as the chronicle's addresses already write `scene=` and `state=`. `scene=` and `link=` name the two others.
- `#p-label` alone, the form of `03`, means `#page=p-label`. Without a version, the address means the one in force.
- **The version is in the address because a second needs it.** A second of `v1` is another picture in `v2`. When `v1` is no longer shown, the page is still found by its name, and the reader is told that the second belonged to `v1`.
- An address opens nothing by itself. Someone who may not open the film gets the same "not found" as for a film that does not exist.

**From a second to a page:** the page that the film named last in the scene. Two pages can be named at once: then both are shown, and the person chooses. Before the first one of a scene, the place is the scene alone.

The viewer's own rule, a page only while its phrase is said, is right for lighting a map and too narrow for a person who stops. Measured on the three books in service:

| film | a page is being said | this rule gives a page |
|---|---|---|
| 1 min 55 s | 75% of the film | 94% |
| 1 min 50 s | 75% | 95% |
| 1 min 53 s | 71% | 94% |

## 5. Stopping, speaking, adding

**Three ways to stop, one place.** On the film, at a second. In the book, on a page. On a map of the story, by choosing a page, a scene or a link.

**Speaking** is what it is on a drawing. The place goes with the recording or the message in the context that rispec 84 already defines:

```json
{ "doc": "miadi-chronicle://000/film/example-seed-library/v2/companion", "kind": "story", "focus": "page:p-label", "moment": 38, "film": "miadi-media:dcfc1b96…" }
```

`moment` and `film` are the two new fields. `film` is the digest, since a version's label can be wrong and a digest cannot. An answer is a list of steps, as on a drawing. A step on `page:p-loan` opens that page through the message the book already understands.

**Adding goes through a person.** A tool or a reader never writes in the graph. What they add stays beside it until an author takes it:

| | what it is | where it lives |
|---|---|---|
| a remark, a question | a **mark** on a page, a scene or a link | in a marks file, open to the people of the episode's conversation, as for a drawing |
| something to change | a **direction** ([`directions.spec.md`](../miadi-companion/directions.spec.md)), with the place it is about | the film's record |
| the change, once an author made it | a new version of `companion.json` | the companion. The book is built again |

| | rule |
|---|---|
| **G1** | Where a reader is stays on their device until they speak or write |
| **G2** | The person sees the place that will be sent, and can take it off |
| **G3** | What is said stays in the conversation. The book and the graph never receive it |
| **G4** | One source. No tool keeps a second copy of the graph to edit |
| **G5** | A name that is gone is said to be gone. It never leads to another page |

## 6. Which package holds the form

**A small package in jgwill/Miadi, on npm: `@miadi/story-graph`** (working name). It holds the manifest's schema, the reading of the graph, and the place with its address. It has no page, no file and no network in it, as `@miadi/pde-core` has none.

| | makes easy | makes hard |
|---|---|---|
| **O1** Beside the ontology, `@medicine-wheel/ontology-core` | One contract with its examples, as the charts have there, which `coaia-narrative` takes. Every tool on the ontology would have it at once | The whole wheel is released together, with 10 new minor versions in December. A tool that asks for `^0.34.0` does not receive 0.35: `coaia-narrative` 0.29.0 asks for that, and the ontology is at 0.37.0. The form of a story is young, and its schema gained a part four days after it was written. The wheel keeps a film's address and does not read it, by its own rule of 0.35.0 |
| **O2** `packages/miadi-twine` | The schema, its checks, the example and the build are there. A change to a page and to its form is one pull request | It is an apt package with a compiler and an engine in it. The site and the companion's page cannot install it. A film with no book would depend on a book format |
| **O3** jgwill/Miadi | It is on npm, beside the grammar of addresses and the pages that show films and books. The meaning of the manifest is already specified in that repository | The kit takes the schema from another repository, so it keeps a copy checked by digest. One more package to publish |
| **O4** With the drawings, `@miadi/stateloom-protocol` | Choosing, marking and lighting are there, with no dependency | A story's words, sources and readers have no place among drawings of systems |

**Why O3.** The parts that will read a story's graph are the site, the companion's page, the drawings and the book format. Only the site depends on the ontology today. For prompt decompositions the answer may be the other one, because two of their packages already stand on it.

**The example of `coaia-narrative` leads here too.** Its chart form was first published by the tool that writes charts. It moved into the ontology with version 0.31.0, when the wheel and others had to read the same charts, and the tool now takes it from there. The story's form can do the same, under the same names, because `@miadi` packages may depend on the wheel. The other way is closed: the wheel takes nothing from `@miadi`.

**What would change this answer:** the wheel has to read the pages of a story and not only keep their address, or two tools outside Miadi that already use the ontology begin to write stories.

**What goes in the other three.** The drawings learn three names, `page`, `scene` and `link`. The kit keeps the code of its checks and the build. The ontology needs nothing now: a ceremony about a page keeps its address. If a story has to be found from its ceremonies, it becomes a `knowledge` node, as a drawing did, and the form stays where it is.

**The schema exists in two copies, and they already differ.** The books are checked against the kit's. The copy in jgwill/Miadi would refuse two of the three books in service, because the part `decision` was added to the kit's only. No code reads that copy today, so nothing fails. The package leaves one.

## 7. The first step

**S1. A film that was stopped says where.** On the companion's phone page, a person stops a film in its card and presses Record. Above the button they read "The seed library, 0:38", and can take it off. The companion hears: *spoken at the film "The seed library", v2, at 0:38, in the scene "A packet is lent", on the page "Label"*.

- **What it changes for a person:** they say "here", and are understood. Today they have to say which film, at what time, and what was on the screen.
- **What it touches:** `claude/mia-episode-companion` alone. The phone page sends the place, the service keeps `moment` and `film`, and the listener reads the graph in the book kept for that film's digest. No change in the format, the drawings or the site, and no new package.
- **Done when:** a person has asked something from a stopped film on their phone, without saying the time, and the answer was about the right page. A film with no book gives the film and the second.

| then | what will exist | where |
|---|---|---|
| **S2** | "Speak about this page" on the page of a book, and the package of section 6, because a second reader needs it | jgwill/Miadi |
| **S3** | the story as a map, where a page, a scene and a link can be chosen, and marked | jgwill/smcraft, jgwill/Miadi |
| **S4** | an answer that opens the pages while it is heard. With a screen reader, a page that opens is read aloud over the answer, so this needs its own rule | the companion's page |
| **S5** | a mark that becomes a direction about a page, and then a new version of the book | step B2 as a whole |

**S2 waits on one question: where is the film when a person reads its book?** `companion.state` tells the book that the page around it holds the film. The book then hides its film buttons and its list of scenes, and shows "Keep" and "Return".

| the film is | what S2 needs from the format | what the page knows |
|---|---|---|
| beside the book, in the same page | nothing new | the page of the book, and the second |
| in another tab, as today | a message that asks only which page is open | the page of the book |

S1 does not depend on the answer.

## 8. What is not known

- No person has tried any of this. That speaking from a place helps is what S1 is for.
- Whether people stop near what they mean, or some seconds after it. S1 keeps the second as it was, so it can be measured.
- A page can be named in two scenes: one page of the 39 in the three books is. Its address without a second opens the first.
- The name of the package.
