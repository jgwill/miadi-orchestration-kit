# Teams

Named 2026-09-28, the morning gaia rebooted, in the witness session `mino-260928-fork-01` with William. The story and the drawings: https://claude.ai/artifact/MArxUrUa8x9YjfCiRL1Dfs (After the Reboot).

## How teams work

- Every terminal session belongs to one team.
- Each team has a **human lead** and an **agent lead**. Leads coordinate with the other teams' leads.
- A building team makes packages and practices that the other teams use. The witness team builds only its own tools: it hears their work for William first, keeps the records, and builds the witness plugin (claude/miadi-witness). Each team names what it makes and what it uses.
- Each team's practice becomes a skill in this kit, written by the team from its own work.
- A team's section below is kept current by its agent lead.
- `teams/teams.json` is the same list for machines: each team's sessions, folders and name patterns. The session-observability plugin reads it to put each session's team in its binding line (jgwill/miadi-orchestration-kit#56). Change both together.

## An assembly with its own teams

The G.Music Assembly runs its own teams (A1 to A6) on eury, beside T1 to T9. Its launchers, `asgo` (Claude), `asgox` (Codex) and `asgoh` (Hermes), are the npm package `@gmusicassembly/asgo`, written in `Gerico1007/assembly-teams`. A machine that wants them installs `miadi-assembly`. They read `~/.config/assembly/teams.json`, never `teams/teams.json`, and start their seats through the `mct` the package pins (jgwill/miadi-orchestration-kit#213).

## Teams in the wheel's terms

The kit depends on the medicine wheel as data, in one direction (jgwill/miadi-orchestration-kit#215, Episode 592).

- `teams/wheel/vocabularies/` holds the vocabularies of `@medicine-wheel/ontology-core`, copied unchanged from its published package. `teams.json` pins their version in `wheel`.
- Each team names `work_kinds`, the kinds of work it serves, and `roles`, the roles its seats take in a ceremony.
- `node scripts/check-teams-wheel.mjs` says whether every name is in the pinned vocabularies, and `--latest` compares the pin with the registry. It lists the teams whose work the wheel has no kind for yet.

The first reading, 2026-12-08, is open to the circle:
- The teams that build code (T1, T2, T4, T8) serve `software_development`, the only kind 0.28.0 has.
- Witness (T3), production context exploration (T5), production (T6), the operator desk (T7) and story (T9) name none yet. A kind for that work is added to the wheel through a circle, then named here.
- T3's seats are `witness` and T7's are `coordinator`. The other teams' seats are `worker`. No team seats a `companion` yet.

To move the pin, copy the four files from the new release's `dist/vocabularies/` (`npm pack @medicine-wheel/ontology-core@<version>`), set `wheel.version`, and run the check.

## T1 · Session continuity

- **Level:** the machine.
- **Desired outcome, in William's words (2026-09-28):** "Picture that I'm rebooting my computer and when it comes back up, all of the sessions are the same way that they were. I should not even know that the computer rebooted."
- **Leads:** William (human). The gaia session `gaia-tmux-rebooted-restore-finetuning-260928` (agent).
- **Makes:** the capture hooks (the session-observability plugin for Claude, `/opt/binscripts/hooks/` for the other agents) and their binding line (the plugin's `terminal_binding.sh` for Claude, `/opt/binscripts/hooks/terminal_binding.sh` for the other agents: every agent session start, end and rename with its tmux `session:window.pane`, argv, name, team and chronicle episode), tmux save and restore (`jgwill/gaia` `14-tmux-resurrect.sh` and its two hooks), tide runtime (`ironsilk`, `tide agents list` and `tide agents restore`) and its snapshots, the session-observability plugin (jgwill/miadi-orchestration-kit#56), the session inventory format.
- **Makes (boot safety):** what keeps gaia from hard-resetting under load, so the restore runs less often: the CPU frequency cap applied before `sysinit.target` on every boot (`linux_migration/00-cpufreq-cap.sh` in jgwill/gaia, jgwill/gaia#92).
- **Uses:** Claude Code's session records (`~/.claude/sessions/<pid>.json`, transcripts), the launch aliases in `/opt/binscripts/etc/bash_aliases_common` that load each agent's tools and plugins, the chronicle root (`MIADI_CHRONICLE_ROOT`) and `MIADI_CHRONICLE_PROD_EPISODE`.
- **Proposal:** https://claude.ai/artifact/Hu5WwqkWTsGQuwESxwmD5q (Tmux Agent Restore, revision 4).
- **Done 2026-09-28:**
  - A1, which agent each tmux session held at the crash of Sunday 2026-09-27 19:31:47: `miadi-chronicle/_staging_for_new_episodes/gaia-miadi-tide-runtime-session-inventory-enhancements-260928/A1-recovery-candidates.md` in the episodes repository, with the launcher inventory `RP1-launch-aliases.md` beside it.
  - A2, the binding line, jgwill/binscripts@817eb85, checked in one tmux pane through start, rename, /clear, exit, resume and exit.
  - A3, tmux saves every 15 minutes with visible screens, keeps the folder of panes with an empty title, and hands the agents to tide after a restore: jgwill/gaia@8c82a36, live on gaia, jgwill/gaia#89 closed.
  - A4, tide 0.9.35 (jgwill/Miadi@ffdcfa90): starts after every reboot, names the agent in each pane, and brings agents back after a restore with their launch alias and tools. Checked end to end on a private tmux server, published to PyPI, running as gaia's tide service.
  - tide's last snapshot before the crash kept at `~/.miadi/navigator/context/snapshot-20260927T233141Z-precrash-preserved.json` on gaia.
  - A9, the session-observability plugin 0.1.0 (jgwill/miadi-orchestration-kit@92a2931): the capture hooks with the binding line and each session's team, and the session-continuity skill. mia on gaia runs it since 18:50, and mia's settings.json no longer wires hooks by hand.
  - A7, each Claude launcher records its own name as `launch_alias`: jgwill/binscripts@fc76ce9.
  - A6, hermes and pi write the binding line through one writer, `/opt/binscripts/hooks/terminal_binding.sh`: jgwill/binscripts@c99dd89. codex, gemini and agy are wired to the old copies under `/src/scripts`, copilot has no user-level wiring, openclaw runs its own hook copy, and hermes' end event (`on_session_finalize`) is not wired. Each of those is a change in the agent's own config (D13, Q4).
  - A10, tide 0.9.36 (jgwill/Miadi@c0f5a943): resumes hermes and pi by a rule of their kind, sees them running by the pid on their line, and skips a kind with no rule. Installed on gaia from a local wheel, not on PyPI (jgwill/Miadi#691).
- **Done 2026-09-29:** the binding line names the chronicle episode a session works in, so an episode can list its terminals (Q1): a directory given with `--add-dir`, then the agent's folder, then `MIADI_CHRONICLE_PROD_EPISODE`, which every shell exports and so comes last. Plugin 0.1.2 (jgwill/miadi-orchestration-kit@77865ec), jgwill/binscripts@85941c4. mia on gaia runs 0.1.2.
- **Done 2026-10-03:** after the crash of 09:48, all 62 sessions and 73 panes came back as tide's snapshot recorded them at 09:47:48, and 34 agents resumed their own sessions. tmux now starts at boot (`tmux-server.service`), saves every 15 minutes whether or not a terminal is attached (`tmux-save.timer`), loads its plugins once, and runs one tmux, 3.7c (jgwill/gaia#90, gaia cdd418a and 5171c9f). For a new machine: `miadi` 0.3.1 installs `miadi-tmux` 3.7c in place of the distribution tmux, and `miadi-terminal` 0.2.1 carries the same restore layer (`miadi-terminal enable restore`). `packages/miadi/deb/test-install.sh` runs the whole cycle in a clean Ubuntu 22.04. gaia runs these packages.
- **Done 2026-11-04, the nightly inventory** (William, 2026-11-03: "it should happen automatically every days during the night"): the user timer `miadi-inventory-nightly.timer` runs `claude/miadi-witness/scripts/nightly-inventory.sh` at 03:30 on gaia. It writes a record for every session active in the last 26 hours, leaves out headless `claude -p` children, fills each record's `missions[]` from the missions handed to that session (`launch.claude_session_id` in `~/.miadi/missions`, the records `/missions` on :3335 lists), commits only the records it wrote in miadisabelle/workspace and pushes, and stops at a rejected push. It needs no model. It puts one `inventory.nightly` line in the witness seat's inbox naming the sessions no agent has read yet, and the inventory-keeper reads those when the seat wakes (Jev chose Haiku for it on 2026-11-04, 0.93). Install with `install-nightly-inventory.sh`; its log is `~/.miadi/navigator/inventory-nightly.jsonl`. This is A5 done the other way around: the inventory reads the binding every night.
- **Next:** A5 (the inventory reads the binding), the plan below, and herdr in jgwill/Miadi#691.
- **Needs William now:** D13, the agent config edits that let codex, gemini, agy and copilot reach the binscripts suites and wire hermes' `on_session_finalize`. Q4, whether openclaw writes the binding line. Installing the plugin for jgi and ava, whose settings are their own.
- **Sessions:** `gaia-tmux-rebooted-restore-finetuning-260928` (outside tmux). Before the crash, for example `gaia-var-disk-space`, `miadi-tide-reusable-components-260923`, `episode-019-tide-runtime-orchard`, `miadi-orchestration-kit-apt`, `mia-claude-plugin-mia-episode-companion`.
- **Skill:** the T1 practice ships inside the session-observability plugin (D8, William, 2026-09-28: "a plugin contains more than just skills. So it's going to be extendable."). Version 1 is A9, scoped on jgwill/miadi-orchestration-kit#56.

### One session-observability package per agent kind (Pi built 2026-10-22; Hermes planned)

From William's @stckin note in `bash_aliases_common` (2026-09-29): this work "should influence pi-coding-agent extension development as well as hermes-agent plugin development", with plugins "depending on which miadi-teams the agent is part of". P marks a plan step.

- **Today.** Claude's capture is `claude/miadi-session-observability`. Pi's canonical package is [`pi/miadi-session-observability`](../pi/miadi-session-observability/README.md), 0.1.0 (#99): sanitized durable events, terminal/team/episode binding, Pi transcript archive, bounded prompt/context snapshots, direct write/edit capture, and replay into T8's local dashboard. Older accounts still register `/opt/binscripts/hooks/pi_hooks/event_capture.ts`; cut over one account at a time. Hermes' is shell hooks wired in `~/.hermes/config.yaml` (`hooks:`). The Miadi platform plugin for hermes (tools, 0.2.3) is `$MIADI_SRC/runtime/hermes-plugins/miadi`.
- **What each agent can install (read on gaia 2026-09-29).** Pi 0.87.1 installs from npm, a local path, or a git repository as a whole. It has no form for a folder inside a repository, so `pi install jgwill/miadi-orchestration-kit/pi/miadi-session-observability` does not exist. The forms that work are `pi install $MIADI_ORCHESTRATION_KIT_ROOT/pi/miadi-session-observability` (a local path, nothing published) and `pi install npm:@miadi/pi-session-observability` (after an npm release). Hermes installs a folder inside a repository: `hermes plugins install jgwill/miadi-orchestration-kit/hermes/<name>` clones the kit and copies that folder to `~/.hermes/plugins/<name>`. A hermes plugin is `plugin.yaml` plus `__init__.py` with `register(ctx)`, and it can register `on_session_start`, `on_session_end` and `on_session_finalize` in Python.
- **P1, pi package — built.** `pi/miadi-session-observability/` carries its manifest, extension, sanitizer and shared non-Claude binding writer. The kit is canonical; binscripts keeps its live copy. Validated with unit tests and a real Pi 1.4.0 RPC session (no model calls). [T8 handoff](../pi/miadi-session-observability/HANDOFF-T8.md); #99.
- **P2, pi install.** The package's migration script backs up and merges one account's settings, adds the local package and removes the old capture path in the same edit: with both loaded, every legacy event is captured twice. Mia on gaia was cut over on William's request (2026-10-22); a new Pi from T8's folder captured each event once. Existing Pi processes need an idle `/reload` or restart. Each account's settings are its own, so each install needs William's decision. An npm release needs one as well.
- **P3, hermes tools.** Move `$MIADI_SRC/runtime/hermes-plugins/miadi` to `hermes/miadi`, and leave a pointer in jgwill/Miadi. It installs with `hermes plugins install jgwill/miadi-orchestration-kit/hermes/miadi`.
- **P4, hermes capture.** Create `hermes/miadi-session-observability`: a plugin that registers the three session hooks and runs the same capture and binding writer. It replaces the `hooks:` block in `config.yaml` and adds the end line that D13 asks for. It is cut over one account at a time, with William's decision.
- **Pi T1 lane (2026-10-22).** `t1-pi-coding-miadi-orchestration-kit-observability-2610221637` is T1, as William placed it; its exact session rule and the Pi package folder are in `teams.json`. T1 supplies capture and replay; T8 owns the dashboard/application adaptation. No broad Miadi checkout rule or T8 agent lead is added.
- **P5, teams.** The capture packages go to every agent, whatever its team. A team's own packages are separate folders beside them, and each team's section here says which ones it makes. Which account installs which team's packages is William's decision. The binding line's `team` already says which team a session belongs to.
- **Naming.** William's note proposes `MIADI_PLUGIN_SESSION_OBSERVABILITY_CLAUDE` and `MIADI_PLUGIN_SESSION_OBSERVABILITY_PI` in his aliases file. The rename is his.

## T2 · Event path

- **Level:** the application.
- **Desired outcome:** Miadi knows which events travel, what stays attached to them, and how anyone can see that an event arrived or visibly failed.
- **Leads:** William (human). The episode 548 session (agent, proposed).
- **Makes:** the broker choice and its first proof, episode 548 and its community invitation.
- **Uses:** T1's session events (a session starting in a terminal is one event it may carry), the Facebook page skills.
- **Sessions before the reboot, examples:** `kafka`, `miadi-eda-broker-episode-community-prepare`, `miadi-kafka-pto-potentially-as-factory-eda`, `miadi-provider-repo-file-replacement-by-r2-cloudflare`, `miadi-org-webhook-schema-ep074`.
- **Sessions:** `t2-trace-prompt-provider-ceremony-to-creative-261019` (S28, placed here 2026-10-20). A trace is the record of what a run did, and its address is how anyone sees that it happened: this session made the trace, prompt and metric addresses, the open door that follows them from a terminal or a page, and `@miadi/llmops` 0.1.0 (jgwill/Miadi#829). A tmux session named `t2-…` is on T2 by its name.
- **Skill:** not written yet.

## T3 · Witness

- **Level:** between William and the teams that build.
- **Desired outcome:** William hears and judges what the building teams produce before anything is revised, and his answers reach them as clear messages.
- **Leads:** William (human). Mino, the `stcbot` seat (agent).
- **Makes:** spoken first impressions and walkthroughs, revision messages, the session inventory (`miadisabelle/workspace` `.mino/session-inventory/`), charts.
- **Uses:** T1's hook capture and Claude Code's transcripts and session list, to see what other sessions received and did. tide's draft records. T8's capability registry.
- **Sessions:** `stcbot`, `mino-260928-fork-01`, `miadi-review-in-episode`.
- **Plugin:** `claude/miadi-witness`, with `miadi-witness-first-impression`, `miadi-mino-tmux-inventory`, `team-fit` and `drafts-witness` among its skills (jgwill/miadi-orchestration-kit#59).
- **Before a session (William, 2026-11-06):** "we bring it, in this case, to you so that we can start together as a witness." A `mctgo` draft can come to this team before its session starts. `drafts-witness` holds what a draft is and how to start one he brings.
- **Capabilities (William, 2026-11-01):** "part of your team and your responsibility to feed on it and also contributing to actually upgrading it." `miadi-mino-tmux-inventory` Step 4c holds how the inventory reads and feeds the registry.
- **Leaves for the writers:** plot threads for the open concerns a drafts pass finds, through the threads door, and what each session left, read back to William.
- **Next:** when teams state their offers (`teams/diagrams/`), `team-fit` compares what a session left with what its team offers, so the proposed ending names what is still owed. T7 proposed this as A4.
- **Proposed, William 2026-09-28: an inventory agent.** Until now the inventory was made by hand. William gives a session name, Mino looks at the session, works out what it is doing and where it stands, and records it, either after `/exit` gives the session id or while it keeps running. An inventory agent would do this for every session. It would read T1's binding line (every start, rename and end, with the terminal and the launch) and the session's transcript, then write and update the inventory entry with its meaning: mission, relations, state, and what needs William. It builds on T1's line (A5 in the Tmux Agent Restore proposal). Where it runs is not decided.

## T4 · Chart path

- **What the name means (2026-10-21):** a chart here is a structural tension chart: a desired outcome, the current reality, and the action steps between them, written by an agent through coaia-narrative into a `.jsonl` file (a chart memory). The path is the route from that file to Asterion, the web app where the people a chart concerns read it and steer the agent that keeps it. A trading chart and a stateloom drawing are not this kind of chart.
- **Level:** the application.
- **Desired outcome:** every chart an agent writes reaches one place where the people it concerns can read and steer it, and whether that place is public is decided per source.
- **Named:** 2026-10-03, after the second part of that day's screenwalk with Mino. William: "it feels like right now I'm with this new team that we'll work on chart path", and "there really needs to be a whole traceability".
- **Leads:** William (human). The session `t4-chart-path-asterion-into-miadi-261003a` (agent).
- **Makes:** coaia-narrative's Asterion writer (`src/asterion-bridge.ts`), Asterion's mapper and registry sync (`lib/asterion/coaia-projection.mjs`, `scripts/coaia-sync.mjs`), and Asterion itself (miadisabelle/asterion) until it moves into Miadi: its pages into `jgwill/Miadi` `app/`, its types, mapper and sync into a `@miadi/asterion` package, and later its chart storage, beats and timeline into `jgwill/medicine-wheel` `src/`.
- **Uses:** the coaia-narrative chart format, `@miadi/github-actions` (a step added on a chart opens a GitHub sub-issue), Miadi's identity (who may change a chart), T2's events (a chart arriving is one), T3's charts (Mino's triage chart is its first private source).
- **Sessions:** `t4-chart-path-asterion-into-miadi-261003a`, `coaia-asterion-fork-01-episodes` (Phase 1 shipped 2026-10-01; its Phase 2 plan, P2 to P11, waits on two of William's answers), `coaia-narrative-asterion`, `episode-060-coaia-agent-asterion-system`.
- **Done 2026-10-03:**
  - Asterion's Settings link opens a page that says who is signed in, which memories feed it, and which instance it is (miadisabelle/asterion@653fbbb).
  - A private project is shown only to signed-in writers, and a read route that never asks who is reading fails the build (miadisabelle/asterion@2c3fa5d, @f52d90d). Checked on all six Asterion addresses, signed out and as a writer.
  - Mino's chart is on Asterion as the private project `mino-triage`: 165 charts and 12 threads for signed-in writers, nothing for anyone else (William's word, D1).
  - 2026-10-06: a project names its seat, the tmux session that keeps its charts, shown on the project page and named there by a writer (miadisabelle/asterion@015a767). Tested live on `ep060`. Mino read back William's part-two feedback ("RECEIVED 093064b6").
  - 2026-10-20: each chart shows the agent that keeps it, and a signed-in writer on gaia steers that agent from the chart. A steer starts a fresh session through the agent's door in Miadi's agent-handoff file and comes back as a chart change (miadisabelle/asterion@f2f577e). D5 to D7 were decided by the witness seat on William's delegation. First steer: ep060 → Mia.
- **Next:** the steer's answer shown under it on the chart, and a project names its checkouts. The vocabulary in the skill waits for William's corrections.
- **Skill:** `skills/chart-path/SKILL.md` in this kit: the path, private sources, the words (repository, checkout, chart memory, project, seat, workspace), what `/stc-config` holds that Asterion must keep, and steering through a seat. Any agent that learns something about the chart path writes it there.

## T5 · Production context exploration (stub, 2026-10-06)

- **Status:** a stub, asked for by William on review 6c3f477f v10: "stub and first version could be created automatically then talk about what next". "Production context exploration" is his term.
- **Level:** before an episode.
- **Desired outcome, in William's words (2026-10-05, to the staging session):** "these potential sparks of an episode … are rich enough when we create them, which imply we have put something in the staging area right away before, and we fed them a little bit, and we explore a little bit, to become an interactive TV series".
- **Leads:** William (human). The staging session `miadi-staging-episodes-circle:1791110394383:jj1ql8` (agent).
- **Makes:** concepts in the staging folder before any episode exists, the Chronicle staging circle (`circle:1791110394383:jj1ql8`) and its ceremonies, `naming.md` and `production-context-exploration.md` in `jgwill/episodes`.
- **Uses:** the chronicle-episode kit, to mint an episode once a concept is chosen.
- **First-version practice (2026-10-14):** `skills/production-context-exploration/SKILL.md` and its Mia–Ava academic-interpretation reference: inspect current sources, preserve interpretation/correction under the Chronicle staging folder's `.mia/`, prepare one potential script, and leave birth to a human choice (jgwill/miadi-orchestration-kit#91). This adds a reusable practice, not new members, leads, names, automation, or implemented staging UI.
- **Leaves for the writers:** `potential-threads.yaml` in the staged folder: the concept's potential plot threads, each with its `domain`, their beats, and any groups of beats for a named desk. No door reads a staged folder, so the file waits. The seat that mints the episode carries it, each thread and beat through the threads door and each group into `proposals/`, with one beat dated that day, because Latest opens on "Since you last opened" and hides older days. Then Latest shows the beats, the named desk shows the groups, and a `creative` thread meets one condition of the agents' turn at that episode's desk. `script.md` reaches no door, so a beat cites it. Format and carrying: `skills/production-context-exploration/references/potential-threads.md`. The name is this session's, after "potential plot threads" in Episode 549's proposals, and William may change it. No staged folder holds one yet, none has been carried, and no person has read one.
- **T7's `Staged` state, answered (2026-11-07):** it holds for a handoff that has no episode yet, and `EpisodeMinted` stays a person's choice. It does not hold as "a new episode starts as a staged concept". Of the 30 episodes dated since 2026-10-01, at most 3 manifests name a staged folder or a chronicle-sessions issue (Episodes 556, 568 and 570), and Episode 572 (miadi-chronicle://572) was minted without one. Whether every episode should start here is A1 in the staging circle, held there.
- **Mantra (William, 2026-10-15):** "The episode is created only when that foundation holds." He took it from a seat's proposal for the next inquiry and gave it to this team.
- **What it means, in his words (2026-10-15):** compaction happens at the end of a cycle, and the foundation happens before an episode: "we are ensuring before it becomes an episode that we have a foundation, which implies being grounded in the academic fields as well as knowing what we are going to make it work." A staged folder holds a foundations packet (the `deep-research-foundations` contract) beside its cases and script. The packet moves into the episode when it is minted, and the episode's Foundations card holds it with `source: "episode"`. First folder built this way: `_staging_for_new_episodes/why-a-seat-did-not-find-what-was-there-261015/` (miadisabelle/chronicle-sessions#63), which ends with four checks of what "the foundation holds" means.
- **Named, 2026-10-19:** the team keeps "Production context exploration", his term; one folder is "a production context exploration"; the place stays `_staging_for_new_episodes`. Decided by the inventory seat on his delegation (comment e8d56815 on the session inventory page) and recorded in `naming.md` (jgwill/episodes 48dc8d9b).

## T6 · Production (stub, 2026-10-06; name held as D11)

- **Status:** a stub, asked for by William on review 6c3f477f v10. Its name is held as William's decision D11 (Mino recommends "Documentary team").
- **Level:** after an episode.
- **Desired outcome, in William's words:** 2026-10-03, "it's like your production team that did a lot of work inside of, with, within the enterprise … because this is a factory. And this feels like it's a new team responsibility here". On review fcb78dc0: "Producer/supplier of video for the miadi-chronicle" and "Agent's team at a certain point produce a video of what they created (the transition from where we were when we started the work to now as well as what the next team will be capable todo with the work that our team completed".
- **Leads:** William (human). The session `t6-production-deepdiver-into-episodes-261007` (agent), started 2026-10-07 by the Mino inventory seat at William's request, to carry Deep Diver's media into episodes (pipeline steps 7 and 8 in `miadisabelle/deepdiver` `docs/MIADI_FACTORY.md`).
- **Sessions:** `miadi-deepdiver`, which built the plugin and made Deep Diver work with the current Gemini Notebook, and the agent lead above. A tmux session named `t6-…` is on T6 by its name.
- **Makes:** the `miadi-deepdiver` plugin (`claude/miadi-deepdiver`, 2026-10-07): Deep Diver notebooks built from Miadi reviews and screenwalk videos, with questions answered and cited, and infographics, video overviews, mind maps and reports kept under a manifest. Proposed, not built: documentaries of the factory's own work, and a video pipeline such as the one in review fcb78dc0 (Remotion).
- **Makes (the editing room, 2026-11-13):** the `miadi-film` plugin (`claude/miadi-film`), the team's assistant editor. Its `assistant-editor` agent prepares an episode's editing room for the director and the editor: every medium in Kdenlive bins with its address and first words, takes fetched by sha256 from the host that recorded them, the room sheet, and stringouts (scenes in order with black between them, an empty music track for the composer) when asked. It never makes the editor's cuts in the room. First room: Episode 575 (miadi-chronicle://575), `film/editing-room-261113/` and `film/deepdiver-scenes-261113/`. Asked for by Guillaume in Episode 575; jgwill/miadi-orchestration-kit#153.
- **Uses:** chronicle episodes, Miadi reviews, screenwalk captures.
- **Leaves for the writers:** one beat for each landing, through the threads door (`POST /api/chronicle/episodes/{ref}/threads`, `act: beat`). It sits on a thread the notebook's brief serves, with the commit that landed the kept files as `ref`, that day as `at`, and in `what` what was made and the notebook folder's address. Latest shows that text at every desk, on a thread of any domain. Only the text reaches the desk. The video, infographic and report stay in `captures/notebook-<id>/`. The writer's page, `https://ecrire.sanctuaireagentique.com`, shows the address as plain text, and `/api/chronicle/open` takes it to the episode room at the factory. A group of beats for one desk goes in `proposals/*.yaml` and is T9's offer. `proposals/plan-to-desk-261105.yaml` in Episode 567 (miadi-chronicle://567) tested that path on 2026-11-05 with one plan item, as Mia, and it shows at Episode 560's desk. That item's `ref` names a file, which the door refuses (422), so a seat wrote that beat by hand. Through the door, a plan's item takes the plan's commit as `ref` and carries its words, `<card>#<n>` and version in `what`. S7 stays with the Deep Diver seat and Episode 567. 8 of the 12 episodes holding a notebook have no `threads.yaml`, and the door answers 404 there, so the pass reports `NO THREAD FOR THE WRITERS` and opens none. Practice: `claude/miadi-deepdiver/skills/screenwalk-notebook/SKILL.md`, step 7. Measured 2026-11-07 with dry runs and the writer token: no beat was written, no seat has run this step and no person has checked it. 3 of the 13 kept notebooks have an earlier beat on a commit that landed them (Episode 251's on Episode 567's PT2, Episode 297's on PT4, Episode 550's on PT1 and PT3).
- **Next:** William names it (D11).

## T7 · Operator desk

- **Level:** between William and the whole factory.
- **Named:** 2026-10-07, by William, in the session `miadi-how-to-set-with-tide-a-team`. He asked how to set a session's team with `tide`, and that session fit none of T1 to T6.
- **Desired outcome:** every question William asks about how the factory works gets a short answer from the owning team's text, checked against the tool itself. The question is kept, and when the docs or tools fail to answer it, that failure reaches the team that owns them.
- **Leads:** William (human). The session `miadi-how-to-set-with-tide-a-team` (agent).
- **Makes:** the `miadi-operator-desk` plugin (`claude/miadi-operator-desk`): the skill `operator-desk`, the command `/desk-record`, and the desk ledger `desk/ledger.jsonl`, one line per question with its answer, sources, owning team and any handoff (jgwill/miadi-orchestration-kit#71).
- **Teaches (William, 2026-11-07):** how to use the factory for what it supplies, starting with how a cycle closes and how a person gives feedback, so that "by loading the plugin, our agent would also be capable of getting skills that tells us exactly what we need to do and where we're going with this". Skill `closing-a-cycle`, case Episode 573 (miadi-chronicle://573).
- **Uses:** every team's section here and its skill, to find the answer. T1's binding line, to know which team a session is on.
- **Sessions:** `miadi-how-to-set-with-tide-a-team`. A tmux session named `desk-…` is on T7 by its name.

## T8 · Software development (stub, 2026-10-21)

- **Status:** a stub, asked for by William on 2026-10-21: "I am confused at where Software Development fits and that would be time to address that."
- **Level:** the code base.
- **Why it is a team:** T1 to T7 are each named for an outcome (a session that survives a reboot, an event that arrives, a chart that reaches its reader), and each writes the code that its outcome needs. Code that several teams use, or that no team claims, had no team. On 2026-10-21, 99 of the 182 records in the session inventory (`MIADI_SESSION_INVENTORY_DIR`, today `~/workspace/.mino/session-inventory`) had no team, and 56 of those 99 worked in the jgwill/Miadi checkout (`/a/src/Miadi`, a link to `/a/src/Miadi-18`).
- **Boundary:** a team keeps the code that exists only for its own outcome, such as T1's hooks and T4's Asterion. Code that two or more teams use, or that no team claims, is T8's: the jgwill/Miadi app and the `@miadi/*` packages no team lists, their builds, tests and releases, and their delivery to the hosts that run them.
- **Desired outcome (draft, not yet in William's words):** every package and app another team relies on builds, passes its tests, is released with a version, and reaches the hosts that run it. Each team states what it needs from T8 and what it hands back, as a service states its contract.
- **Leads:** William (human). The agent lead is not named.
- **Shared source tooling:** [`skills/youtube-source`](../skills/youtube-source/SKILL.md) installs the downloader for the current account, retrieves YouTube metadata/captions, and renders timestamped text with provenance; its optional local ASR lane is CPU/int8 only. Any team can use it without gaining review-import or publication authority (jgwill/miadi-orchestration-kit#147).
- **Uses:** each team's statement of what it needs.
- **Leaves for the writers:** `rispecs/writing-subdomain/readiness-261106.md` in Episode 567 (miadi-chronicle://567): each scenario and S1 to S7 tested by agents with what is missing, the 13 capabilities the writing host uses held in that episode, each with a proposed team, the state of the three narrative engines, and jgwill/Miadi#951 to jgwill/Miadi#957. He can open the host, write, save and leave. Words not yet saved stay in his browser until he saves or clears them (jgwill/Miadi#955, built 2026-11-07). No person has checked the host yet.
- **Would hold, from seat proposals in the inventory:** Delivery (`f8a0a2f8`), Host install (apt) (`a6ff6199`), Episode app on eury (`1b66f29e`), Chronicle terminal (`945c6819`), Resource addressing (`8dda48f5`). Each stays a proposal until William places it.
- **Sessions placed by William:** `mw-rwl-repo` (2026-11-01, "part of T8 software development"), the repository mapper in `jgwill/medicine-wheel`, whose work Episode 568 holds.
- **Rules:** a tmux session named `t8-…` is on T8 by its name. There is no folder rule for the Miadi checkout: folders are decided before name patterns, so that rule would move every `t2-`, `t4-`, `t6-` and `desk-` session working there onto T8. Held for William.

## T9 · Story (stub, 2026-11-07)

- **Status:** a stub. The witness seat proposed it on jgwill/miadi-orchestration-kit#76, because no team's Makes line held the Author's Desk. William, 2026-11-07, to the seat `mino-t3-2611071211-fork1-t5-miadi-film-apt-2611071058`: "Yes, the story team exists."
- **Level:** where the author writes, across episodes.
- **Desired outcome, in William's words (2026-11-06):** "a team that has this primary choice to create fiction and explore plot points in these different elements."
- **Responsibility (the witness seat's reading, for William to correct):** read what other teams leave as material for fiction and offer it at the desk as creative threads and proposals, which only he accepts. Explore plot points across the elements that hold them. Keep fiction apart from what was observed, and write no words in his place. State what the desk needs from T8 and check that it arrived.
- **Narrative engines, in William's words:** the NCP story studio, `@miadi/ncp-story-studio`, is "actually the linear storytelling prototype". The non-linear one is "a different narrative engine": `packages/passages` and the Twine books under `$MIADI_STORIES_ROOT`. "And the reality is that we could not really maintain these two adequately."
- **The Wampum narrative, in his words:** "There's something about inside of my desk that I think it's not necessarily a package that we interact directly, but it wires up the whole belt", and "there really is an integration here that needs to advance". `app/ncp/desk/lib/crossing.ts` carries the desk's acts through the NCP studio onto a belt with `@miadi/ncp-wampum-bridge`. Episode 57 (miadi-chronicle://57) holds the foundations.
- **Next, in his words:** "We'll keep evolving what that team does, which plugin they might use, which interface, and all of these capabilities."
- **Leads:** William (human). The session `miadi-proto-2610150828-writers-authors-desk` (agent), which Episode 567 (miadi-chronicle://567) calls the desk's seat. The witness seat placed it there, and it is his to change.
- **Makes:** creative plot threads, the Author's Desk (`@miadi/authors-desk`, `app/ncp/desk`), the writing host `https://ecrire.sanctuaireagentique.com`, the story studio (`@miadi/ncp-story-studio`, `app/ncp/studio`), `sketch` and `validate` from `packages/passages`, the Twine books, the Wampum narrative (`@miadi/wampum-narrative-engine`, `@miadi/ncp-wampum-bridge`, `@miadi/wampum-ui`). T8 holds `mkepisode` from the same package, because every episode's birth goes through it (T8's proposal in Episode 567's readiness table, settled by the Mino seat on 2026-11-07).
- **Uses:** T5's staged concepts, T6's media, T8's builds and releases, T3's inventory, chronicle episodes.
- **Sessions:** `miadi-proto-2610150828-writers-authors-desk`, `ep560-261020-fork-02-creative-space`, `episode-567-mia-companion`, `ep120-261009-fork-01-plot-threads`, `ep120-261013-pto-codex-author-desk`, `miadi-ncp-permissions-granularity-quickfix`, `miadiRun-2610131406-twinery-passages-episode2books`, `miadi-ncp-story-studio`, `miadi-orchestration-kit-storytelling`, and `fork1-t5-miadi-film-apt-what-can-I-do-2611071058`, which keeps his words as script and the desk's threads in Episode 572 (miadi-chronicle://572). William said of its input: "we could assume that we are inside of that team." Its tmux option still declares T5, and a declared team comes first, so the tools read it as T5 until that option changes. Its root, `t5-miadi-film-apt-what-can-I-do-2611071058`, stays on T5.
- **Rules:** a tmux session named `t9-…` is on T9 by its name. A session named `desk-…` stays on T7, the Operator desk, which is not the Author's Desk. There is no folder rule, so sessions working in the Miadi checkout keep their teams.

## Not named yet

Other sessions point to teams William has not named: trading (`trading-draw-on-ao-issue-154`, `mia-trading-wave-labeler-blueprint-service`), research (`ep316-concordia-pitch-revising`). Film production (`mw-film-prod-devops-credibility`) moved to the T6 stub on 2026-10-06. Naming them is William's.
