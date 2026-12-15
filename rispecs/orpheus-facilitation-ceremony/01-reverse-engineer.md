# 1 · Reverse-engineer: what ran on eury, 2026-12-09 and 2026-12-10

Observed by the A4 seat `A4-orpheus-ceremony-spec-261210` (Nyro, iel) on eury, 2026-12-10, from code, registry lines, event files and reports. assembly-teams was read at Gerico1007/assembly-teams@f213dc2 (branch `1-ashe-manifest-foundation`). Each line names where it was seen. "Not verified" means the seat could not read or run it from eury.

## A. The launch: `asgo`

| code | observation | where |
|---|---|---|
| A1 | `asgo <team> <session> ["first message"]` resolves the team's agent and folder from the personal table, prefixes the name with the team (`asgo A4 x` opens `A4-x`), installs the team agent file, chooses a Claude session id before launch, and calls `mct new --remote -d --launch "claude --agent <agent>" --cwd <folder>` | Gerico1007/assembly-teams `shell/asgo.sh` lines 140-180 |
| A2 | Teams on eury: A1 JamAI `~/compositions-jamai`, A2 Salix `~/salix/repos/gmtermux`, A3 Aureon `~/salix/repos/gmusic-routine`, A4 Nyro `~/.agents/briefs`, A5 Synth `~` | `asgo --help`, `~/.bashrc` legacy copy |
| A3 | `mct` is `@miadi/chronicle-tui` 0.28.0, pinned. `mct new` pastes the first message once the agent is ready and opens Remote Control (`--remote`). It accepts `--env NAME=value` for the agent alone. It has no episode or ceremony flag | `package.json`, `mct new --help` |
| A4 | Twin launchers: `asco`/`asgox` (Codex thread, title `<team>X-<name>`), `ashe`/`asgoh` (Hermes seat, `<team>H-<name>`) | assembly-teams `README.md` |
| A5 | On 2026-12-09 at 23:26:46 to 23:27:22 four seats were launched around `~/studio-berceuse/README.md`: `A2-studio-archi-261209`, `A5-studio-companion-261209`, `A4-studio-film-room-261209`, `A1-studio-music-desk-261209` | `~/.miadi/session-registry.jsonl` |

## B. The announcement: `asgo-notify`

| code | observation | where |
|---|---|---|
| B1 | After a launch that exits 0, `asgo` runs `asgo-notify` in the background, fail-silent: one deduplicated line in `~/.miadi/session-registry.jsonl`, then one email to `ASSEMBLY_NOTIFY_TO` through msmtp, else the payload waits in `~/.miadi/asgo-outbox.jsonl` | `bin/asgo-notify` docstring and `main()` |
| B2 | Payload keys: `session`, `team`, `agent`, `cwd`, `host`, `started_at`, `launched_by`, `remote_name`, `source` (`asgo`, `asco`, `watcher`), `tool` (`claude`, `codex`, `hermes`), then `claude_session_id`, or `thread_id`, or `hermes_session_source` and `hermes_session_id`, and `test` when testing | `bin/asgo-notify` lines 255-280 |
| B3 | Subject `[asgo] <session>` (`[asco]`, `[ashe]` for the twins). Body: one human sentence, a blank line, the payload as indented JSON | `send_payload()` |
| B4 | Dedup key: `session:<name>` for Claude, `codex:<thread>`, `hermes:<source>` | `_dedup_key()` |
| B5 | **Defect.** When `tool` is `claude` and a session id is given, the script sets `remote_name` to `--thread-id`, which `asgo` never passes. All 20 Claude lines of the registry that carry a session id have `"remote_name": ""`, 7 of them from 2026-12-09 and 2026-12-10. Codex lines keep it | `bin/asgo-notify` line 272, registry |
| B6 | `asgo-watch` (systemd user timer, every minute) registers team sessions started some other way, with `source: watcher` | `systemctl --user list-units`, README |

## C. The facilitator: Sugi and the side chat

| code | observation | where |
|---|---|---|
| C1 | Sugi is Gérico's agent on the Muse platform. Her work threads are archived in the private repo Gerico1007/sugi, one folder `YYYY-MM-DD-<slug>` per thread: `verbatim.json`, `session.md`, `graph.json` | Gerico1007/sugi `README.md`, `sessions/README.md` |
| C2 | Sugi opens a Muse side chat to pilot an asgo seat and titles it with the agent's glyph and the session name: « 🌳 A2-tilia-muse-device-261207 ». The brief of that seat names Sugi its pilot | `~/.agents/briefs/A2-tilia-muse-device-261207/BRIEF.md`, retro report F4 |
| C3 | First messages of 14 seats begin with "Mission de Gérico, passée par Sugi" or close to it | `asgo-episodes-retro-261210/RAPPORT.md` F4 |
| C4 | Sugi reaches eury by SSH and acts there: rewrites the status label (`status.py`), reads seats, drives the desktop | Sugi archive 2026-12-08 `session.md`, `tilia-remote/README.md` |
| C5 | The Muse Linux Gadget SDK lets a program on a paired host post into a side chat: `musegadget send-user-msg --session-id <uuid> "<text>"`. "A new id starts one, and reusing it keeps later messages there." `--wait N` prints Muse's answer from that side chat only. `musegadget chat --session-id <id>` opens it in a terminal | muse-gadget-sdk `linux/README.md`, "Hack and extend it" |
| C6 | Not verified: how Sugi herself creates a side chat inside Muse, and whether a side chat she creates can carry an id chosen outside Muse | not readable from eury |
| C7 | Persona casting: in a side chat opened for a seat, the seat's persona speaks there, with its voice, embodiment and personality. Guillaume noted on 2026-12-10 at 11:13 that this is the act that casts a speaker in a Polyphonic Survey (Ava Eight), and that a side chat on Iggy's side is looking for the term. No Polyphonic Survey source was read on eury. The term belongs to Episode 593 (miadi-chronicle://593), the Polyphonic Survey and the protocol that makes it (Mia, 2026-12-10) | brief item 1, Gerico1007/sugi `sessions/2026-12-09-studio-film-room-episode-moment/session.md` §6 |
| C8 | The side chat « ♠️ A4-studio-film-room-261209 » received its first message on 2026-12-09 at 23:29 EST, two minutes after the seat was registered (23:27:10). Its Muse chat id is not the seat's Claude session id | same `session.md` header, registry |
| C9 | The relay: Jerry and William spoke to Sugi by voice in that side chat. Sugi turned each instruction into a brief typed into the tmux seats on eury, with its constraints (work on a copy, no publishing, a verification gate), and read the seats' reports from their panes | same `session.md` §3 |
| C10 | The moment left the studio: the Space « Studio Berceuse — How It Works » (10:35), the 720p film published at https://gmusicassembly.com/dash/studio/presentations-r6.mp4 after the Space player failed to load it (11:15), and one signed message with the link to the development circle (11:27) | same `session.md` §2, §4 |

## D. The in-session notice: `email-notify`

| code | observation | where |
|---|---|---|
| D1 | `email-notify --type <release|done|alert> --project <name> --summary "<one line>" [--version] [--link]x0..5 [--instruction] [--session] [--agent]` sends one email whose body is exactly ten keys: `type`, `project`, `version`, `summary`, `links`, `session`, `agent`, `host`, `at`, `instruction` | `bin/email-notify` `build_payload()`, `KEYS` |
| D2 | Bounds: project and version patterns, summary and instruction 500 characters, at most 5 http(s) links, session and agent without spaces. `release` needs a version. Exit 0 sent, 1 kept in `~/.miadi/email-outbox.jsonl`, 2 refused | `build_payload()`, skill |
| D3 | `--session` defaults to `$MIADI_SESSION_NAME`, else the tmux session. Each sent payload is kept with its `Message-ID` in `~/.miadi/email-notify.jsonl` | `tmux_session()`, `sent_record()` |
| D4 | Replies are read in IMAP read-only mode, only from Sugi's configured address: `--inbox`, `--read <UID>`, `--wait-reply '<Message-ID>'` (exit 3 on timeout) | skill "Lire les réponses de Sugi" |
| D5 | The skill is linked for Claude (`~/.claude/skills/email-notify`) and Codex (`~/.codex/skills/email-notify`) to `assembly-teams/skills/email-notify` | `ls -la` |
| D6 | Neither payload, B2 or D1, carries an episode or a ceremony | B2, D1 |

## E. Status and events: the Tilia film remote

| code | observation | where |
|---|---|---|
| E1 | `server.py` (unit `tilia-film-remote`) listens on `127.0.0.1:8917` on eury. Tilia reaches it over USB with `adb reverse tcp:8917 tcp:8917`. Buttons Play, Pause, Back-to-start send Kdenlive a D-Bus `activateAction`. `watchdog.sh` re-adds the tunnel every 20 s | `~/studio-berceuse/film-room/tilia-remote/README.md`, `systemctl --user` |
| E2 | The status label: one line per agent with its glyph (🌿 Sugi, ♠️ Nyro, 🎸 JamAI). Sugi writes it with `status.py "<Sugi>" "<Nyro>" "<JamAI>"`, which also appends a `status.milestone` event. The page polls `/status` every 3 s | `status.py`, README |
| E3 | `watcher.py` (unit `tilia-status-watcher`) samples two hard-coded seats every 20 s with `tmux capture-pane`: "esc to interrupt" means working, the last "done HH:MM AM" means done, else idle, a failure means unknown. Only a difference from the previous sample appends `agent.state_changed` (`from`, `to`) to `events.jsonl` | `watcher.py` |
| E4 | 15 events on 2026-12-10 from 10:54:38 to 11:40:45. Event times are `HH:MM:SS` with no date. Agents are named by display name ("Nyro"), not by session | `events.jsonl` |
| E5 | The media change went `requested, briefed, building, handoff, verifying, opened, watched, completed`, with `blocked`, as drawn by Sugi. Milestones of the day: "r6 verified 26/26, opened for Jerry" (10:54:38), "r6 video in the Space, press Play together" (11:13:13), "r6 published on gmusicassembly.com" (11:18:20) | `ARCHITECTURE.md`, `events.jsonl` |
| E6 | Every Claude seat on eury already fires `UserPromptSubmit` and `Stop` hooks through `miadi-session-observability` 0.1.62, which writes binding lines to `terminal_bindings.jsonl` | `~/.claude/plugins/cache/miadi-orchestration-kit/miadi-session-observability/0.1.62/hooks/hooks.json` |
| E7 | Tilia: Samsung Galaxy A20, rooted, Ubuntu 24.04 inside, paired as Muse gadget node `homelink-d4da6c` on 2026-12-08 at 20:21. Its gadget Linux was offline on the morning of 2026-12-10, so the remote went over USB. Whether the gadget service runs now was not verified | Sugi archive 2026-12-08, `tilia-remote/README.md` |
| E8 | 🌿 names Sugi on the label and Aureon in the Assembly | `status.py`, `~/CLAUDE.md` |

## F. Ceremonies and episodes

| code | observation | where |
|---|---|---|
| F1 | `mct` 0.28.0 opens four ceremony types with `POST /api/circles/{id}/ceremonies`: `talking_circle`, `opening`, `smudging`, `spirit_feeding`. A fifth record, `closing`, is made by closing a ceremony (`POST /api/ceremony/{id}/close`) and folded into what it closes | `@miadi/chronicle-tui/dist/circles.js` `CEREMONY_TYPES`, `holdCeremonies()` |
| F2 | Opening, speaking, witnessing and closing need the person's own `MIADI_PERSON_TOKEN`. A ceremony carries `episode_path` and `circle_id` | `chronicle-tui` README, `fabrique-episodes-map-261210/RAPPORT.md` F14 |
| F3 | In `mct` 0.28.0, opening a ceremony starts no seat. A seat reaches a circle by a person or a witness seat (`witness-a-circle-session` skill) | `dist/actions.js`, kit `claude/miadi-witness` |
| F4 | Not verified on eury: whether the Chronicle web app or the wheel's `mw_ceremony_open` start seats. The wheel was not queried by this seat | — |
| F5 | Guillaume, as quoted in jgwill/miadi-orchestration-kit#175: "a session could be in multiple ceremony", "the description of a relation a session has with a ceremony", and the factory "will need to be capable of wiring up a ceremony and its sessions" | PR #175 `STATUS.md`, RC7 |
| F6 | The four-seat night of A5 left no circle or ceremony record, only deliverables and the README | retro report F8 |
| F7 | Episode numbers: no counter, no registry file. The door gives the highest number below 999 plus one and never fills a hole. Nothing locks across gaia and eury. The folder name is the key, the number a nickname | map F6, F7, F9, `chronicle-dsl.ts` line 64 as quoted in the retro |
| F8 | Minting is Guillaume's decision ("You don't create it. You don't create the episode."). This account drops files only in the chronicle | map F10, `~/.claude/CLAUDE.md` |
| F9 | William reserved 250 to 259 for the work with Jerry. 254, 255, 258 and 259 are not minted. 259 is staged in `_staging_for_new_episodes/participant-experience-episode-259-261113/` ("a participant's experience of the Miadi Factory") | map F19, the staged `AGENTS.md` |
| F10 | Retro candidates C12 (Tilia becomes a Muse gadget, 7-8 Dec) and C13 (the lullaby for Jericho and the first Studio, from 8 Dec, still open) | retro report section 3 |
| F11 | The remote on Tilia appeared on 2026-12-10 from a prompt of a few seconds, as Jerry and William said at 11:43. The README is dated the same morning | addendum, `tilia-remote/README.md` |
