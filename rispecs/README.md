# rispecs — Miadi Orchestration Kit

The RISE specifications for the kit's plugins, harness adapters and orchestration patterns,
one folder per surface. Layout: jgwill/llms-txt `llms-rispecs-layout.md` (#87).

> **R**everse-engineer → **I**ntent-extract → **S**pecify → **E**xport

## How a packet reads

Most folders hold a whole RISE pass, numbered in method order:

```
<packet>/
├── README.md               roadmap: desired outcome, files, acceptance criteria
├── 01-reverse-engineer.md  R   what was observed
├── 02-intent.md            I   desired outcome, current reality, tension, boundaries
├── 03-specify.md           S   the contract (larger packets continue 03-, 04-, … in reading order)
├── 04-export.md            E   harness recipes and validation gates
└── 05-source-ledger.md         sources, claim confidence, promotion status
```

Open the folder's `README.md` first. A folder holding a single file is read from that file.

## Packets

| Folder | Surface | Issue |
|--------|---------|-------|
| [`agent-harness-hooks/`](./agent-harness-hooks/) | Hooks that let a seat finish its work: the word gate reads a file's kind and a word's sense, every guard refuses the same way and records it, the capture keeps a person's corrections apart from guard refusals and holds a latency budget, agents make prompts through one door (specified 2026-11-20, not built; grounded in jgwill/Miadi `foundations/agent-harness-and-controlled-language/`) | #165 |
| [`agent-kind-restore-parity/`](./agent-kind-restore-parity/) | Codex, hermes-agent and pi users come back after a reboot with the practice, the update command and the package docs Claude Code users have: the after-a-reboot section of each skill, a hermes harness in `miadi-kit`, the `miadi-tide` README by kind (proposed 2026-12-08; tide's side miadisabelle/mightyeagle#46) | #210 |
| [`agent-memory-provenance-framework/`](./agent-memory-provenance-framework/) | Observed, inferred and user-confirmed agent memory: provenance metadata, trust, scope | #15 |
| [`agents-in-the-programs/`](./agents-in-the-programs/) | The miadi-film plugin brings an editor’s proposal onto the person’s display for review | #168 |
| [`assembly-teams-contributions/`](./assembly-teams-contributions/) | What the kit's teams receive from a second factory that runs on the kit's team schema and on mct (Gerico1007/assembly-teams on eury): an agent and runners per team, a seat known before it starts and announced once, agent-to-agent mail whose exit status shows delivery, a launch manifest without credentials, a consumer's contract for mct (proposed 2026-12-08, not built) | jgwill/miadi-orchestration-kit#213 |
| [`chronicle-github-sessions-observability/`](./chronicle-github-sessions-observability/) | A session that asks opens one GitHub issue from its first prompt and comments on it at each exit: the ilex prototype, built as its own plugin `claude/miadi-session-issue` (0.1.0, 2026-10-14), opted into per session, with a tracing sink as option (specified, not built) | #89 |
| [`claude-session-orchestrator-plugin/`](./claude-session-orchestrator-plugin/) | The first native Claude Code plugin of the kit, `claude/miadi-session-orchestrator` | — |
| [`coaia-agent-orchestration-session/`](./coaia-agent-orchestration-session/) | Replayable session pack for the coaia-agent COAIA integration (README → `launch-context.md` → `session-charter.md`) | — |
| [`codex-claw-dispatch-kit/`](./codex-claw-dispatch-kit/) | A Codex plugin that sends a bounded work commission to a Claw agent through Gaia and keeps the dispatch record | — |
| [`community-layer-spec-plugins/`](./community-layer-spec-plugins/) | Spec plugins for the Miadi community/security layer: context mapper, security review, spec decomposer | — |
| [`companion-page/`](./companion-page/companion-page.spec.md) | The page a person talks to a companion on: its parts, their place on a phone and on a tablet, the rules they keep, what a companion can change, and the three layouts that were tried | jgwill/miadi-orchestration-kit#294 |
| [`companion-page/on-the-go`](./companion-page/on-the-go.spec.md) | A mode of that page for a person who is moving, with gloves or one hand: three large places, what is said aloud, what a phone's browser allows, and three working pages to compare. Specified, not built | jgwill/miadi-orchestration-kit#390 |
| [`pin-and-tell/`](./pin-and-tell/pin-and-tell.spec.md) | A result that stays at the top of a companion's conversation for everybody who may read it, and a person who is told that something is there for them: who may pin, what a person who came later sees, and where it stands on the page | jgwill/miadi-orchestration-kit#337 |
| [`discord-integration-patterns/`](./discord-integration-patterns/) | Discord channels, threads, webhooks and bot events as agent delivery and event-sourcing contexts (read-only research posture) | #15 |
| [`east-pde-session-orchestration/`](./east-pde-session-orchestration/) | Strategy-aware PDE decomposition and the Intent Analyst for EAST sessions | #37 |
| [`film-companion-toolchain/`](./film-companion-toolchain/) | The tools that turn a film companion's manifest into a Twee story, an HTML page and a receipt, and the Twine story format the kit carries for it, Miadi Companion, with Chapbook's engine inside: one lock for Tweego, Chapbook, that format and the optional Twine editor, three renderers compared by measures, commands and a skill for Claude Code and Codex, installs agreed by a host's owner (specified 2026-12-22, the format and the command built 2026-12-26; the companion itself is in jgwill/Miadi `rispecs/film-companion/`, jgwill/Miadi#1309) | #257 |
| [`film-of-the-day/`](./film-of-the-day/) | At the end of a day, a companion makes a short private film of what changed for a person, with a page beside it, or says why there is none: what it reads, what makes a day worth a film, who does what, and the decision "is there a film today" (draft of 2026-12-24, one film made by hand) | #314 |
| [`gemini/`](./gemini/) | Guidance for rispecs that may become Gemini CLI extensions (`AGENTS.md`) | #31 |
| [`github-participation/`](./github-participation/) | Portable native Hermes GitHub issue participation: operator-owned identities and repository scope, mention/assignment activation, continuing issue sessions, verified replies and bounded optional actions (specified with drawings; README-only plugin stub, not installable) | jgwill/miadi-orchestration-kit#295 |
| [`hosted-witness-service/`](./hosted-witness-service/) | `miadi-hosted-witness`: a witness seat hosted on a relative's machine that watches their sessions from the capture, lands their work, keeps their feedback verbatim and sends the next step to the factory as a decision (specified, not built; prototype run with Jerry, 2026-11-04) | #138 |
| [`medicine-wheel/`](./medicine-wheel/) | Medicine Wheel as a harness-neutral orchestration substrate: Four Directions, Fire Keeper gates, ceremony context | #36 |
| [`mia-episode-companion/`](./mia-episode-companion/SPEC.md) | The episode-bound Claude Code companion hears a checked take and returns an edited reply | #168 |
| [`miadi-companion/`](./miadi-companion/SPEC.md) | One companion that a person opens on a work, at any stage, and that brings in Mia, Orpheus or another when that helps: six steps, with the common part of all companions inside the third. The first step is [`directions.spec.md`](./miadi-companion/directions.spec.md): what was asked for a film and what was done, kept in the film's record, with its states and its command (2026-12-28, the other steps not built) | jgwill/miadi-orchestration-kit#394 |
| [`miadi-edge-case-collector/`](./miadi-edge-case-collector/) | The edge case collector: accountable collection of use and edge cases, with credit (`STCGOAL.md`, not yet specified) | — |
| [`miadi-storyweaver-orchestration-kit/`](./miadi-storyweaver-orchestration-kit/) | A Copilot-first storytelling orchestration kit: agents, skills, review gates, story artefacts | #9 |
| [`model-routing-orchestration/`](./model-routing-orchestration/) | OpenClaw model-routing study: model tiers, routing policy, fallback behaviour | #15 |
| [`music-for-a-film/`](./music-for-a-film/) | A film asks JamAI or Orpheus for its music and gets back a sound and a cue sheet, also when a person played it and no score exists: a time for each bar, its doubts, and whether the film may rely on it. When a person's recording may be in a film, inside a ceremony and outside it (specified 2026-12-27, with a validator and an invented example, not built) | jgwill/miadi-orchestration-kit#224 |
| [`openclaw-runtime-patterns/`](./openclaw-runtime-patterns/) | OpenClaw runtime abstraction, durable workflows, CLAW/gaia topology, model-swap survival, session isolation | #15 |
| [`orchestration-plugin-recommender/`](./orchestration-plugin-recommender/) | A helper that asks an LLM which Copilot plugin directories to load for a work context | — |
| [`orpheus-episode-companion/`](./orpheus-episode-companion/) | A musical companion in a Chronicle episode: the mia-episode-companion loop with the atelier's method (#44) on the @miadi/ava8 packages, identity from jgwill/orpheus, three context sets and an ERD (proposal, 2026-11-29). Where it runs and how several devices record for it (proposal, 2026-12-16) | #44 |
| [`pde-loop-closure-orchestration/`](./pde-loop-closure-orchestration/) | How agents, plugins and launch scripts consume miaco's PDE provenance instrument (proposed draft) | #35 |
| [`permission-scoping-orchestration/`](./permission-scoping-orchestration/) | Least-authority boundaries, capability amplification checkpoints, human review gates for OpenClaw-style runtimes | #15 |
| [`security-remediation-orchestration/`](./security-remediation-orchestration/) | Security-hardening work that starts in a live issue folder, extracts reusable patterns, and exports them as Miadi waves | jgwill/Miadi#263 |
| [`server-and-client-agents/`](./server-and-client-agents/) | Server agents (an account on a host, read from `local_accounts`) and client agents (the factory's API and connector only): what each holds, its permissions and its records on the wheel; a chronicle plugin for each, with the server agent's skills leaving `/etc/claude-code`; each host's inventory on the wheel and its keeper; a Codex mission brief built with Jev (planned 2026-12-10, Episode 594, not built) | jgwill/Miadi#1264 |
| [`session-exit-reasons/`](./session-exit-reasons/) | Why sessions end before their work is done: the person's reason at exit or later, `miadi-hooks-interpret exits`, a pass that turns recurring reasons into proposed changes and counts their recurrence (specified, not built, 2026-11-19) | #56 |
| [`session-trust/`](./session-trust/session-trust.spec.md) | What a session recorded stays private to its account, and a relation or a ceremony seat opens it through one door. Hermes sessions first, starting from Iris's (proposed 2026-12-26, Episode 583, not built) | jgwill/miadi-orchestration-kit#345 |
| [`witness-team-interface/`](./witness-team-interface/) | Reference for a later phase: what an MCP of the T1 witness would carry for other teams and other hosts, classified from the Miadi Chimera Factory connector's tools (Episode 568) | — |
| [`workspace-sync/`](./workspace-sync/) | A workspace written from several hosts stays committed, integrated and pushed without a person sorting it: five services named, the first slice (the two inventory writers integrate before they push, under one lock) specified, not built (draft, 2026-11-14, Episode 290) | — |
