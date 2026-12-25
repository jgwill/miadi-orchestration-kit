# Film Companion toolchain — kin

> Speaks for [`SPEC.md`](./SPEC.md) and its parts 03, 04, 07 and 08. Written 2026-12-22 with the folder's first specification.

## Who I am, where I come from

The specification of the tools that turn a film companion's manifest into a Twee story, an HTML page and a receipt, the same from any host, for a person in Twine and for an agent without a screen. It comes from jgwill/miadi-orchestration-kit#257, whose feature is jgwill/Miadi#1309. Guillaume asked on 2026-12-22 that the design and the tool each have their specifications in their own place. The two pilots are the films of Episode 583 (miadi-chronicle://583) and Episode 596 (miadi-chronicle://596).

## My relatives

| Relative | How we are related | Where it lives | What it asks of us |
|---|---|---|---|
| The Film Companion, the other half of this work | walks beside | `rise://jgwill/Miadi/rispecs/film-companion/SPEC.md`, jgwill/Miadi#1309 | The meaning of the manifest and of checks C1 to C13 is stated there. We write their code and change neither. A rule of the format that would need a new field is asked there first. Each companion arrives with its receipt |
| jgwill/miadi-orchestration-kit#257 | came from | the issue and its comment of 2026-12-18 | Its deliverable is carried as AC5 to AC9. Its proposals P1 to P3 are H6, H8 and the doctor |
| The skills that make an episode's book | walks beside | `skills/miadi-chronicle-to-twine/`, `skills/miadi-chronicle-twine-style-signature/` in jgwill/miadi-orchestration-kit, jgwill/miadi-orchestration-kit#236 | Their books, their donor file and their Harlowe rules stay theirs. Each skill names the other in one line when ours exists |
| `passages` | walks beside | jgwill/Miadi `packages/passages/`, jgwill/Miadi#557 | We keep its discipline of source and page side by side. A companion is not a book of its library, and we add no command to it |
| Tweego, Chapbook, Twine and the Twine specifications | we rely on | github.com/tmedwards/tweego, github.com/klembot/chapbook, github.com/klembot/twinejs, github.com/iftechfoundation/twine-specs | Their notices travel with their files. No fork. What we find and fix is offered to them |
| The episode kit plugin, and the shared skills folder | we rely on | `claude/miadi-chronicle-episode-kit/`, `skills/` and `AGENTS.md` in jgwill/miadi-orchestration-kit | One copy of the skill under `skills/`, linked by the plugin for Claude Code and from `~/.agents/skills` for Codex, never copied |
| The apt packages | we rely on | `packages/miadi/deb/` in jgwill/miadi-orchestration-kit | Their build, their clean-container test and their publishing steps are used as they are |
| The Factory's submodules | we rely on | jgwill/Miadi `skills/miadi-submodules/SKILL.md`, `runtime/` | A pin of someone else's source follows its rule: `update = none`, a `.miadi-pin`, no commit of ours in it. Its table gains a row when the pin exists |
| The decision models | we rely on | `rise://jgwill/smcraft/rispecs/85-dmdf-decision-model.spec.md`, `skills/decision-models/` in jgwill/miadi-orchestration-kit | The renderer's choice keeps its ledger, and a contrary decision is written beside it |
| The RISE framework | came from | `rise://jgwill/llms-txt/llms-rise-framework.txt`, version 2.5.1 | The Return is run here when slice L3 is done |

## What others hold

| Held | By |
|---|---|
| The path of the editor's source in jgwill/Miadi, and whether it is taken (H5) | the maintainers of jgwill/Miadi |
| The names of the package, of the command and of the story format (H6), the renderer kept (H7), the story library of each host (H8), the licence of what is ours here (H9) | Guillaume |
| The first real host (H10) | the person who answers for that host |
| What a manifest means, the viewer, the relation of a film to its companion | the Film Companion family in jgwill/Miadi |
| The cue-sheet formats being drafted, and the film workspace of Episode 596 | their authors |

## Harmony

- **2026-12-22** Written from jgwill/miadi-orchestration-kit#257 with the Film Companion family, in one session (Episode 596, miadi-chronicle://596). Read at `6395078`. Nothing is built, installed or downloaded. Each family names the other from its first version.
- **2026-12-22, 18:45** Corrected by Guillaume, with the Film Companion family: v4 of the Episode 583 film was watched and validated by him on 2026-12-15. The order of work no longer waits for it.
- **2026-12-22, second reading** An agent that had written neither text read both families (Episode 587, miadi-chronicle://587). The receipt and the audience answer have a schema here, the manifest and the reader's form have theirs in the Film Companion family, and the two sides share one example. A change to one of these four files is made on both sides together. That family decides whether a build is accepted (RA1 to RA7) or offered (OF1 to OF4). We write what it compares.
- **2026-12-24** Guillaume asked that the kit itself carry the story format. The first renderer is now Miadi Companion (working name, H6): Chapbook's engine, unchanged, in a format of ours with our inserts and our look. We still fork nothing of Chapbook or Twine, and Chapbook's notice travels inside each story. The two studies that asked for it are of Episodes 120 and 39 (miadi-chronicle://120, miadi-chronicle://39). The Film Companion family changes no shape, and notes the receipt's new field.
- **2026-12-24, second reading of the format** An agent that had written neither text read both families again. What Chapbook does in the frame of the Film Companion family now decides how our inserts are written and how our script reaches the engine (04). Of Twine we rely on what its code does where its help says something else (03).
