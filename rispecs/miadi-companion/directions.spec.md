# A direction: what was asked for a film, and what was done

> Step B1 of [`SPEC.md`](./SPEC.md). Issue: jgwill/miadi-orchestration-kit#394.
> Machine: [`direction.smdf.json`](./direction.smdf.json). Command: `claude/miadi-film/scripts/directions.mjs`. Tests: `directions.test.mjs` beside it.
> Everything named in the examples is invented.

## Desired outcome

A person asks what they asked for a film and what was done about it, and one command answers from the film's own record. Nobody has to remember.

## Where it is written

In the list `directions` of `film/<name>/film.json` (schema `miadi.film.v1`), after `requests`. The command creates the list with the first direction. A record without it has no direction.

**Not in `requests`.** That list is empty in the six records read on 2026-12-28, and it has an owner: `film.py` (jgwill/miadi-orchestration-kit#255, on a branch that is not pushed) keeps there each request to the music seat, with its `version` and its `file`. It reads both from every entry each time it writes the film's sheet. Tried on a copy: with a direction in `requests` it stops on `KeyError 'file'`, and with the same direction in `directions` it writes its sheet.

## The entry

```json
{
 "id": "d1",
 "part": "film",
 "version": "v1",
 "moment": 37,
 "asked": "Leave one more second of silence before the wrong note.",
 "where": "miadi-ceremony://00000000-0000-4000-8000-000000000001",
 "also": [ { "what": "music/film.abc", "who": "Orpheus" }, { "what": "captions.vtt", "who": "Mia" } ],
 "moves": [
  { "state": "said", "by": "Grace", "at": "2026-01-05T10:00:00-05:00" },
  { "state": "agreed", "by": "Grace", "at": "2026-01-05T10:01:00-05:00" },
  { "state": "being-made", "by": "Mia", "at": "2026-01-05T10:05:00-05:00" },
  { "state": "ready", "by": "Mia", "at": "2026-01-05T11:20:00-05:00", "version": "v2" }
 ]
}
```

| field | what it holds |
|---|---|
| `id` | `d1`, `d2`, and so on, in this film |
| `part` | `film`, `music`, `captions`, `book` or `narration` |
| `version` | the version the person was watching: the one in force, unless another is said. A second of `v1` is not the same picture in `v2` |
| `moment` | a second, or a passage `[37, 41]`. Absent when the direction is about the whole |
| `asked` | the substance, in one or two clean sentences, 300 characters at most |
| `where` | the address of the place where it was said |
| `also` | what else changes with it, by address or by path from the film's folder, and who does each. Written by hand in B1. Finding it is B5 |
| `moves` | each state it took, with who gave it and when. A move can say why, in one or two sentences |

**The state is the last move.** It is written once, so the record cannot say two things. Who asked, and when, are the `by` and the `at` of `said`. What answers it is on the move `ready`, so a second try keeps the first one beside it.

## The states

| state | what is true | it can become |
|---|---|---|
| `said` | a person asked. Nobody makes it yet | `agreed`, `set-aside` |
| `agreed` | a person agreed that it be made. Nobody has begun | `being-made`, `set-aside` |
| `being-made` | someone makes it, and is named | `ready`, `set-aside` |
| `ready` | a version or a file answers it | `kept`, `being-made` (once more), `set-aside` |
| `kept` | a person keeps it. A change to it is a new direction | |
| `set-aside` | nobody makes it, and it stays with its date | `agreed` |

`agreed` and `kept` are a person's. The command refuses them without `--by <name>`, refuses a session's address or an email in its place, and writes the name it was given. It cannot know that the person said it. The agent that runs it does.

## What it may hold, and who reads it

It holds the substance and the address of the place. It never holds the words a person spoke, nor the path of a recording. The command refuses a path under `captures/` or `ceremonies/`, a file named as a phone take, a text of more than one line, and any field that is not in the table above. It cannot tell a clean sentence from a person's own words. The agent that writes it does.

**`film.json` is read by everybody who can read its episode.** Read in jgwill/Miadi at `4cb8299b` on 2026-12-28:

| through | who reads the whole file |
|---|---|
| the site, at the address of an episode's files | episode `community` (every new one): a person signed in to Miadi. Episode `public`: anybody, without signing in. `ceremonies/` and `captures/` are closed there, and `film/` is not |
| the connector, `read_episode_file` | a client signed in for a person who holds Miadi's read tier |
| a clone of the episodes' repository | whoever has the clone, with every earlier state of the file |

The film's page, the list of an episode's media and the media door read the same file and show its title and its versions. None shows a direction today.

So a direction can be read by more people than the conversation it was said in. A ceremony, a talk with a companion and the marks on a drawing open to fewer. **A direction said in a private conversation enters the record only when its person agrees that it does.** A person who asks a companion to write it down has agreed. The command does not check this. An episode that becomes public opens its directions with it.

## A direction and a mark

A mark on a drawing (jgwill/smcraft rispec 83) is `open`, `answered` or `resolved`. The two sets of states are kept apart, because they answer two questions:

| | asks | who moves it |
|---|---|---|
| a mark | who speaks next in this thread? | whoever writes last: a reply answers it, a follow-up opens it again |
| a direction | where is the work? | a person agrees and keeps, a maker makes |

A mark can be answered, or resolved, with nothing made. When a mark becomes a direction, `where` is the mark's address. Neither moves the other in B1.

## The command

```bash
D=claude/miadi-film/scripts/directions.mjs
node $D list  <episode>/film/<name>
node $D add   <episode>/film/<name> --part film --moment 0:37 --asked "Leave one more second of silence before the wrong note." \
              --by Grace --where miadi-ceremony://00000000-0000-4000-8000-000000000001
node $D move  <episode>/film/<name> d1 agreed --by Grace
node $D move  <episode>/film/<name> d1 ready --by Mia --version v2
node $D check <episode>/film/<name>
```

`list` answers:

```
"A film" has one direction, and it is ready.

d1, ready. The film at 0:37 of v1.
  Asked: Leave one more second of silence before the wrong note.
  By Grace, January 5, 2026, 10:00. Said at miadi-ceremony://00000000-0000-4000-8000-000000000001
  Agreed: Grace, January 5, 2026, 10:01.
  Being made: Mia, January 5, 2026, 10:05.
  Ready: Mia, January 5, 2026, 11:20. Version v2 answers it.
  Changes with it: music/film.abc (Orpheus), captions.vtt (Mia).
  It waits for a person, who keeps it, asks for it once more, or sets it aside.
```

It commits nothing. It prints the command that commits the one file.

## Rules, and what proves each

| | rule | the test in `directions.test.mjs` |
|---|---|---|
| P1 | a state that does not exist, or a move that cannot be, is refused and the file is untouched. Every pair of states is tried | "a state that does not exist, and each move that cannot be…" |
| P2 | every other character of `film.json` stays as it was, in its place: `202.0` keeps its zero | "what was asked and what was done…", "a record laid out otherwise…" |
| P3 | `film.py` and `store_version.py` still accept the layout of the file | "film.json stays laid out as film.py writes it…" |
| P4 | writers at once lose nothing: each waits up to three seconds for its turn, and then is refused by name | "eight writers at once lose nothing", "the second of two writers is refused…" |
| P5 | `agreed` and `kept` take a person's name | "agreed and kept take a person's name…" |
| P6 | `ready` names a version in the record that is not the one it was asked about, or a file that is there or that the record says was made | "ready names the version or the file…" |
| P7 | no recording, no transcript, no other field, no path outside the episode | "a direction holds the substance and an address…" |
| P8 | a film with no direction says so in one sentence | "what was asked and what was done…" |
| P9 | a list broken by hand is said, and nothing is written over it | "a list that somebody broke by hand…" |
| P10 | the drawing and the command have the same states and the same moves | "direction.smdf.json draws the states…" |

## Its limits

- `film.py`, `store_version.py` and an editor do not take the command's turn. The command reads the file again just before it replaces it, and refuses when it changed. A write that falls between that reading and the replacement is lost.
- Two clones that each add a direction give the same id to both. Git then shows a conflict in that place.
- A film that has no record yet has no place for a direction. `film.py open` makes the record, or a person writes it.
- A book that belongs to no film has none either.
