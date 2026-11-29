---
name: repository-capabilities
description: Know which repository a session is in and what that repository provides, and write it down where any hub can read it - the repository's own .miadi/capabilities.jsonl (packages, commands, skills, decisions, apps, plugins), each row with a statement of at most 55 words, its stage, its specifications, its issues, its episodes and the systems that draw it. Use when arriving in a repository, when asked what a repository offers, "capability mapping", "repository mapping", "mw-repomap", "capabilities.jsonl", "miadi-capability://", or when a release, a new skill, a new plugin or a new RISE system changes what a repository provides.
---

# Repository capabilities

A repository says what it provides in a file committed with its code. Whoever clones it,
person or agent, knows what it offers without a registry, an account or the Factory. A hub
reads that file. The wheel projects it.

The tool is `mw-repomap`, from `@medicine-wheel/developer-repository-mapping` (0.27.19 or
later for format version 4: plugins, components, systems). Without a global install:
`npx -y @medicine-wheel/developer-repository-mapping <command>`. Check the tool against this
text with `mw-repomap capabilities --help`. The tool decides when they disagree.

## Three places, three owners

| What | Where | Written by |
|---|---|---|
| what one repository provides | `<clone>/.miadi/capabilities.jsonl` | `mw-repomap capabilities scan --write`, then a person or an agent with `capabilities state` |
| what each of an owner's repositories is: lifecycle, purpose, relations | `<owner>/<owner>/.miadi/repository-mapping/` in the owner's hub clone | `mw-repomap init`, `observe`, `move` |
| which agent sessions worked in which repository | the witness team's session inventory, joined by `@miadi/relational-git-repository-mapper` (`miadi-repomap`) | T1, the inventory keeper |

The jgwill meta hub is `/workspace/repos/jgwill/jgwill/.miadi/repository-mapping/` (jgwill/jgwill@7332781,
2026-11-28): the 207 public jgwill repositories, every row `pending`. `miadi-repomap` reads it
when `MIADI_REPOSITORY_MAPPING_HUB` names the clone (exported in `/opt/binscripts/etc/bash_env_common`
on hosts that have it). jgwill/jgwill is public, so private repositories have no rows there;
where they will live is jgwill/medicine-wheel#186. Until then `miadi-repomap` reads a private
repository such as jgwill/Miadi as "no mapping yet" and still lists its sessions.

To add or revise a repository's row: edit `repositories.jsonl` there (purpose at most 55 words,
`statedBy` your id), `mw-repomap observe <clone> --dir /workspace/repos/jgwill/jgwill --write`
for its git reading, `mw-repomap move <owner/name> <event> --by <who>` for its lifecycle, then
`mw-repomap validate /workspace/repos/jgwill/jgwill --local` (0 errors) before committing the folder.

## Arriving in a repository

1. `git -C <clone> remote get-url origin` gives `owner/name`. Use `git -C`; never `cd` into another repository.
2. `mw-repomap capabilities show <clone>` reads HEAD: the repository's own file first, and what the commit's files say beside it. "it holds no capability file" means nobody wrote one yet.
3. Each row has an address, `miadi-capability://<owner>/<repo>/<kind>/<name>`. Episodes, issues, inquiries and circle turns cite a capability by it.

## Writing or refreshing the file

1. **Commit first.** The scan reads the commit (`HEAD`, or `--ref`) from git objects, never the working tree. A skill or a package that is not committed is not seen.
2. `mw-repomap capabilities scan <clone> --check`. Exit 1 means the file is behind the code. Then `--write`.
3. **Read what it found before stating anything.** Packages come only from the root `package.json` `workspaces` or from `pnpm-workspace.yaml`. A repository whose packages sit in folders with neither file shows its skills and no package. jgwill/smcraft was in that case. Declaring the folders in a root `pnpm-workspace.yaml` worked around it, since no build there uses pnpm; a declaration that belongs to the capability file is jgwill/medicine-wheel#185. That is a change to the repository: say so in its own commit, and check first that the repository's builds ignore the file.
4. **`needs-resolution` with no statement** means the file's own description is over 55 words. State one: `mw-repomap capabilities state skill/<name> "<at most 55 words>" --by <who>`. A statement signed by anyone but the scan stays through every rescan.
5. **What only a person or an agent says**, never the scan:
   - `--stage <specified|prototype|implementation|released|retired>` with `--stage-grounding` (`npm:<package>@<version>`, a commit, `owner/repo#n`)
   - `--specification <path|rise://…|https://…>`, `--issue owner/repo#n`, `--episode miadi-chronicle://n`
   - `--achieves "<at most 55 words>"`: what it is for, where the statement says what it is
6. **Written down, not built:** `--stage specified --specification rise://<owner>/<repo>/<path>@<commit>` adds a row no code provides yet. A spec on an unmerged branch is pinned by its commit.
7. **A plugin:** `mw-repomap capabilities state plugin/<name> --path <folder> --by <who>`, then rescan. The folder needs an install manifest that names it. The scan lists its skills, agents, commands, hooks and MCP servers as components.
8. **A system (RISE 2.3.0):** `--system rise://<owner>/<repo>/rispecs/<topic>/<topic>.sysdf.json@<commit>`. `mw-repomap capabilities map <clones> --design` follows it to its drawings, read from git at that revision. The drawings are made with the stateloom tools (plugin `miadi-stateloom`).
9. `scan --check` again: it must say the file is up to date. Commit `.miadi/capabilities.jsonl` alone, by path, and push.

## Signing

`--by` names who said it. An agent signs with its model id (`claude-opus-5-5`), the
convention in jgwill/miadi-orchestration-kit and jgwill/Miadi. A person signs with their
name. Every row starts `pending`. A row is `affirmed` only when a person read it, and an
agent never records that for them.

## What the scan never does

It never commits or pushes, never guesses an app (a person names its folder with `--path`),
never lists a private package as provided, and never writes a version or a commit into the
file: a reader takes those from the commit it reads.

## A map across clones

```bash
mw-repomap capabilities map --root /workspace/repos/jgwill --out map.jsonl          # what each provides, who consumes what
mw-repomap capabilities map <clone>... --design --json                              # with each capability's systems and drawings
miadi-repomap capabilities jgwill/smcraft                                           # the same rows beside the sessions that worked there
```

## Worked cases

- **jgwill/smcraft, 2026-11-28.** First file (`cf55594`). The scan found 13 skills and no package. `pnpm-workspace.yaml` declared the 11 folders (`0a1886b`), then 30 rows. The 13 skills were stated in 55 words or fewer, the 10 packages stated `released` with their npm versions and rispecs, and the decision model's skill added at stage `specified`, pinned to rispec 85 on its branch.
- **jgwill/miadi-orchestration-kit#168.** 98 skills (`c7e800d`), then the companion and film plugins with their components and pinned systems (`b517d43`).
- **jgwill/Miadi#1059.** An app at stage `prototype`, with where it is hosted and how a change reaches it.

## Related

- The format and its rules: `rise://jgwill/medicine-wheel/rispecs/developer-suite/repository-mapping/capabilities.spec.md`
- `@medicine-wheel/developer-repository-mapping` README; `@miadi/relational-git-repository-mapper` README (jgwill/Miadi `packages/relational-git-repository-mapper/`)
- Episode 568 (miadi-chronicle://568), where the Capability Registry was decided
- RISE 2.3.0, *Toward 3.0* (`/etc/claude-code/llms-rise-framework.txt`): a specification names the capability it draws, and the capability names the specification and its system
