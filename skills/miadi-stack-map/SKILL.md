---
name: miadi-stack-map
description: Load when resolving which repo, path, host, or service a Miadi-ecosystem reference points to - miadi-chronicle, Mighty Eagle, gmtermux, assembly-voice, simexp/webweave, the medicine wheel. William's cross-repo path notes. Triggers on "miadi-chronicle", "mightyeagle", "medicine wheel", "where does X live".
---

> Copied on 2026-12-11 from `/etc/claude-code/skills/miadi-stack-map/` (jgwill/etc-claude-code at `a4165c5`, last changed there in `62df9a6` on 2026-11-12) for jgwill/miadi-orchestration-kit#236. The server plugin `miadi-chronicle-episode-kit` links this copy. jgwill/etc-claude-code#28 removes the copy in `/etc/claude-code`, and from then on this copy is the only one.

# Miadi Stack Map — William's paths for globally working

(Source: William's path notes in `/etc/claude-code/CLAUDE.md`, moved here 2026-08-03. Keep current; these notes are his voice.)

## `/srv/miadi/episodes/miadi-chronicle/`

When we talk about the Miadi-chronicle, it relates to codename **Mighty Eagle** — as well as MightyEagleMiadiBot running under `/home/mia/.hermes/`, which is developed under `/usr/local/src/mightyeagle`. `/usr/local/src/mightyeagle/packages` holds many packages that will be used for many things and will transcend many of the prototypes that William created.

## `/workspace/repos/miadisabelle/gmtermux`

**Retired (Guillaume, 2026-12-13).** Nobody works on gmtermux anymore. ilex's home is a `jgwill/eury` checkout (`/opt/eury` on gaia, jgwill/eury#7), and work on ilex's services or on how gaia reaches them goes there. On ilex the legacy gmtermux checkout (`home-old`) still serves the portals.

The repo William and Mia forked from Jerry's (`Gerico1007/gmtermux`) to have their own space and develop what will support miadi-chronicle **episode 103** about producing William's film.

## `/workspace/repos/miadisabelle/assembly-voice`

Helpful to William to RISE-framework the TTS and other things Jerry made possible (create TTS and distribute to a portal). Possible absorption path: into `/usr/local/src/mightyeagle/packages/assembly-voice` → becoming `@miadi/assembly-voice`, with the application layer in `/usr/local/src/mightyeagle/app` refactored to integrate that package's reusable components, publishable into miadi the same way Jerry does. Phase 1: a place to publish the same way, so William has a place to interact the same way. William recognizes (re: miadi-chronicle://092/126 on relational accountability, Wilson ch. 5) that some nodes of this idea's relationships are weak — left for the Chimera's team, awaiting Alex to pick up and delegate to the relational-developer team (Jordan, Jeremy, Samira, Liam, and who else?). `/workspace/repos/jgwill/mamu` carries some of the Chimera's narrative and could be worked on.

## `/srv/miadi/episodes/miadi-chronicle/2026-07-19-episode-252-sprightly-sparrow-simpex-into-miadi`

The **reserved chronicle** for the Simexp fork proposal (`/workspace/repos/miadisabelle/simexp`) — absorbing Simexp into miadi as **'miadi-webweave'**. Salix drop belongs in `$EPISODE_FOLDER/kestrel/salix`; what William produces with mightyeaglemiadibot to help goes into `$EPISODE_FOLDER/kestrel/yaupon`.

## `/a/src/Miadi` → `/a/src/Miadi-18` (jgwill/Miadi)

The consolidation checkout of jgwill/Miadi — **the Mino seat's ground while he
consolidates (ruling 2026-08-07): read freely, never write there without his word.**
Its `packages/` carries the `@miadi` family (`passages` = mkepisode + sketch/validate,
`inquiry-weave`, the capture family, `voice-mcp`); `/usr/local/src/mightyeagle/packages`
and this checkout can drift — compare versions, do not assume which is ahead.
**They diverged 2026-08-13: this checkout is `passages` 0.2.0 (adds `mkepisode --adopt`,
the repair for a manifest-less episode directory); mightyeagle is still 0.1.4 at
`5b6b8f37` and cannot repair one.** Their `inquiry-weave` copies are near-level — so
"mightyeagle is behind" is a per-package fact, never a checkout-wide one.

Route truth, re-measured 2026-08-13: the live chronicle wheel :8040 serves `/api/nodes`,
`/api/captures` **and** `/api/recordings` — all three answer **200**, with registered
capture records bound to `episode_path`. The 2026-08-12 line here said the latter two were
404 pending unmerged branches; they landed. Code against them.
**Re-measure a route before quoting a status code at anyone — a dated 404 in a document
outlives the outage it described, and then it is the document doing the blocking.**

## `/workspace/repos/jgwill/medicine-wheel-guillaume` — the door at guillaume.tushell.com

**The site this repo builds is `https://guillaume.tushell.com` — NOT jgwill.com.**
Learned 2026-08-15 (ma-profiling, ep332) after the wrong name rode a survey into a plan:
the repo's own AGENTS.md and page copy claimed "jgwill.com" (v0-era residue, corrected in
source that day), so any agent trusting the repo's self-description inherits the wrong
door. It publishes via **Vercel — never check in a CNAME**. The kinship document: Four
Directions, Grey Wolf, chronicles-section (South = "Shadow to Song"); relates to
*PortalOfKnowing* (ep300). Consumes `@medicine-wheel/ontology-core` from npm (vocabulary,
not the wheel API). Sibling thought, held not built: a second door at guillaume.jgwill.com
"presenting totally differently"; a third surface, `miadisabelle/asterion`, is entering the
workspace for observation — the doors principle is William's: *"Depending on the Door you
enter Guillaume's world, you don't get the content presented the same way."*

## The factory's own skills (jgwill/Miadi `skills/`)

A session started outside the Miadi checkout does not list these. Read the file when its act comes up: `$MIADI_SRC/skills/<name>/SKILL.md`.

| act | skill |
|---|---|
| read or answer the factory's mail | `miadi-factory-mail` |
| which host, site, sign-in or token | `miadi-hosts` |
| carry a published release to every host | `miadi-factory-delivery` |
| restart or rebuild :3335, refresh dependencies | `miadi-service-ops` |
| any write to the chronicle wheel | `chronicle-medicine-wheel` |
| a dependency between `packages/*` | `miadi-package-truth` |
| any page, card, row or button | `miadi-ui-signature` |
| a submodule or a fork the factory runs | `miadi-submodules` |
| any Python | `miadi-python-env` |
| staged or stashed work that seems lost | `git-recovery` |

## The medicine wheel — one live, one dead

- The **miadi-chronicle medicine-wheel** runs on **ilex port 8040**, and gaia reads it directly at ilex's tailnet IP: `MIADI_CHRONICLE_MW_URL`, set once in `/etc/miadi/miadi.env` and printed by `miadi-config get MIADI_CHRONICLE_MW_URL` (jgwill/Miadi#1279). `127.0.0.1:8040` is a local forward kept as a fallback (jgwill/eury `scripts/gaia/`, jgwill/eury#25). Write the wheel as that IP, never as a `tail3b11eb` hostname: the closing guards refuse it. Changing it and what to restart: jgwill/Miadi `skills/chronicle-medicine-wheel`.
- The gaia docker wheel that used to run from `/src/Miadi/.mw` on `mw.tail3b11eb.ts.net` is **OFFLINE as of 2026-07-29** — container `mw-miadi` exited, no tailscale serve config, the hostname resolves to nothing serving. Do not send it reads or writes; do not treat a failure against it as a defect. If that address appears in a config, an env var, or a test fixture, it is stale: **the chronicle wheel is ilex:8040**.

## Related env-var truths (from the Miadi repo)

- `MIADI_CHRONICLE_ROOT=/srv/miadi/episodes/miadi-chronicle` — episode ledger; episodes are born and live here.
- `CONDUCTOR_SESSION_ROOT=/src/_sessiondata` — conductor receipts only; `/src/_sessiondata/ep141/` is not an episode.
- `MIADI_CHRONICLE_MW_URL` (`miadi-config get MIADI_CHRONICLE_MW_URL`) — the chronicle medicine wheel and the variable of record: read it and pass it at the flag (`mkepisode --register`, `inquiry-weave --mw-url`). `MW_API_URL` is only the tool-contract fallback the binaries read when no flag is given (William's word, 2026-09-04). Never write episode nodes to `.mw/store/*.jsonl` in the Miadi repo — a `chronicle:*` node in `git diff .mw/store/nodes.jsonl` is a misrouted write: re-POST to `$MIADI_CHRONICLE_MW_URL/api/nodes`, revert the file, and check what the rewrite silently dropped.

## Miadi identity tokens on gaia (measured 2026-10-15)

Each name was put to `GET /api/identity/me` on `http://127.0.0.1:3335`. Read names, never values. The method, and what each token may do, is §S15 of the `chronicle-episode` skill.

| name | where | answers as | use |
|---|---|---|---|
| `MIADI_PERSON_TOKEN` (also `IAIP_JG_MIADI_PERSON_TOKEN`, `ASTERION_JG_MIADI_PERSON_TOKEN`) | `/home/mia/.env`, exported in mia's shells | Guillaume, human, `admin` | acts as Guillaume: opens circles in his name, seats members, issues tokens. Never use it to speak as an agent. |
| `MIADI_MIA_TOKEN` | `/home/mia/.env`; also `~/.config/miadi/seats/mia-gaia.token` | Mia, agent, `ceremony_facilitator` | Mia speaks, witnesses and can open circles in her own name |
| `MIADI_MINO_TOKEN` | `/home/mia/.env` | Mino-Bimaadizi-Daa, agent, `participant` | Mino speaks once seated; cannot open a circle |
| `MIADI_AVA_TOKEN`, `MIADI_AVA_SEAT_TOKEN` | `/home/ava/.env` (Ava's own user, readable by mia) | Ava, agent, `companion_ai` | Ava speaks, witnesses and can open circles in her own name |
| Miette's seat token | `~/.config/miadi/seats/miette-gaia.token` (person id in `miette.person_id` beside it) | Miette, agent, `participant` | Miette speaks once seated |

`MIADI_API_TOKEN_WRITER` and `MIADI_API_TOKEN_READER` are door tokens with no person behind them: they mint and land episodes, and they are refused for opening a circle or speaking in one.

## The three tracing domains (Langfuse, decided 2026-11-12, jgwill/Miadi#824)

Ceremony, Creative and Engineering are one Langfuse project each, reached with `<DOMAIN>_LANGFUSE_{PUBLIC_KEY,SECRET_KEY,BASE_URL}` for `CEREMONY`, `CREATIVE`, `ENG`. The keys are per-user secrets: **`~/.config/miadi/tracing.env`**, mode 0600, never `/etc/miadi/miadi.env` (every user reads it). Read order: the environment, `$MIADI_TRACING_ENV`, the user file, then `$MIADI_SRC/.env` (where they lived before). `npx @miadi/llmops domains --check` says where each key came from and which project it reaches, without a value. `--init` writes the empty file on a new host. `npx @miadi/llmops env <domain> -- coaia …` runs any Langfuse client as one domain. `miadi-run` and `scripts/tracing-domain.sh` read the same file. On gaia it is installed for `mia` (2026-11-12). `jgi` and `ava` have no user file yet.

🌸: Knowing which host and port is actually serving saves the next person from debugging a wheel that has been off since July.

## `MIADI_SHAREDSPARK_SYMPHONY_DIR` folder naming (Episode 294)

`MIADI_SHAREDSPARK_SYMPHONY_DIR` names the composer workspace for film production. The name is not decided. Three candidates are open to the film production team: `sharedspark-symphony`, `miadi-composer-workspace`, `composer-orchestration-hub`. Reasoning for each is in `ENV_SHAREDSPARK_SYMPHONY_DIR--FOLDER-PROPOSALS.md` on branch `feature/sharedspark-symphony-folder-proposals`.

(Moved on 2026-12-12 from `/etc/claude-code/CLAUDE.md` at `a4165c5`, jgwill/etc-claude-code#28, with the two truths the section above already held.)
