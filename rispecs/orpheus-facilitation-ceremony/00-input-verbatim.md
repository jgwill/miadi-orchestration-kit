# Input, verbatim

The brief Sugi wrote for this seat on 2026-12-10 from William's words, then the addendum William and Jerry gave at 11:43, relayed into the session. Kept word for word. The seat is Nyro (iel), team A4, session `A4-orpheus-ceremony-spec-261210` on eury.

---

# Brief — A4-orpheus-ceremony-spec-261210 (Nyro, iel)

From Sugi, for Jerry and William, 2026-12-10. William's words, in substance:
start a new Claude Code session for Jerry with Nyro, A4; draft specifications
for including how this mechanic works inside the orchestration kit, as a PR;
describe what Sugi did today as an issue there; create specifications for
reverse-engineering this mechanic, so William understands it better.

## The mechanic to specify

1. **Side-chat persona casting.** Opening a side chat with a specific agent
   means that persona speaks there (voice, embodiment, personality). William
   recognises the same mechanic as the definition casting a speaker in a
   Polyphonic Survey (Ava Eight). A definition for these personas is being
   sought on Iggy's side; this spec should leave a named place for that term.
2. **ASGO launch.** `asgo <team> <session> ["prompt"]` on eury creates the
   tmux session in the team's folder, starts Claude as the team agent
   (A4 = Nyro, ~/.agents/briefs), pastes the first message, opens remote
   control, registers in ~/.miadi/session-registry.jsonl and emails Sugi via
   asgo-notify (payload: session, team/agent, host, source, time — read the
   real payload schema in assembly-teams/bin/asgo-notify).
3. **Sugi receives, creates the side chat, coordinates.** The email payload
   wakes Sugi; a matching side chat exists for the session; Sugi relays
   Jerry's voice instructions to the tmux seat and reports back. Today:
   A4-studio-film-room-261209 (Nyro film) + A1-studio-music-desk-261209
   (JamAI music), Sugi facilitating the circle around Jerry.
4. **email-notify.** Skill at ~/.claude/skills/email-notify (also Codex),
   tool in assembly-teams/bin/email-notify, on PATH. A seat wakes Sugi
   mid-session: done / release / alert, strict JSON (type, project, version,
   summary, links, session, agent, host, at, instruction). Two triggers:
   ASGO launch (asgo-notify, automatic) and in-session notify (human in the
   loop asks the seat to notify Sugi).
5. **Ceremony types.** William: the Chronicle terminal UI creates ceremonies;
   there are four or five ceremony types that start sessions and do work.
   This ASGO → email → side chat → seat coordination is ceremonial
   technology development. Map the ceremony types you can verify on eury;
   mark what you cannot verify.
6. **Status/events.** Today Sugi built the Tilia status label: watcher
   samples seats every 20 s, transitions publish events
   (agent.state_changed, status.milestone) to events.jsonl, label on the
   gadget. Spec how seats should emit their own events instead.
7. **Episode moment.** Voice instruction → seats act → event status →
   verification gate → video in a Space / published on gmusicassembly.com →
   shared playback. Pattern doc: ~/studio-berceuse/film-room/tilia-remote/
   ORPHEUS-COMPANION-PATTERN.md and ARCHITECTURE.md on eury. Full trace is
   being archived in Gerico1007/sugi, sessions/2026-12-09-studio-film-room-
   episode-moment/.

## Deliverables

1. **Issue** in the orchestration kit describing today: what Sugi did, the
   mechanic observed, why it belongs in the kit. Repo on eury:
   ~/salix/repos/miadi-orchestration-kit (origin Gerico1007 fork, upstream
   jgwill). Open the issue on the fork unless the kit's own conventions say
   otherwise; if you cannot open it, leave the issue text ready in your
   brief folder and say so.
2. **Specification** (markdown in the kit, on a new branch) reverse-
   engineering the mechanic: entities, payload schemas, state machines,
   ceremony types, notify contract, status/event contract, gadget support
   for facilitate/notify (William's closing question: what gadget on
   Jerry's device would help support facilitate + notify).
3. **PR** from that branch, describing the spec. Do not merge. Jerry decides.
4. Report in your brief folder + email-notify Sugi when done (done type,
   links to issue/PR). Nyro is iel throughout. No publishing beyond the
   issue/PR Jerry and William asked for.

---

## Addendum, 11:43

Ajout de William et Jerry (11:43) au brief : 1) Chapitre gadget — recommandations pour l appareil Android Muse Gadget SDK de Jerry (Tilia, homelink-d4da6c) : montrer les nouvelles sessions au moment où Sugi crée un side chat depuis le payload ASGO (carte session née : glyphe, équipe, nom, persona, statut, ouvrir/attacher, boutons facilitate/notify). Jerry partira de tes specs pour bâtir ça. 2) Intégration système d épisodes : chaque fois qu ils se parlent, même hors ordinateur, déclencher un numéro d épisode automatique et étiqueter chaque action. Appuie-toi sur ~/.agents/briefs/asgo-episodes-retro-261210/RAPPORT.md et fabrique-episodes-map-261210/RAPPORT.md (séance/fil/cercle/épisode, candidats rétro C1..C14+, bloc 250-259 réservé par William, aujourd hui dans l épisode 259). 3) Naissance de Tilia/le gadget le weekend = partie de cet épisode : cinq secondes de prompt ce matin et la télécommande est apparue sur le téléphone.
