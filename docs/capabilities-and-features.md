# Capabilities and Features

How to say what a repository gives, in words a person and an agent both read, and how that joins what the platform can do. The method and its tool belong to the Medicine Wheel Developer Suite. This page gives the words and the order of work. The sources at the end hold the detail, and when this page and one of them disagree, the source wins.

## The words

| Word | What it is | Where it is written |
| --- | --- | --- |
| **platform capability** | Something the platform can do for someone, for example "publish a prototype to an episode". It is named once, `capability:<slug>`, in at most 55 words. | `capabilities.jsonl` in an owner's hub |
| **what a repository provides** | Its packages, its command lines, its skills, the decisions its code makes, its apps and its plugins. One row each, with the address `miadi-capability://<owner>/<repo>/<kind>/<name>`. | `.miadi/capabilities.jsonl` at the root of the repository, committed with its code |
| **feature** | Something a reader observed a repository do, `feature:<owner>/<repo>#<slug>`. A prototype is read for its three core features. | `features.jsonl` in an owner's hub |
| **realizes** | The join. A feature, or a row of what a repository provides, names the platform capability it realizes. | on the feature or on the row |

In one sentence: a capability is named once for the platform, and a feature is how one repository realizes it.

The join is what makes an inventory a map. When two repositories realize the same capability, the map shows both as a relation to name between them, never as a conflict.

## Describe your own repository

You need git and Node 19 or later. No account, no registry and no server. Where the package is not installed, write `npx -y @medicine-wheel/developer-repository-mapping` in place of `mw-repomap`.

1. Commit your work. The scan reads the last commit, not the working tree.
2. Scan, then read what it found and what it warns about:

   ```bash
   mw-repomap capabilities scan --check     # exit 1: the file is missing or behind the code
   mw-repomap capabilities scan --write     # writes .miadi/capabilities.jsonl and commits nothing
   mw-repomap capabilities show             # what the repository provides
   ```

3. State what only a person or an agent can say, in 55 words at most, signed:

   ```bash
   mw-repomap capabilities state skill/greet "Says hello to whoever runs it." --by Ava
   mw-repomap capabilities state cli/mytool --realizes capability:say-hello --by Ava
   ```

4. Check again, then commit the file alone, by its path:

   ```bash
   mw-repomap capabilities scan --check
   git add .miadi/capabilities.jsonl && git commit -m "what this repository provides"
   ```

A clone names its repository from its `origin` remote. Without one, add `--repository <owner>/<name>` to `scan` and `show`.

A rescan keeps every row a person or an agent stated, and changes nothing when the repository did not change.

## Something specified and not built yet

A row can exist before any code provides it. State it at the stage `specified`, with the file that specifies it:

```bash
mw-repomap capabilities state decision/read-a-file \
  "Decides whether a session reads a file before it answers." \
  --by Ava --stage specified --specification docs/read-a-file.md
```

The stages are `specified`, `prototype`, `implementation`, `released` and `retired`. Whoever states a stage signs it and says what it rests on.

## Decisions

A `decision` row is one decision the repository's code makes. An example is `miadi-capability://jgwill/Miadi/decision/miadi.claude_model_routing`: which Claude Code model a new mission launches on. The scan finds a decision only where a reader was written for that repository's file. Any other decision is stated by hand, as in the example above. On 2026-12-03 the scan (0.27.22) did not read a decision model written as a `.dmdf.json` file.

## Share it with others

An owner keeps a hub: the folder `.miadi/repository-mapping/` in the repository named after them (`<owner>/<owner>`). It holds the platform capabilities, the features, the relations, and an index of what each of the owner's repositories provides. Others read a hub from GitHub, with no service in between.

## Sources

- The two skills shipped in the package: `mw-repomap skill show capability-mapping` (a repository's own file) and `mw-repomap skill show capability-hub` (an owner's hub). `mw-repomap skill install --all --dir <folder>` puts them where an agent loads skills.
- [`@medicine-wheel/developer-repository-mapping`](https://www.npmjs.com/package/@medicine-wheel/developer-repository-mapping): the package and its README.
- In [`jgwill/medicine-wheel`](https://github.com/jgwill/medicine-wheel): `rispecs/developer-suite/repository-mapping/capabilities.spec.md` and `repository-mapping.spec.md`.
- This repository's own file: [`.miadi/capabilities.jsonl`](../.miadi/capabilities.jsonl).

Checked on 2026-12-03 with `mw-repomap` 0.27.22. The commands of "Describe your own repository" and of "Something specified and not built yet" were run in a new repository holding one package, one command line and one skill.
