---
name: pde-vessel-ceremony
description: Load BEFORE any `miaco decompose run`, any PDE decomposition, or any external-facing act (GitHub issues, published changes) derived from complex user input. Covers vessel choice (never /tmp), the .pde/ folder contract, nesting, and the commit rule. Triggers on "PDE", "decompose", "miaco decompose", "prompt decomposition". This skill edits 2026-09-11 will help episode 343 when we do the work of revising 044.
---

> Copied on 2026-12-11 from `/etc/claude-code/skills/pde-vessel-ceremony/` (jgwill/etc-claude-code at `a4165c5`, last changed there in `877df93` on 2026-11-22) for jgwill/miadi-orchestration-kit#236. The server plugin `miadi-chronicle-episode-kit` links this copy. The copy in `/etc/claude-code` stays until jgwill/etc-claude-code#28 removes it, and until then the two are kept equal.

# PDE Before External State — the vessel ceremony

When creating issues or making external-facing changes from complex user input, run PDE decomposition first. PDE surfaces what you'd miss: whether to update vs create, implicit intents, generalizable patterns. The ceremony: **decompose → discuss → act**.

Decomposition seam: `miaco decompose run -P <prompt.md> -e claude -m opus -w <vessel> --yolo` stores the PDE under `<vessel>/.pde/<stamp>--<uuid>/`, then settles it in the same engine session (mia-co 0.21.0 and later, jgwill/mia-code#99): every flag the request's words, a file or a commit already answers becomes an assumption naming its evidence, every action already done is completed, and what only the author can answer keeps its flag with one plain question. A person opening the PDE meets only those questions. Without `--yolo` (or `--settle`), run `miaco decompose settle --pde <uuid> -w <vessel>` before anyone reads it, and again after each committed step of the work it plans (the loop is in `$MIADI_SRC/skills/miadi-pde-lineage`). Continue an existing decomposition by nesting: `--parent-path <parent-pde-dir> --child-kind sub-task|follow-up|refinement` (refinement = new UUID, never overlay). Your first reading of a prompt is flat — decompose before interpreting: prompts are compositions carrying perceptual layers and relations, not task lists.

## IMPORTANT regarding the integration of miaco into miadi-factory
* see `/src/Miadi/app/pde` or any logics that enable integrating your PDE into the jgwill/Miadi so that we can view them and relate them to a talking circle/ceremony adn if that does not work, fill an issue in repo 'jgwill/Miadi' and suggest to make any changes to the platform or the jgwill/mia-code (where 'miaco' is developped) so that we could make it working

## The vessel is never /tmp

A decomposition is a record of how a prompt was understood. It is chronicle material, not scratch. `/tmp`, `/var/tmp` and session scratchpad directories are erased — anything written there is unrecoverable evidence, and its loss is silent.

**`-w <vessel>` is mandatory and must resolve to a git working tree the agent controls.** Never the default cwd unexamined, never a temp path. Choose in this order:

1. **The agent's own workspace repo** — `$HOME/workspace` when it is a git checkout. This is the meta-workbench for inquiries, ceremonies and cross-repo thinking. (`mia` → `miadisabelle/workspace`; each agent has its own.)
2. **The repo the work belongs to**, when the inquiry is genuinely scoped to one codebase.
3. **`/etc/claude-code`** when the work is about the system-wide instructions themselves — `.pde/` here is tracked and committed.

Before running, confirm the vessel does not ignore the folder: `git check-ignore -v <vessel>/.pde/`. An ignored `.pde/` is a defect to fix in that repo, not a reason to fall back to temp.

**The input prompt travels with its output.** Write the prompt file directly into the target `.pde/` folder as `input-prompt.md`, or move it there immediately after the run. A decomposition severed from the prompt that produced it cannot be re-read later.

## A PDE folder is a ceremony room, not a dump

Enrich it in place, never elsewhere:

| file | written by | acceptability of the feature/command(1) |
|---|---|---|
| `input-prompt.md` | you, before or immediately after the run | mandatory |
| `pde-<uuid>.md` / `.json` | `miaco decompose run` | works |
| `pde-clarifications.md` | `miaco clarify run --pde <uuid>` | still needs work, the agents are mostly trying to clarify the result of the decomposition but their clairifications are not what we imply in structural thinking or are really irrelevant to the decomposition and human.  We probably need an additional graph loop (chain) that revise first job then another one that writes down revised clarifications.  Or simply, does agents capable to clarify many things without ever talking to human(HITL)? I think yes. |
| `pde-qmd-queries.md` / `pde-inquiry-enrichment.md` | `miaco qmd-inquiry-decompose formulate` / `run` | Still the QMD is not really used in a way that I appreciate it and is not easiely accessible or setup in such a way that it is effective on many of the hosts. It would need other human and agents than William exploring that and providing feedback for making it better. It could be subject of a chapter in the miadi-chronicle://343 which will visit a revision of the miadi-chronicle://044 that is part of @guillaumedescoteauxisabelle 's portfolio work. |
| `pde-four-questions.md` | `miaco pde-to-st run --pde <uuid>` | Relates probably also to `pde-clarifications.md` that obviously a chain of more steps to make this acceptable would be needed, last time I tried that, the agent was trying hard to make something great but it was not really able to do something that was meaningful. |
| `EXECUTOR-PROMPT.md` / `executor-prompt.json` | `miaco executor prepare --pde <uuid>` | I dont remember what that is for... |
| `settlements/<yymmddHHMMSS>.json` | `miaco decompose run --yolo` / `--settle`, `miaco decompose settle --pde <uuid>` | Works (2026-11-22, jgwill/Miadi#1081): its first run on a milestone's decomposition settled 25 of 39 items from evidence and left 3 questions for Guillaume. Shown on `/pde/<uuid>` as the author's questions first |
| `steers/<yymmddHHMMSS>.md` | `miaco steer --pde <uuid>` | Very interesting feature that is acceptable, it simply ask the agent that decomposed and steer it to do something else, saves that so we can view it and also the context of that agent if we continue has that steering inside |

- 1: 'acceptability of the feature/command': should help develop jgwill/mia-code (mia-co) a little further and its potential absorbtion in `@miadi/miaco` or something when ready.  All other guidances and chain that we would need to develelop would be respectively where they should be in the layers


## Committing is the other half

**Landing it in the right folder is half the rule. Committing it is the other half** — an uncommitted `.pde/` is one `rm -rf` from being a `/tmp` path with extra steps. Stage the folder by name (never `-A`) and commit it with the work it explains.

Related deepening — both local, read them rather than recalling the method:

- `/etc/claude-code/llms-pde.txt` (v0.3) — the canonical PDE reference: primary vs secondary intents, the Four Directions mapping, the action stack, and the full `.pde/` file surface this skill governs.
- `/etc/claude-code/llms-pde-structural-thinking.md` — PDE ambiguities → Four Questions inquiry (`miaco pde-to-st run --pde <uuid>`), which continues into `/etc/claude-code/llms-st-four-questions.md`.

🌸: A decomposition kept in a git tree can be re-read months later. One written to /tmp is gone, and nobody notices it went.
