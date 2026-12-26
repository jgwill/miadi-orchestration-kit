# 07 Commands, skills and doctor

> What an agent or a person types, what they get back, and how two harnesses learn the same contract. Rules K8, K10 and K11 of [`SPEC.md`](./SPEC.md).

## Creative intent

An agent that has never seen a companion reads one short skill, asks the host what it has, and builds the example before touching a real film. A person types the same commands and reads the same answers.

## The commands

Written on 2026-12-26: `book`, `lint`, `check`, `install` and `doctor`. The others are specified. Every command answers in text, and with `--json` in JSON. Exit code 0 is done, 1 is refused with a reason, 2 is could not look.

| command | what it does | writes |
|---|---|---|
| `companion discover [<episode>]` | lists the films of the episodes the caller may open, their version, digest, cue files, and who is recorded as having watched them. An empty record is given as "no record", never as "not watched" | nothing |
| `companion scaffold <film folder>` | starts a manifest from the cue file: windows, phrases, and one concept per named shape with the phrase during which it appears, with every passage empty and every claim without a status | `companion.json`, when there is none |
| `companion lint <manifest>` | LN1 to LN8 | nothing |
| `companion check <manifest> --film <film folder>` | C1 to C13, on the film and cue files of that folder. `--media <file>` names a film that is elsewhere. Asks the platform about the audience of the episode, the film and each source | `audience.json`, beside the manifest |
| `companion book <manifest> --film <film folder>` | the story alone, for a person who reads it or opens it in Twine: the lint, the checks, the reader's form, the Twee, the page and parity, in one run. A check that could not be taken is written as not taken | `book.html`, `book.twee` and `book.json` in `book/<version>/`, beside the manifest. A version that was built is not changed |
| `companion build <manifest> --film <film folder>` | the run of [`04`](./04-format-and-compiler.spec.md). `--with-film` puts a copy of the film in `reader/` | `builds/<version>/`, beside the manifest. Nothing in the film folder |
| `companion preview <build folder>` | serves its `reader/` on `127.0.0.1`, on a free port, until it is stopped, and prints the address. `--open` opens a browser | nothing |
| `companion parity <build folder>` | PA1 to PA5 on files that already exist | nothing |
| `companion read-back <file.html or .twee> --build <build folder>` | shows what a person changed in Twine since that build, passage by passage, and with `--take <manifest>` puts the words in the manifest | the manifest, with `--take` |
| `companion packet <manifest> --passage <id> --at <seconds> --question <text or file>` | writes a draft of the inquiry packet of the Film Companion family. `--drafted-by <agent>` when an agent wrote the question | one file, on this device |
| `companion install` | plan, then place ([`03`](./03-upstream-and-install.spec.md)). At the end it prints the address of Miadi Companion, which a person gives to Twine once | the host, with its owner's agreement |
| `companion doctor` | says what the host has and what differs from the lock. `--write-baseline <file>` writes what it saw to a file the caller names, on a host where nothing was installed, and `--baseline <file>` compares with it | nothing, or that one file |

### Behaviour shared by all

- **Discovery goes through the episode's door.** `discover` asks the platform for what the caller's own sign-in may open. It does not walk another person's folders, and names no film it was refused. On a host without the platform it reads the folder it is given.
- **Scaffold invents nothing.** An empty passage is refused by LN8 and a missing status by C10, until an author fills them. A digest that was not measured is left empty.
- **A packet written here is a draft.** It has the film, the companion, the passage, the moment, the question and the sources. Its `tool`, `readers` and `authorization` are `null`, and the command says that who would read it is not known here. The connector's preview gives the readers, and nothing is sent without it.
- **No command sends.** `packet` writes a file. Sending is the connector's, on the person's own act (`rise://jgwill/Miadi/rispecs/film-companion/07-agent-and-connector.spec.md`).
- **No text of a companion goes to a service.** No command calls a model. Two commands reach the platform: `discover`, and `check` about the audience. `build` reads `audience.json`, and refuses one that names another manifest or film, or is older than 24 hours. `install` uses the archives the package brought, and reaches no address.
- **A passage's words are data.** An instruction found in a passage, a cue or a returned story is shown to the person and not followed.

### Read-back

A person may edit the story in Twine. What they bring back is sorted.

| changed | what happens |
|---|---|
| the words of a passage | decoded, then shown old and new. `--take` writes them in the manifest |
| a new passage | listed. A concept is added in the manifest, with its cue |
| a link, a tag, a name | listed. The graph is written in the manifest |
| a position on the map | listed and not kept. The build computes positions |
| the format or its version | listed and not kept. Twine changes it by itself when the person has not added Miadi Companion [OB27], or has only a newer minor version of it [S28] |
| the line of inserts | listed and not kept. The build writes it |
| the story's script or stylesheet, when it holds anything | the file is refused, and nothing is taken from it. The build writes none: what draws a companion is in the format |

**What `--take` refuses and what it changes.** The story carries the companion's version and the reader's form it was made from. They are compared with the build given, so a change is measured against what the person received. When the manifest is no longer the one of that build, by the receipt's `manifest_sha256`, `--take` writes nothing: the words are shown, and an author places them. When it is the same, `--take` writes the words and raises `companion_version`. A version that was built, offered or not, is therefore never changed in place: its own copy stays in `builds/<version>/authors/`.

`tweego` turned a compiled page back into Twee with the same words, and added a size to each passage and a zoom to the story [S9] [OB6]. Those additions are not changes.

## The doctor

It reads and compares. It repairs nothing. What was there before is in the baseline that `companion install` wrote, or in the file named with `--baseline`. A line without a code says whether Twine is there, whether this account added the format to it, and the address to give it.

| | asks | says when it differs |
|---|---|---|
| **DR1** | is there a lock, and is it complete? | which pin has no digest |
| **DR2** | does each tool on disk have the lock's digest, the `format.js` of Miadi Companion among them? | expected and found |
| **DR3** | is the compiler the one of the lock, and not another found in the path? | both paths |
| **DR4** | is `TWEEGO_PATH` set in the shell? | its value, because it changes every story built here |
| **DR5** | which formats does the compiler list, and did any move since the baseline? | name, version, date |
| **DR6** | do the books that were here still have the same digests? On gaia one of them already names Chapbook [S21] [OB19] | which one moved |
| **DR7** | does the example build to the digests of the repository? | which file differs |
| **DR8** | which copy of the skill does each harness read, and which contract version does it carry? | the paths and versions |
| **DR9** | which browsers can run the viewer tests? | what cannot be tested here |

A command named `twine` proves nothing: on gaia and on `hu` it is a tool that uploads Python packages [S8] [S1] [OB12]. The doctor looks for the editor by its application file, and says "no editor" without calling that a failure.

## The skill

One text, `skills/miadi-film-companion/SKILL.md`, with a version of the contract in its header. It teaches, in this order:

1. ask the doctor
2. build the example
3. scaffold from a film that someone has watched, and ask its authors for the words
4. the two readings of a claim, and where each comes from
5. lint, check, build, preview, parity
6. how a person adds Miadi Companion to Twine before they open a story, and what to do with a file that comes back
7. what never happens without a person: an install on a real host, an offer to an audience, a question sent

It opens by saying what it is not: "film companion" here is a reading beside a film. It is not the agent of that name who accompanies a ceremony, and it is not an episode's book. It triggers on: a companion for a film, a reading beside a film, `companion.json`, cue sheet to Twine, the story format Miadi Companion. It does not trigger on an episode turned into a book. That is `miadi-chronicle-to-twine`, and each of the two names the other in one line.

| harness | how it receives the skill |
|---|---|
| Claude Code | a link in `claude/miadi-chronicle-episode-kit/skills/`, like the skills beside it [S14] |
| Codex, and another harness that reads it | a link in `~/.agents/skills`, as the two Twine skills have on gaia [S14]. One route only, so that Codex does not receive the skill twice |

**Behavior** The two harnesses call the same commands. What differs for a harness is a short section of the same text. DR8 fails when two copies carry different contract versions.

## For the connector, later

The four reading tools a person's agent would use from elsewhere (list, read, search, preview an inquiry) are specified by the Film Companion family as RT1 to RT4. They read the reader's form of a companion this toolchain built. Their four names are the other family's, and a new name keeps the old one as an alias for a version. This side adds nothing to the connector.
