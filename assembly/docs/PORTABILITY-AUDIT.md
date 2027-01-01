# What was personal in the core, and where it went

Date: 2026-12-29. Base: `3ba3bb11`, the head of jgwill/miadi-orchestration-kit#406 before this work.

The rule applied: **the core holds what any Assembly needs. A person's folders, devices, services, habits and permissions are added to it, and never the other way.**

One search, over `agents bin shell skills teams config.example npm systemd` (and the new `lib integrations onboarding`):

```bash
grep -rnE '/home/[a-z]|Jerry|G[eé]rico[^1]|Sugi|[Bb]erceuse|salix/repos|gmusicassembly\.com|compositions-jamai|Recordings-jamai|\.agents/briefs|[Tt]ilia|127\.0\.0\.1:87|eury|r2-media|iPad|Google Home'
```

| | lines | files |
|---|---|---|
| at `3ba3bb11` | 164 | 17 |
| now | 57 | 2: `bin/asgo-studio` (55), `bin/asgo-trace` (2) |

## Agents

| at `3ba3bb11` | effect on another computer | now |
|---|---|---|
| A3 opens with `http://127.0.0.1:8772/mcp` and a token in its header | no token: `asgo A3` does not start | `integrations/emotion-render.md`, added when the address and the token are there. Without them A3 writes, and asks which voice server, voice and permission there are before it speaks |
| A3 names two cloned voices, `lead-en` and `lead-fr` | a voice nobody there has | `ASSEMBLY_EMOTION_RENDER_VOICES`. Empty: A3 asks before the first render |
| A1 opens with `~/salix/repos/jamai-core/mcp/jamai-mcp` and Suno, and names `~/compositions-jamai`, `~/Recordings-jamai`, a watch and its log, a GPU rule, a closing brief for Nyro | two tool servers that fail, folders that do not exist | `integrations/jamai-core.md`, `integrations/suno.md`; the habits in `profiles/gmusic/agents/jamai.md` |
| A6 works in an episode of the Chronicle or in `~/studio-berceuse`, leads two sessions, listens to Tilia, needs an environment fix of one account's Kdenlive | A6 has no place to work | the core keeps the turn: one change, a new version, a check, a showing, kept on the lead's word, in the workspace the person chose. The plugin's commands are `integrations/miadi-film.md`, and `integrations/miadi-film-workspace.md` for `film.py`, which A6's text named on every host and no released plugin has. The Berceuse, the two sessions, Tilia and the Kdenlive fix are `profiles/gmusic/agents/populus.md` |
| **A6 publishes a finished film without asking**, by one person's standing word | that permission reached every installer | not in the repository. `~/.config/assembly/permissions/`, on that person's host |
| A1 publishes each composed melody | the same | the same |
| A7 speaks on Google Home speakers and shows on a television and an iPad; the public page needs no other word | seats told of devices nobody has, and a public page allowed | the devices come from the table's `appareils`; none named, none mentioned. The public page is a permission (`studio.<topic>.md`) |
| every agent sends its questions to Sugi by email from eury | a command and a person that are not there | `integrations/email-notify.md`, with the messenger's name from the config. Without an address, the questions stay in the session |

`gmusic-routine` was never in this repository: it is the A3 folder in the maintainer's own table. The A3 core now says it needs no project to begin.

## Programs and templates

| at `3ba3bb11` | now |
|---|---|
| the example table gives A5 `~` and A6 `~/studio-berceuse` | `~/assembly/archive`, `~/assembly/film`, and `--root`, `--workspace` or the first launch to choose |
| a missing folder: `mct` stops, with its own message | the launcher asks at a terminal (create, another folder, stop), else exit 4 |
| `config.example` holds `Your-Name`, `/path/to/studio-root` and a made-up address, which agents and emails then used | empty values. The old placeholders are read as empty |
| `assembly-install` wrote no config: a new home had to copy the template and edit it | it writes the config, from the options, the questions or what the computer says |
| `asgo-studio` holds the messenger's name, the public page's rule and Tilia's step | the messenger from the config, the permission from its file, Tilia's step only where `tilia-fils` or its list exists |
| `asgo-studio` types a request in a seat's pane when `tide` is absent, whatever runs there | never into a shell |
| `route-a-turn` starts sessions under the `relay` rule of the table, whoever wrote it | only when the rule's `by` is this host's lead |
| `asgo-notify`, `email-notify`, the two skills name Sugi and Gérico | the names of the config, or "the messenger" and "the lead" |
| `asgox` has no `--dry-run`: the word opened a real thread | it has one |
| `mct` waits 90 s for a Miadi session hook before the first message | 5 s where there is no such hook |

## What still carries a name

- `bin/asgo-studio`: the code for Tilia and for an iPad. It runs only on a host that has them.
- `bin/asgo-trace`: it looks for a session's report in `~/.agents/briefs/<session>/` and in the seat's folder. It only reads, and says what it did not find.
- `bin/route-a-turn` and `decisions/`: the decision model's questions name Gérico, whose turns it was measured on. The hook is optional, and `assembly-install` does not install it.
- `questions-reponses/`, `sugi/`, `docs/ASGO-FLOW.md`, `docs/launchers-vision.md`, `docs/handoffs/`, `TESTED.md`: one Assembly's service, records and history. None is in the npm package except `TESTED.md`.
- `profiles/gmusic/`: on purpose.
- The French of `asgo`, `asgox`, `asgoh` and `asgo-studio`.

`tests/test_profiles.sh` fails when a core agent, an integration, the onboarding prompt or an example names a person, a private path, an address or a device again.
