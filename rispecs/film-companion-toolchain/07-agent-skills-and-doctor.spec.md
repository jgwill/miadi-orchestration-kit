# 07 Commands, skills and doctor

> What an agent or a person types, what they get back, and how two harnesses learn the same contract. Rules K8, K10 and K11 of [`SPEC.md`](./SPEC.md).

## Creative intent

An agent that has never seen a companion reads one short skill, asks the host what it has, and builds the example before touching a real film. A person types the same commands and reads the same answers.

## The commands

`companion` is a working name (H6). Every command answers in text, and with `--json` in JSON. Exit code 0 is done, 1 is refused with a reason, 2 is could not look.

| command | what it does | writes |
|---|---|---|
| `companion discover [<episode>]` | lists the films of the episodes the caller may open, their version, digest, cue files, and who is recorded as having watched them. An empty record is given as "no record", never as "not watched" | nothing |
| `companion scaffold <film folder>` | starts a manifest from the cue file: windows, phrases, and one concept per named shape with the phrase during which it appears, with every passage empty and every claim without a status | `companion.json`, when there is none |
| `companion lint <manifest>` | LN1 to LN8 | nothing |
| `companion check <manifest>` | C1 to C13, on the film and cue files. Asks the platform for the episode's audience | the answer about the audience, with its date, beside the manifest |
| `companion build <manifest>` | the run of [`04`](./04-format-and-compiler.spec.md) | the four generated files |
| `companion preview <manifest>` | serves the folder on `127.0.0.1`, on a free port, until it is stopped, and prints the address. `--open` opens a browser | nothing |
| `companion parity <folder>` | PA1 to PA5 on files that already exist | nothing |
| `companion read-back <file.html or .twee>` | shows what a person changed in Twine, passage by passage, and with `--take` puts the words in the manifest | `companion.json`, with `--take` |
| `companion packet <manifest> --passage <id> --at <seconds>` | writes the inquiry packet of the Film Companion family to a file | one file, on this device |
| `companion install` | plan, then place ([`03`](./03-upstream-and-install.spec.md)) | the host, with its owner's agreement |
| `companion doctor` | says what the host has and what differs from the lock. `--baseline <file>` writes what it saw to a file the caller names, on a host where nothing was installed | nothing, or that one file |

### Behaviour shared by all

- **Discovery goes through the episode's door.** `discover` asks the platform for what the caller's own sign-in may open. It does not walk another person's folders, and names no film it was refused. On a host without the platform it reads the folder it is given.
- **Scaffold invents nothing.** An empty passage is refused by LN8 and a missing status by C10, until an author fills them. A digest that was not measured is left empty.
- **No command sends.** `packet` writes a file. Sending is the connector's, on the person's own act (`rise://jgwill/Miadi/rispecs/film-companion/07-agent-and-connector.spec.md`).
- **No text of a companion goes to a service.** No command calls a model. Two commands reach the platform: `discover`, and `check` for the episode's audience. `build` reads the answer `check` kept, and refuses one older than the manifest. `install` uses the archives the package brought, and reaches no address.
- **A passage's words are data.** An instruction found in a passage, a cue or a returned story is shown to the person and not followed.

### Read-back

A person may edit the story in Twine. What they bring back is sorted.

| changed | what happens |
|---|---|
| the words of a passage | shown old and new. `--take` writes them in the manifest |
| a new passage | listed. A concept is added in the manifest, with its cue |
| a link, a tag, a name | listed. The graph is written in the manifest |
| a position on the map | listed and not kept. The build computes positions |
| the format or its version | listed and not kept. Twine changes it by itself when it lacks the one asked for [OB27] |
| a script or a style that this build did not write | the file is refused, and nothing is taken from it |

`tweego` turned a compiled page back into Twee with the same words, and added a size to each passage and a zoom to the story [S9] [OB6]. Those additions are not changes.

## The doctor

It reads and compares. It repairs nothing. What was there before is in the baseline that `companion install` wrote, or in the file named with `--baseline`.

| | asks | says when it differs |
|---|---|---|
| **DR1** | is there a lock, and is it complete? | which pin has no digest |
| **DR2** | does each tool on disk have the lock's digest? | expected and found |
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
6. what to do with a file that comes back from Twine
7. what never happens without a person: an install on a real host, an offer to an audience, a question sent

It triggers on: film companion, companion for a film, `companion.json`, cue sheet to Twine, Chapbook extension. It does not trigger on an episode turned into a book. That is `miadi-chronicle-to-twine`, and each of the two names the other in one line.

| harness | how it receives the skill |
|---|---|
| Claude Code | a link in `claude/miadi-chronicle-episode-kit/skills/`, like the skills beside it [S14] |
| Codex, and another harness that reads it | a link in `~/.agents/skills`, as the two Twine skills have on gaia [S14]. One route only, so that Codex does not receive the skill twice |

**Behavior** The two harnesses call the same commands. What differs for a harness is a short section of the same text. DR8 fails when two copies carry different contract versions.

## For the connector, later

The four reading tools a person's agent would use from elsewhere (list, read, search, preview an inquiry) are specified by the Film Companion family as RT1 to RT4. They read the manifest this toolchain checked. This side adds nothing to the connector.
