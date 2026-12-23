# 10 Specify: how a session starts

Every way to start an agent's session on a host of the factory, what each loads, which ones are the same under two names, and which to keep. jgwill/Miadi#1267. Asked by Guillaume in take 261223064151 of Episode 587 (miadi-chronicle://587). **The last section proposes. Nothing was removed or renamed.**

The drawing is [`how-a-session-starts.sqdf.json`](./how-a-session-starts.sqdf.json). What each launcher is for, as data a program reads, is [`teams/launches.json`](../../teams/launches.json). Read on 2026-12-23 in `scripts/fn_miadi.sh` and `packages/chronicle-tui` of jgwill/Miadi at `4d11fcaf`, in `/opt/binscripts/scripts/fn_llm.sh`, and in the commands' own help.

## The ways

All of them end at one line: `claude`, with the plugins a launcher names.

| | way | who uses it | launcher it runs | what it adds |
|---|---|---|---|---|
| W1 | an alias typed in a terminal | a person at a terminal | the alias | nothing: no team, no tmux session of its own |
| W2 | `mct new <team> <session>`, and `mctgo` over it | a person or an agent that opens another session | `$MIADI_TEAM_LAUNCH`, `miadia2` by default, or `--launch` | a tmux session, its team, its name, a first prompt. `mctgo` also gives Remote Control and stays detached |
| W3 | the cockpit's form, `POST /api/tide/teams/sessions` | a person on the site or a phone | one the host offers | the plan of `mct new` shown first, and started only when it is still that plan |
| W4 | `miadi-run start` | an agent that starts a mission from a kept prompt | through `mct new` | a version of the prompt, its trace, the episode, and who authorized it |
| W5 | `tide companion open` | a companion's seat in an episode, and the site's companion page | `miacompanionyolo` or `orpheuscompanionyolo` | the episode, its ceremony, and the listening |
| W6 | `tide agents open`, `resume`, `restore`, `return` | a session that ran before | the one it had | `--resume` and its name |

A session started with `claude` alone loads what the account has installed, and none of the tools of the server plugin (F16 in [09](./09-specify-each-act-has-a-door.md)).

## The launchers

| launcher | loads | also named |
|---|---|---|
| `claudeyolochronicle` | the server plugin: the chronicle's tools and skills | `claudeyolochroniclemiette`, which adds nothing |
| `miadia2` | the server plugin, the drawings, the witness, Mia and Ava as companions, the Deep Diver, the operator desk | `miadicp2`, `miadiclaudeallplugins2`, `miadia`, `miadicp`, `miadiclaudeallplugins` |
| `claudeyolochroniclehoncho` | the server plugin and Honcho memory | `claudemietteinsight`, for a seat whose plugin is installed in the account |
| `miacompanionyolo` | the server plugin, Honcho, Mia's companion | `claudeyolochroniclehonchomiacompanion`, the name its sessions are recorded under |
| `orpheuscompanionyolo` | the server plugin, Honcho, Orpheus's companion | |
| `claudeyolochroniclemiacompanion` | the server plugin and Mia's companion | |
| `claudeyolomiacompanion` | Mia's companion alone | |
| `miaclaudeyolo` | Mia's seat configuration, Honcho, the server plugin, the drawings | not in `teams/launches.json`. A comment beside it says not to use it |
| `claudeyoloep103` | two tool servers and one episode's folder, from before the plugin | not in `teams/launches.json` |
| `claudeissue` | what the account has, and one GitHub issue for the session | not in `teams/launches.json` |

Over `mct new`: `mctgo` (detached, Remote Control), `mctgocodemode` (`mctgocm`, `mctcode`: `mctgo --code`), `mctsh` (a shell alone), `mctshcodemode` (`mctshcm`), `mctdraft` (the line typed and not sent), `mctdraftcodemode` (`mctdraftcm`, `mctcodedraft`).

## What was measured

The 163 sessions of the 14 days to 2026-12-23 that did at least one act on the factory, by the launcher their record names:

| recorded launcher | sessions |
|---|---|
| none said | 61 |
| `claudeissue` | 39 |
| `claudeyolochronicle` | 25 |
| `claudeyolochroniclehonchomiacompanion` | 19 |
| none, a Codex session | 13 |
| `orpheuscompanionyolo` | 4 |
| `claudeyolo` | 2 |

- **F18. The recorded launcher is often not the one that ran.** 33 of the 39 sessions recorded as `claudeissue` ran with the team's plugins, which `claudeissue` does not load, and 22 of the 25 recorded as `claudeyolochronicle` did too. Two causes are in the code. `miadia2` sets no name of its own, so its sessions say `claudeyolochronicle`. And every alias keeps a name already set, `${MIADI_LAUNCH_ALIAS:-…}`, so a session can say the name of the terminal that opened it. tide is not misled when it brings a session back, because it compares the plugins on the command line. A person who reads the record is.
- **F19. Six names start the same team session**, and nobody can tell from the name that `miadia` and `miadia2` are one.
- **F20. No package installs the launchers.** They are in `scripts/fn_miadi.sh` of a checkout of jgwill/Miadi, which the shell files of `/opt/binscripts` load, so a host set up with apt alone has none. `miadi-config onboard` installs one plugin (F16), and `miadi-kit install --seat` knows a Codex seat and no Claude one.

## Proposed: what to keep

| | proposal | why |
|---|---|---|
| O1 | Keep five launchers: `claudeyolochronicle` for one mission, `miadia2` for a team, `miacompanionyolo`, `orpheuscompanionyolo`, and `claudeyolochroniclehoncho` as what the companions are built on | each loads something the others do not, and four of them are what `mct`, tide and the skills already call |
| O2 | Give `miadia2` a name that says what it is, `claudeteam`, and keep `miadia2` as its second name. Retire `miadia`, `miadicp`, `miadicp2`, `miadiclaudeallplugins`, `miadiclaudeallplugins2` | F19 |
| O3 | Retire `claudeyolochroniclemiette`, `claudeyoloep103` and `miaclaudeyolo` | the first adds nothing, the second names one episode of June, the third is marked as not to be used, and no session of the measure is recorded under any of them |
| O4 | Make each launcher write its own name, whatever the terminal had | F18. Without it, no count of launchers can be trusted, including the one above |
| O5 | Add a Claude seat to `miadi-kit install --seat`, with the server plugin, and offer it in `miadi-config onboard` | F16 and F20. A session started with `claude` alone would then have the doors |

O4 comes first, because it lets O2 and O3 be decided on two weeks of true records. O5 changes the most for a new machine.

`mctgo` stays the one way to open another session from a session. `miadi-run start` stays the one way when the prompt is kept. The Code Mode names can stay: each is a short name of a flag, and their help says so.
