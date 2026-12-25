# 06 Source ledger

> What this folder drew on, what each source supports, and how far it is trusted. All readings are of 2026-12-24. This repository was read at `c83e86c`.

**Confidence.** *High*: read or measured directly for this work. *Medium*: read through one step, or measured once. *Low*: relayed and not checked.

## Sources

| | source | supports | confidence |
|---|---|---|---|
| S1 | `llms-rise-framework.txt`, version 2.5.1 | the phases and the files | high |
| S2 | `claude/miadi-film/` and its skill `store-the-checked-version` | what the plugin does, how a checked version is stored | high |
| S3 | jgwill/miadi-orchestration-kit#255 | a film's workspace and its record | medium: designed, and its branch was not in service |
| S4 | `claude/orpheus-companion/music/music.mjs`, jgwill/miadi-orchestration-kit#301 | rendering a score, hearing a recording | high: used for the film |
| S5 | `@miadi/voice-mcp` 0.5.1 | the narration and its records | high: used for the film |
| S6 | jgwill/Miadi#1218, jgwill/Miadi#1396 | one address for a film, private recordings refused | high for what the texts say. The first film was not stored |
| S7 | jgwill/Miadi `rispecs/film-companion/SPEC.md` (jgwill/Miadi#1339), [`../film-companion-toolchain/`](../film-companion-toolchain/) (jgwill/miadi-orchestration-kit#264) | the rules K1 to K5 | high. Specified, not built |
| S8 | `claude/mia-episode-companion/phone-capture/server.mjs` | what a card on the phone page opens, and under which policy | high |
| S9 | Episode 587 (miadi-chronicle://587), `film-of-the-day/261224/`: the story, the scripts, `progress.md`, the trial ledgers | everything measured below | high. Private to the episode |

## Observations

| | seen | what became of it |
|---|---|---|
| OB1 | 30 changes were merged from December 23, 15:00 to December 24, 19:17. Nine changed something for a person | the first condition of a day worth a film |
| OB2 | The missions of those hours were not planned around one question, and one question held most of what they changed | the story is looked for, before the film |
| OB3 | Of the pictures taken in the day's trials, some carried a code to scan made on a real host. They were left out. The codes that were kept were read by a program and held an invented address | someone looks at each picture |
| OB4 | A sentence of the last scene was not true. It was found when it was checked against the change, after the voice had been made | each sentence is checked before it is said |
| OB5 | Scenes counted in whole bars (2.25 seconds) let the voice, the music and the picture be corrected apart | one timetable |
| OB6 | The music tool heard ten sounds in a melody of nine | shown in the film as it is |
| OB7 | 2,754 images, about half of them drawn again because something had moved. A scene took 6 to 7 minutes near a load of 30 on 6 processors | drawing scene by scene |
| OB8 | The phone page opens an HTML file from a card, in a sandbox, and no video. Letters named by a style sheet are refused there, and load when the page gives them as bytes | the page holds the film |
| OB9 | A second reader found three faults that break the page on a phone: the film out of sight while it speaks, pictures taken for real controls, a link that leads nowhere from a card. The maker's own checks had passed | the second reader is a step |
| OB10 | Version 0.1.0 on twelve days (December 8 to 24): `film` never, `page_alone` six times, `nothing` five times, `ask_first` once. `one_question` gave 0.19 to December 24 | the model reads the story |
| OB11 | Version 0.2.0 on six cases, in the table below. Replayed through 0.2.1, five answers are the same and the false story is sent back | 0.2.1 |
| OB12 | At the end of that evening the account's five-hour window was at 83 percent. Other sessions share it | a film is not begun with little left |

### The six cases of OB11

| day and story | person_sees | story_holds | story_true | can_be_shown | 0.2.1 answers |
|---|---|---|---|---|---|
| December 24, the film's story | 0.92 | 0.82 | 0.83 | 0.73 | `film` |
| December 22, a story written from its changes | 0.95 | 0.80 | 0.94 | 0.83 | `film` |
| December 14, a story written from its changes | 0.69 | 0.76 | 0.80 | 0.78 | `nothing` |
| December 10, no question found | 0.60 | 0.01 | 0.69 | 0.16 | `nothing` |
| December 24, a list of unrelated changes | 0.85 | 0.35 | 0.96 | 0.54 | `page_alone` |
| December 24, a story with three false lines | 0.91 | 0.38 | 0.09 | 0.54 | `story_again` |

**What these runs do not show.** One agent made the film, wrote the stories and wrote the questions. Each case was asked once. The film's own question stood as an example in the first draft of the model and was taken out before the first run. No person has ruled.
