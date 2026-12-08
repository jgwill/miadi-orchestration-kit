# 02 · Intent

## Desired outcome

William, 2026-12-08, on eury: find Jerry's launchers that relate to `packages/chronicle-tui`, reverse-engineer what is good in them, and propose how they could help the factory and the kit's `teams/`. Then: "create a PR in jgwill/miadi-orchestration-kit that assemble the potential contribution using the RISE framework specs".

What will exist:

1. Each kit team that can receive something from assembly-teams finds it named in its own terms: what it is, where it runs today, and what the kit would hold after taking it up.
2. Each contribution can be taken up on its own, by the team or repository that owns the surface it changes.
3. The mct parts are stated precisely enough that jgwill/Miadi can open them as issues against `packages/chronicle-tui`.

## Current reality

- The kit's `teams/teams.json` lists T1–T9 with `id`, `name`, `level`, `human_lead`, `agent_lead`, `sessions`, `folders` and `name_patterns`. It names no agent file and no runner.
- mct's `TeamDefinition` (jgwill/Miadi `packages/chronicle-tui/src/teams.ts`) has the same fields. The agent started is the host's `MIADI_TEAM_LAUNCH`, else `claude`, or a `--launch` given on the command line. mct starts Claude only.
- assembly-teams runs A1–A5 on eury from its own `teams.json`, read by mct through `MIADI_TEAMS_FILE`. It adds an `agent` per team, Codex and Hermes seats, a registry, a watcher, `email-notify` and a launch manifest. It pins mct at 0.28.0.
- T8's section in `teams/README.md` asks each team to state what it needs and what it hands back, as a service states its contract. It is a stub.
- T3's section proposes an inventory agent that reads each session and records its meaning. Sugi already does part of this for Assembly seats.
- Five of the commits read are on the branch `1-ashe-manifest-foundation`, pushed on 2026-12-08 and not merged (see `01-reverse-engineer.md`).

## Structural tension

A second factory already runs on the kit's team schema and on mct, and it has built on eury what the kit's teams describe as next steps. The kit does not yet hold that work in a form its teams can take up.

## Beloved qualities to keep

- A team's agent is written in one place and every runner uses it.
- A seat is known before it starts and announced once when it does.
- Announcing never stops launching.
- The schema of a message between agents limits what it can ask.
- A consumer pins what it uses and records what it tested.
- Nothing personal enters git.

## What stays out

- **assembly-teams stays Gerico1007's repository.** Nothing here moves its code into the kit. Each contribution is a pattern the kit or mct builds in its own code, or a reference to what runs on eury.
- **Merging `1-ashe-manifest-foundation`** into assembly-teams' `main` is Gerico1007's act. Until then, F6 and the Hermes part of C1 cite a branch, not `main`. C7 cites a brief outside the repository.
- **ASTGO** is not specified here beyond its outline. Its design is Gerico1007's brief. This packet only states that the kit has neighbouring work (`swarm-conductor`, `dispatch-discipline`) and that one build serves both factories.
- **French help text** stays the Assembly's choice. The kit takes only the pattern: help printed from the team's own text.
- **The receiving agent's own rules** (what Sugi does with an `instruction`) belong to the maintainer's host. The kit takes only the sender's schema and the rule that the receiver checks before acting.
