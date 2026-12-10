# 06 · The episode moment: conversations, numbers, labels

Part of [`SPEC.md`](./SPEC.md). Entities: `Conversation`, `Episode`, `SeatEvent`, `SeatInCeremony`. Asked by William and Jerry at 11:43: each time they speak, even away from a computer, an episode number is triggered automatically and every action is labelled with it.

## Desired outcome

Every conversation between William and Jerry exists as a record from its first minute, wherever it happens. It receives its episode without anyone having to remember to ask. Every act that follows (a seat's birth, a brief, an event, a notice, a commit, a card) carries the conversation and the episode, so the episode can be told from its records.

## Current reality

- Episodes have no counter. The door gives the highest number below 999 plus one, checks disk, `origin/main` and the wheel, and refuses when the wheel does not answer. Nothing locks across gaia and eury. The folder name is the key, the number a nickname (F7).
- Minting is Guillaume's decision, and this account only drops files in the chronicle (F8).
- 250 to 259 are reserved for the work with Jerry. 259 is staged, not minted (F9).
- The retro report proposes the model séance, fil, cercle, épisode (M1 to M4) and fourteen candidates (C1 to C14). Sugi's archive already records a thread as a folder with its verbatim and its graph (C1).
- No payload or event carries an episode today (D6, E4).

## The tension, and how this spec resolves it

"Automatic" and "Guillaume decides" pull on the same act only if numbering and minting are one act. They are two: the door already numbers automatically (F7), and what a person decides is whether a vessel is born. So the automatic part is the label and the reservation, and the mint stays a person's act.

## The rule

1. **A conversation opens.** Whoever hears it first opens a `Conversation` record: Sugi in a side chat or her main thread, the gadget's Facilitate button, a phone capture, Iggy on William's side. It gets a UUID and a time at once. No lock is needed for a UUID.
2. **It is assigned an episode, automatically, by the first rule that holds:**
   1. the people name it ("today is in 259") → that episode;
   2. an episode is in focus on the host (`~/.miadi/episode-in-focus.json`: address, since, who set it) → that episode;
   3. otherwise the next number is reserved through the door by the identity H5 names. A reservation is a wheel card without a folder, which the door already counts as taken (map F6). The vessel is minted later, on the person's decision.
3. **The assignment is an event**: `episode.assigned` with `conversation`, `episode`, `by` and the rule that held (1, 2 or 3).
4. **Every act carries the conversation from birth** (invariant 4): `asgo` passes it to the seat (`--env`, 03), the seat's events and notices carry it, Sugi's briefs name it. An act written before the assignment is labelled by joining on the conversation id, never by a time window.
5. **A conversation may be held in a ceremony.** When it is, the facilitator records `SeatInCeremony` for each seat that works in it, with the ceremony id (SPEC, ceremony types).

Rule 2.3 needs an identity that may mint for Jerry (map Q3, H5). Until H5 is settled, rule 2.3 leaves the episode null and the conversation id stands alone, which is enough to label every act.

## Episode 259 today

William and Jerry named it at 11:43, so rule 2.1 holds for today: miadi-chronicle://259, staged as « a participant's experience of the Miadi Factory » and not minted. Proposed threads (retro M2), each with a wanted result:

| thread | wanted result | records | state |
|---|---|---|---|
| PT1 Tilia is born as a gadget | Jerry's phone becomes a Muse gadget he directs from | `A5-tilia-root-261207`, `A4-tilia-tutorial-261207`, `A2-tilia-muse-device-261207` and its side chat, Sugi `sessions/2026-12-08-tilia-gadget-github` (retro C12). The film remote that appeared on Tilia on 2026-12-10 from a prompt of a few seconds (F11) | the gadget is paired, the remote runs over USB |
| PT2 The studio film room | a film change voiced by Jerry, verified, watched together | the four seats of 2026-12-09 (A5), side chat « ♠️ A4-studio-film-room-261209 », `events.jsonl`, the Space, https://gmusicassembly.com/dash/studio/presentations-r6.mp4, Sugi `sessions/2026-12-09-studio-film-room-episode-moment` (C8 to C10) | published |
| PT3 The mechanic specified | William can read the mechanic drawn and specified | `A4-orpheus-ceremony-spec-261210`, this folder, its issue and pull request | proposed |

This places C12 and the studio thread of C13 inside 259 instead of a series of their own. The other candidates stay where the retro report left them (H6). It also answers the staged question "one episode for both experiences?" only for today's moment. The rest of that question stays with Guillaume.

When 259 is minted, its `episode.yaml` lists `rispecs: rise://jgwill/miadi-orchestration-kit/rispecs/orpheus-facilitation-ceremony/SPEC.md` with `system: orpheus-facilitation-ceremony.sysdf.json`, and the threads above in the `threads:` shape of the retro's X3 example.
