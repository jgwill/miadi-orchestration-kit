# 06 Specify: a mission brief for a Codex seat

Guillaume, take 261210221322: Codex used with "Jev and this intelligence when you construct its context", so that "you can delegate a mission to that agent and he's going to do much of the part of the work and report to you".

## Before any brief: Codex has to answer

**D20. The first act of the morning is to make `codex exec` answer on gaia, and nothing is delegated to Codex until it does.** On 2026-12-10 it printed only "Reading additional input from stdin..." for 120 s with stdin closed (F11). Tried in this order, each with `timeout 120` and `< /dev/null`, stopping at the first that answers:

1. `codex exec --skip-git-repo-check -s read-only -c model_reasoning_effort=medium "Reply with the single word: ok"` (the configured `xhigh` may be what holds it);
2. the same with `-m` naming another model the account offers;
3. read the newest file under `~/.codex/log` and `~/.codex/sessions` for the request it sent.

If none answers, the mission goes to a Claude seat chosen by `choose-worker.mjs`, and the Codex finding goes in Episode 594's working directory for Guillaume. Owner: Mia.

**D20 answered, 2026-12-11 04:51Z (Mia).** Codex answers on gaia: `codex exec` at gpt-6.2-sol and xhigh replied "ok" in 18 s. The cause was not the model or the effort. The plugin `context7@claude-plugins-official`, enabled in `~/.codex/config.toml`, declares the HTTP server `https://mcp.context7.com/mcp`, which now answers 401 and asks for a login. Codex waited on that login at every session start, so no turn began, in the TUI or in exec. Found by elimination: a `CODEX_HOME` holding only the login and the real config answered; adding `~/.codex/plugins` back hung; of its plugins, only `context7` hung alone. The plugin is now `enabled = false` in `~/.codex/config.toml` with a comment saying why, and the earlier file is kept beside it as `config.toml.before-context7-off-<stamp>`. Disabling it with `-c` on the command line did not stop the wait. Only the file did.

## How the brief is built

**D21. Six steps, from patterns the factory already runs.** Episode 564 (miadi-chronicle://564) gave the read gate, and Episode 589 (miadi-chronicle://589) the scout form.

1. **The mission in two sentences**, created as a pinned prompt version with its trace (`miadi-run create`). The Codex seat reads its version from the provider, as this lane did.
2. **The files, chosen by Jev.** The server agent lists candidates by name and sends them with the mission to the read gate (`claude/miadi-witness/scripts/read-gate.mjs --mission-file … --known-file … --json`). Only `read`, and `skim` with the heading Jev picked, enter the brief, each as a path with its line range. The skipped files are named in one line, so the seat knows they were weighed. The server agent reads none of them whole itself.
3. **One read-only scout per job**, in Episode 589's form: five sections (READ FIRST, WHERE IT STANDS, STEPS, RISKS, NOT FOUND), at most 350 words, at most 25 files, on a small model. The server agent checks each WHERE IT STANDS fact against its path and line before the brief cites it, and records the model the scout ran on (589 found both wrong).
4. **The brief's sections**, the form of this lane's own brief: why the seat was opened, what the person asked in substance, the facts with the time they were measured, the scope (where it writes, what it reads, GET only), the limits (no issue, no merge, no co-author trailer, stage files by name), the completion marks (PUBLISHED, HELD, PHASE-END) in a named progress file, and the report on the trace (`miadi-run observe … --kind return`).
5. **Checks before launch:** the `dispatch-discipline` survey (what already runs, no second lane on the same work); `choose-worker.mjs` for the worker and model; the brief and its admitted files measured against the seat's context; nothing secret in the brief.
6. **Launch:** `mct new <team> <session> --launch "codex …" --mission <prompt>.v<N> --authorized-by <who>`. `mct new` takes `--launch` and `--mission`. Whether the two work together for Codex was not tried, and `miadi-run`'s skill says nothing about Codex (F11). Trying it is part of P2 in 07.

## Following the seat

The server agent reads the progress file's marks and the pull request, reviews the pull request, and answers a `HELD` line itself when it can. After the mission, `context-cost.mjs` on the server agent's own transcript measures what the preparation cost it, which is the figure Guillaume asked for in Episode 589.

## The first mission for Codex

**D22. The client plugin's first version (04, D13 and D14).** It is a new folder in this kit, fully specified, and writes nothing outside its worktree. Its review is reading files and running `claude plugin validate`.
