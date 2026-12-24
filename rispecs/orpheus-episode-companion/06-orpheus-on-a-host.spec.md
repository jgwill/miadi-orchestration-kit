# Orpheus on a host, from an empty machine to a first answered recording

Part of [`SPEC.md`](./SPEC.md). Drawing: [`orpheus-on-a-host.sqdf.json`](./orpheus-on-a-host.sqdf.json), a member of
[`orpheus-episode-companion.sysdf.json`](./orpheus-episode-companion.sysdf.json). RISE 2.5.1.
Status: **proposal**, 2026-12-24. Nothing here is built, except G9. Issue: jgwill/miadi-orchestration-kit#306.

[`05-where-the-companion-runs.spec.md`](./05-where-the-companion-runs.spec.md) says where Orpheus runs and how devices
record for it. This one says what a host must hold before that can happen, and how a host says it holds it.

## Desired outcome

A person has a computer with nothing of the factory on it. They follow one list, in order. Each step ends with a command
that says it is done. At the end they record a phrase on their phone about a composition, and Orpheus answers with what it
heard in it. At any moment, one command names what the host still lacks for Orpheus, and the command that brings each
thing.

It is reached when `miadi-music check orpheus` ends with "Orpheus can answer a first recording on this host", on a machine
that was empty that morning and holds no source checkout of jgwill/Miadi, and a recording made after it is answered.

## Current reality (measured 2026-12-24)

On gaia (Ubuntu 22.04), where Orpheus answers, and in two containers of an empty Ubuntu 24.04.

| code | what is true | measured by |
|---|---|---|
| H1 | `apt install miadi-music` brings every program Orpheus renders with: abc2midi, fluidsynth, ffmpeg and the FluidR3 instruments | the first container, 222 s under load, `miadi-music check` exit 0 |
| H2 | It brings none of the code Orpheus hears and renders with. `music.mjs` reads three packages from a built checkout of jgwill/Miadi, and answers "is not built in this host's Miadi checkout" without it | the same container, `hear` and `render` both exit 2 |
| H3 | Two of the three, `@miadi/ava8-measure` and `@miadi/songbird`, are on npm. With them, `hear` works with no checkout | the same container, exit 0, 2 MB |
| H4 | The third, `@miadi/jeremyai`, is not on npm (404). It is the only way Orpheus renders. Added by hand, `render` works | the same container, exit 0 |
| H5 | `@miadi/jeremyai` declares seven packages, and with them takes 51 MB. Its built code imports none of them. Two of its type files name `@miadi/ava8/server` | reading `dist/` and `src/` |
| H6 | With `miadi miadi-kit miadi-server miadi-music` installed, five things are absent: a `node` on the PATH, Claude Code, the launchers, the three packages, Tailscale | the second container, 299 s |
| H7 | `miadi-node` keeps its Node.js out of the PATH on purpose, with no npm. The plugin's hooks call `node`, the kit's servers start with `npx`, and the phone page installs its parts with `npm` | the container; `hooks.json`, `.mcp.json`, `ensure.sh` |
| H8 | tide opens Orpheus by typing `orpheuscompanionyolo`, an alias of jgwill/Miadi `scripts/fn_miadi.sh`, over `claudeyolo` of jgwill/binscripts. No package has either | the container: "not found" |
| H9 | That launcher always names a memory configuration file (`.mcp.honcho.json`). Claude Code refuses to start when the file is absent | `claude --mcp-config <absent file>` |
| H10 | `miadi-music check` ends with "This host can render, measure and score to picture" on a host where Orpheus can do neither | the first container |
| H11 | `miadi-server` 0.2.0 carries the app as built on November 9. Orpheus has had a voice since December 16. The package has no voice engine | the package's file list; jgwill/Miadi `2eab1dbe` |
| H12 | A conversation about a composition opens no ceremony, asks Miadi nothing, and its seat is planned with no wheel answering | `phone-capture/conversations.mjs`; `tide companion open --conversation` with an address where nothing answers |
| H13 | The page's service sends the sound of a recording to Groq, which writes its words and their English. What `music.mjs hear` does stays on the host. The skill said that recordings stay on the host, and was corrected on December 24 | `@miadi/capture-service` `transcription.ts`; orpheus-companion 0.1.8 |
| H14 | Orpheus's own voice is one of Microsoft's, reached with `edge_tts`. That service refuses version 7.2.8 (HTTP 403) and accepts 7.4.2. While it refused, the app spoke with Piper on the host, which had one voice for each language, so Orpheus and Mia were heard with the same voice. Since jgwill/Miadi#1411 each persona has its own again, and a persona can name a voice of the host's, spoken first | `edge_tts` run by hand at both versions; `tts-generate.py`; `ffprobe` on fifty replies |
| H15 | Every recording of the page is sent for its words. A companion wakes only on a recording that has its words in English. One kind of recording is already kept apart: a label for a drawing, with a `purpose`, wakes no one, and is sent for its words all the same | `phone-capture/server.mjs`; `mia-listen.mjs` |
| H16 | A recording leaves the host in two more ways. The host's data is archived each day, recordings included, and one archive a week goes to a storage service outside. The same data is mirrored to a second computer. Git carries almost none: `.m4a`, `.wav` and `.flac` are ignored, and `.sf2` and `.mp3` are not | the archive's own list of files; `miadi-data-backup.sh`; `miadi-host-carry.py`; `git check-ignore` |
| H17 | `render` plays one SoundFont, the one the host names. A piece made on December 24 needed two: the general instruments, and one made for the piece. It was rendered outside `music.mjs` | `music.mjs`; `@miadi/jeremyai` `toolchain.ts` |

The whole table, with each version, is kept with Episode 587 (miadi-chronicle://587).

## O1. What kind of agent Orpheus is, and who can open it

Orpheus has no account on a host. It is **a client agent hosted by a server agent** (D3 of
[`03-specify-agent-kinds.md`](../server-and-client-agents/03-specify-agent-kinds.md)). So a host prepares no account named
Orpheus. It chooses **one account that already exists**, whose agent answers for what runs in it. On gaia that is Mia's.
On another host it is the account of the server agent there.

Everything in this specification that belongs to an account belongs to that one: Claude Code's sign-in, the launcher,
tide's mode, the phone service, Orpheus's token.

| who | can open Orpheus | by |
|---|---|---|
| a person who reaches the phone page | yes, a conversation of their own, about a composition or in an episode | starting it on the page. The first recording starts the seat |
| a person signed in to Miadi who may write there, or who arrives over the host's own network | yes, in a ceremony whose circle they can read | the opener of the ceremony, circle and cockpit pages |
| the account that holds the seats | yes | `tide companion open --seat orpheus --conversation <folder>` |
| an agent working in a factory seat with no writing right | no | |

The phone page has no sign-in. Whoever reaches its address can talk with every companion the host has. The address must
stay on a private network until the page knows who speaks.

## O2. Four levels, each one usable

A host does not need everything to be useful. The check names the level a host has reached.

| level | what a person can do | what it needs |
|---|---|---|
| L1 | Hear a recording and render a score, from a terminal | the programs, the three packages, `node` |
| L2 | **Record on a phone about a composition, and read Orpheus's answer** | L1, Claude Code signed in, the launcher, tide, the phone page, an https address, the transcription key |
| L3 | Hear the answer spoken, and hold the conversation in an episode | L2, the Miadi app with an account's token, the voice engine, the wheel |
| L4 | See Orpheus take part under its own name | L3, `MIADI_ORPHEUS_PERSON`, Orpheus's own token, a seat in the circle |

L2 is the first answered recording. It is chosen over an episode because it needs neither the app nor the wheel (H12).

## O3. The steps, in order

"Today" is what a person does now. "With G1 to G9" is the same step after the changes of O4.

| step | what | today | with G1 to G9 | done when |
|---|---|---|---|---|
| P1 | the packages | add the apt repository, `apt install miadi miadi-kit miadi-music` | the same, and `miadi-music-orpheus` | `miadi-music check` exits 0 |
| P2 | Node.js 24 with npm, on the PATH of the account | by hand | by hand. `miadi-config check` names it when absent | `node --version`, `npm --version` |
| P3 | Claude Code, signed in, opened once by the person | by hand | the same, named by the check | `claude auth status` |
| P4 | Tailscale, signed in, and `MIADI_TAILSCALE_OPERATOR` set to the account | by hand | the same, named by the check | `tailscale status` |
| P5 | the host's values, the folders of the episodes and of the studio, and the account's person | `miadi-config onboard`, and the two folders by hand | the same | `miadi-config check` |
| P6 | the code Orpheus hears and renders with | clone jgwill/Miadi, `pnpm install`, build the three packages | nothing: P1 brought it | `music.mjs hear` on a recording, exit 0 |
| P7 | the plugins and the launcher | clone this kit and jgwill/binscripts, load `fn_miadi.sh` in the shell, write the memory configuration | `miadi-kit install --seat claude-orpheus` | `bash -ic 'type orpheuscompanionyolo'` |
| P8 | tide may open a seat | `tide init`, then `mode: controller` in the account's `config.yml`, by the person | the same, named by the check | `tide companion open … --seat orpheus` shows a plan |
| P9 | the phone page as a service, with the transcription key | `ensure.sh --install-unit` | done by P7, which asks for the key's file | `systemctl --user is-active miadi-phone-capture` |
| **P10** | **the first recording** | open the page, choose a composition, start with Orpheus, record a phrase | the same | the answer is on the page, and names what was heard |
| P11 | the app and the voice | a built checkout, `edge_tts` and `piper-tts` by pip, one voice file for each language | `apt install miadi-server`, `miadi-server init` | `miadi-server check`, then a reply is heard |
| P12 | the wheel and the episodes | `MIADI_CHRONICLE_MW_URL`, a copy of the chronicle | the same | a conversation starts in an episode |
| P13 | Orpheus's own name | see O6 | the same | its participation is in the ceremony |

- **P10 needs one composition to exist**: a folder `<shelf>/<slug>` in the studio with its `composition.json`. An empty
  host has none. `miadi-music first-composition` makes one (G4), and the check names that command when the studio is empty.
- **P3 and P8 are a person's acts.** A sign-in takes a licence, and controller mode lets tide start an agent that acts
  without asking. No package does either.
- **Not walked yet.** P1, and the hearing and rendering of P6, were run on an empty machine. The other steps are read from
  the code and from gaia, where they are already done. The first host that follows the list corrects it.

## O4. What each package gains, and in which order

Each row can be shipped alone, and each one removes a line from what a person does by hand.

| order | change | where | what it takes | needs |
|---|---|---|---|---|
| G1 | `@miadi/jeremyai` declares only what it imports, and is published. `@miadi/ava8` stays for its types, as an optional peer | jgwill/Miadi `packages/jeremyai` | a manifest, a build, its tests, an npm publish | nothing |
| G2 | `music.mjs` looks for each package in `MIADI_SRC`, then in `/usr/lib/miadi-music-orpheus`. Its message names the package to install | `claude/orpheus-companion` | one function and a test for each place | nothing |
| G3 | A new package **`miadi-music-orpheus`** carries the three npm packages at exact versions, installed as `miadi-chronicle-client` installs its own. It depends on `miadi-music-render` | `packages/miadi/deb` | a control file, a list of versions, a test in an empty Ubuntu | G1, G2 |
| G4 | `miadi-music check orpheus` (O5), and `miadi-music first-composition` for a studio that has none (P10) | `miadi-music` | two commands and their tests | G2 |
| G5 | A seat file `claude-orpheus`, and a launcher `orpheuscompanionyolo` installed as a command. It names the memory configuration only when the file exists | `miadi-kit` | `install --seat` accepts a Claude seat (O5 of [`10-specify-how-a-session-starts.md`](../server-and-client-agents/10-specify-how-a-session-starts.md)) | nothing |
| G6 | The phone page reads its keys from a file the host names, with no path of one host as its default, and `miadi-kit` installs its service | `claude/mia-episode-companion/phone-capture`, `miadi-config`, `miadi-kit` | one setting declared, one default removed | G5 |
| G7 | `miadi-config` declares `MIADI_ORPHEUS_PERSON`. Its check names a missing `node`, `claude` and `tailscale` | `miadi-config` | three lines of the check, one setting | nothing |
| G8 | `miadi-server` carries an app that knows Orpheus's voice, and a voice engine: `edge_tts` 7.4.2 or later, and Piper with its voices for when the service refuses (H14) | `miadi-server`, jgwill/miadi-orchestration-kit#142 | a new build, and a Python environment as `miadi-music-measure` has | nothing |
| G9, **done** 2026-12-24 | The skill, the README and the page say where a recording goes (H13) | orpheus-companion 0.1.8, mia-episode-companion 0.6.72 | | |
| G10 | `render` takes further SoundFonts, each played over the one before it, so an instrument made for one piece sits on top of the general ones. The answer names every SoundFont used | `@miadi/jeremyai`, `music.mjs` | one more option in each, and a test that hears both instruments. fluidsynth already accepts several files | G1 |
| G11 | A recording can be marked **sound only** (O9) | `phone-capture`, `mia-listen`, the archive of the host | O9 | nothing |

**Why a new package and not `miadi-music`.** An album host uses `miadi-music` with no companion. The three packages need
`node`, which that host may not have. `miadi-music` names `miadi-music-orpheus` in its Suggests.

**Why the plugin is not copied into a package.** `miadi-kit` already keeps the kit's plugins current, and Orpheus's plugin
links to folders of Mia's. The kit's clone holds both. A second copy would age.

**What does not change.** Orpheus uses nothing from `miadi-music-measure`, abcm2ps or ImageMagick today. They stay for the
album and film tools.

## O5. A host says what it has: `miadi-music check orpheus`

It is run by the account that will hold the seats. It prints one line for each thing, in the form `miadi-music check`
already uses, grouped by level.

```
ok       L1  hear        a made-up phrase of 4 notes was heard as A3 C4 E4 A4
MISSING  L1  render      apt install miadi-music-orpheus: Orpheus cannot give a sound back
ok       L2  claude      signed in
MISSING  L2  words       no transcription key: a recording is kept and never wakes Orpheus
later    L4  name        MIADI_ORPHEUS_PERSON is not set: Orpheus answers, and takes part under no name

This host is at level 0. Install miadi-music-orpheus to reach level 1.
```

- **It tries, it does not only look.** For L1 it makes a short phrase itself, passes it through `music.mjs hear`, renders
  four notes with `music.mjs render`, and compares both with what it made. A program that is present and broken is found.
  On gaia, `hear` took 3 seconds.
- **It says what stops working**, then the command that brings the thing.
- **It never prints a key or a token.** It says present or absent.
- **It sends nothing outside, and starts no seat.** The transcription key is said to be present, and is not tried.
  `--live` tries it, with the made-up phrase.
- **It changes nothing.** What it makes for its own trial it puts in a temporary folder and removes.
- **Exit 0** when L2 is reached, 1 when something of L1 or L2 is missing. `--level <n>` asks for another level. L3 and L4
  are written "later" until then.

`miadi-music check` alone stays as it is, and its last line gains: "For Orpheus: `miadi-music check orpheus`."

## O6. Orpheus's own name on a host

W10 of 05 built this. A host needs four acts for it, each by a person, in this order:

1. Someone who answers for Orpheus defines it as an agent in Miadi, on their page of agents. They say whom it comes from
   and whom it serves.
2. The host's keeper sets the node it received: `sudo miadi-config set MIADI_ORPHEUS_PERSON <node id>`.
3. The same person issues Orpheus's own token. It is kept in the account of O1, in `~/.miadi/companion/orpheus.token`,
   readable by that account alone. The launcher gives it to the seat, and to nothing else.
4. A facilitator gives Orpheus a seat in each circle where it speaks.

Orpheus is one agent on several hosts, so act 1 happens once. Acts 2 and 3 happen on each host, and each host has its own
token, so one can be withdrawn without the others. Without these acts Orpheus answers as it does today, and its replies are
kept in the conversation's folder.

## O7. The place of jamai-core

`jamai` is Jerry's library for writing, hearing and publishing music from ABC. Its authors publish it from their own apt
repository, at 0.5.0. In the second container it installed beside `miadi-music` with no conflict, and `jamai doctor` said
its render chain is whole.

Orpheus calls nothing of it today. What it would bring that Orpheus lacks is hearing **more than one voice**: separating
a voice from its accompaniment, the words of a song, the notes of one line under others. `music.mjs hear` follows one
voice alone.

- **A host installs it from its authors' repository.** `miadi-music-orpheus` names it in its Suggests. The kit neither
  copies it nor packages it again, and a host does not need the fork miadisabelle/jamai-core, which has no commit of its own.
- **Orpheus reaches it through its own server, `jamai-mcp`,** as the kin file already says.
- **Its long work is a job** (W8 of 05), not something a conversation waits for. Separation took 6 min 47 s for 140 s of
  sound.
- **Its check stays its own.** `miadi-music check orpheus` says whether `jamai` is there, and sends the reader to `jamai doctor`.

Two tools now do the same work twice: rendering ABC to sound, and writing `composition.json`. Which one is kept is settled
with Jerry and Sugi before Orpheus depends on `jamai`.

## O8. The words of a recording, written on the host (planned)

Today the words are written by a service outside (H13). Guillaume accepts that for now, and agrees to plan it with Jerry's
library, on our own computers (Episode 587, December 24). This is the plan. This specification switches nothing.

**The tool exists.** `jamai-paroles.py` writes the words of a recording with faster-whisper, with no network once its model
is on the disk. Measured on gaia (6 cores, no graphics card), in a container with no network, on 43 s of invented French and
47 s of invented English spoken by Piper:

| model | on the disk | memory | English: processor time for one minute of sound | wrong | French: the same | wrong |
|---|---|---|---|---|---|---|
| small | 0.5 GB | 0.8 GB | 114 s | 0 of 147 words | 133 s | 4 of 143 |
| medium | 1.5 GB | 2.1 GB | 301 s | 0 of 147 | 371 s | 4 of 143 |
| large-v3, the library's default | 2.9 GB | 3.5 GB | 643 s | 0 of 86 | 800 s | 3 of 79 |

- Processor time is the fair measure: the machine was busy, and the elapsed time followed its load. Each run loads its
  model, which a job that keeps it in memory does once. large-v3 was measured on the first 24 s and 28 s only.
- **On this machine the default model is slower than the recording**, even with every processor given to it: 800 s of
  processor time on six processors is more than two minutes for one minute of sound. The small one fits.
- **The larger models were not more accurate here, and the words of music are where they fail.** In French, medium and
  large-v3 wrote the key "la mineur" as "lamineur". The small one wrote the key right, and the note "la" as "là". The
  English that large-v3 made of the French said "in the minor". So Orpheus takes notes and keys from the sound
  (`music.mjs hear`), not from the words. The tool accepts words to expect (`--invite`), not tried.
- The English of the 24 s of French took 243 s of processor time more.
- "Wrong" counts words, and takes a number written in digits as right. **A synthetic voice is clear.** A person walking outside, singing, or speaking
  two languages in one sentence was not tried, and will give more errors. The service outside uses large-v3.
- A new install of the library fails until `av` is held at 16.1.0. Its authors are told in the questions prepared for them.

**What it would take:**

| code | step | where |
|---|---|---|
| K1 | A second `Transcriber` beside Groq's. The interface exists: a file in, the words and their English out. It runs the library's tool, and is chosen by one setting of the host. Groq stays the default | `@miadi/capture-service`, jgwill/Miadi |
| K2 | The English. A companion wakes on it, and the library's tool writes the original language only. Either the tool gains it, from the same model in a second pass, or the seat reads the original words. For French, the second pass adds three quarters of the time | the library, or `mia-listen` |
| K3 | One transcription at a time on a host, as a job (W8 of 05), at a low priority, with the model kept in memory between two recordings. The page says that the words are being written. The present limit of 120 s for a call is too short | `phone-capture` |
| K4 | `miadi-music check orpheus` accepts either way for "words", and says which one the host uses | `miadi-music` |
| K5 | A trial with real recordings, each chosen by the person who made it, against the words they say are right. The person decides from it which model is enough | Episode 587 |

It comes after G4, and after Jerry and Sugi have answered. With it, L2 needs no key and no outside service for the words.

**The voices** go outside as well: the text of a reply goes to Microsoft's service, except Mia's, which is spoken on the host
(H14). To speak on the host in a voice of Orpheus's own takes one Piper voice for each language, about 60 MB each, and one
line in `persona_to_local_voice`. Nothing more is planned here.

## O9. A recording that is sound only

A person can decide that a recording stays on the host. Its words are then written by no service, and Orpheus hears it by
measuring it (`music.mjs hear`). It is for a sound, a melody or a voice that its author does not want outside. The words and
the voices that go outside today stay accepted for every other recording.

**What the person does.** Before they record, one choice beside the Record button: "Sound only. It stays on this computer."
It is said again on the recording afterwards. A composition can hold the choice as its standing rule, and then each recording
about it starts with the choice made.

**What holds, from the first second:**

| code | rule | where |
|---|---|---|
| B1 | The mark arrives **with** the recording, never after it. A mark set once the words were asked for would be untrue | the page, `phone-capture` |
| B2 | No transcriber outside is called: not at the arrival, not by the page's Retry, and not by the service's own later tries, which today repeat a transcription that is missing | `phone-capture` |
| B3 | The recording's file says so (`words: none, by the person's choice`), so it is not read as a failure | `capture.json` |
| B4 | The listener wakes Orpheus on it without English words, and says that there are none. Orpheus answers from the sound, and says when it needs a word from the person. It asks for no second recording | `mia-listen`, the skill |
| B5 | It is left out of the archive that goes outside, and saved in the one that stays (H16). The backup keeps a list of such folders, `MIADI_BACKUP_HOUSE` (jgwill/Miadi#1412). A recording marked sound only is stored in one folder on that list, and the take's folder holds a link to it: an archive then carries the link and not the sound. The mirror to a second computer is asked of the person: it may be a computer of theirs | `phone-capture`, and `miadi-data-backup.sh` in jgwill/Miadi |
| B6 | What is made **from** it follows it: an instrument cut from the recording, a copy, a rendering that lets it be heard. Notes and scores do not, unless the person says so | the skill, `.gitignore` |
| B7 | Once O8 is built, the host may write its words itself, if the person agrees. Nothing goes outside for it | O8 |

**It is reached when** a recording marked sound only is answered by Orpheus with its notes, the host has made no request with
it to any address outside, and the next archive that leaves the host does not list it. The first two are tested with a service
that counts what it receives. The third is read from the archive's own list.

A recording made before this exists cannot be marked: its sound was sent for its words when it arrived, and the archives that
already left hold it.

## The scenario, drawn

[`orpheus-on-a-host.sqdf.json`](./orpheus-on-a-host.sqdf.json) follows one person from P1 to P10 as it will be with G1 to
G9: the packages, the sign-ins, the seat, the check that finds one thing missing, and the first recording answered.

## Advancing from here

1. G1 and G2, then G3: a host without a checkout hears and renders.
2. G4: the host says so itself.
3. G5, G6 and G7: P7 and P9 become one command.
4. One person follows O3 on an empty machine and corrects it.
5. G8, for the voice.
6. G11, the recording that is sound only. It needs none of the others, and G10 goes with G1.
7. O8, K1 to K5: the words written on the host. It waits for the answers of Jerry and Sugi.

## Not known yet

- Whether the phone page and tide open a first seat with no help on an account that has never run Claude Code. A first run
  asks the person questions, and P3 supposes that opening it once answers them all.
- Whether the phone page serves a host whose episodes folder is empty. It does nothing when `MIADI_CHRONICLE_ROOT` is not set.
- Which account holds Orpheus on a host that has no server agent yet.
- What Jerry and Sugi want Orpheus to use of `jamai`, and in which order.
- How many words the library gets wrong on a person's recording, in French, in English, and when both are mixed (O8, K5).
