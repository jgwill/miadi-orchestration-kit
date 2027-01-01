# Assembly launchers: one family, three runners

**Recommendation:** keep `asgo` for Claude, `asgox` for Codex and `asgoh` for
Hermes. Do not silently change what `asgo` starts. Start with a person
choosing the runner. Consider an optional, explainable suggestion later.

**Status, 2026-12-18 (D10):** Gérico accepted the names on 2026-12-10, first as
aliases of `asco` and `ashe`, then on 2026-12-18 as the names everywhere. `asgox`
and `asgoh` hold the code. `asco` and `ashe` still work: each calls the new
command and says its name in one line. `asxdraft` prepares an `asgox` line;
runner choice stays explicit.

## What changes when I launch A4?

The personal `~/.config/assembly/teams.json` chooses the team, agent and
folder; the agent's persona comes from this repo. The same A4 identity can
therefore run in three different engines, with different tools and permissions.

| Command | Engine and title | Where you find it | Registry, permissions and tools |
| --- | --- | --- | --- |
| `asgo A4 note` | Claude; `A4-note` | tmux and Claude app Remote Control | `asgo-notify` records the Claude session ID; Claude uses its agent and its own permissions and tools. |
| `asgox A4 note` | Codex; `A4X-note` | ChatGPT app and a tmux session that resumes the same thread | Records the Codex thread ID; the personal team table can set its Codex sandbox, otherwise Codex defaults apply. Codex tools are its own; the Claude agent's tool list does not transfer. |
| `asgoh A4 note` | Hermes; `A4H-note` | tmux and Hermes sessions, found by its source tag | Records the Hermes source; its default profile, available skills and toolsets apply, with optional per-launch model and toolsets. It does not inherit the Codex sandbox or Claude agent settings. |

The notifier runs in the background and may fail without stopping a launch;
registration and mail are therefore best effort. `asgo-watch` is a safety
net for team tmux sessions and Codex threads started outside the wrappers;
it preserves Hermes markers and seeds existing entries without mail. It is
not a promise that every launch has been registered. Hermes uses the team's
persona as an ephemeral system prompt and preloads `assembly-hermes-seat`;
Claude installs the agent, and Codex receives its body as instructions. If
the Codex persona is unavailable, `asgox` warns and can start without it;
Hermes refuses a missing persona. Equal identity does not mean equal tools,
sandbox, remote access, or authority. Hermes is not necessarily a model or
subscription pool of its own: its configured provider determines those.

## Names and the place for the decision

The names form a memorable family: no suffix is the familiar Claude
default, X matches Codex titles, H matches Hermes titles. They add only one
character to `asgo`, though X does not spell Codex and H can be overlooked.
Show all three with their engine in every launcher's help, with examples and
the title markers. `asco` and `ashe`, the first names, sit in scripts and saved
shell history, so there is no reason to break them by removing them.

`asgo --codex` offers one entry point and explicit words, but adds typing and
requires careful option parsing alongside existing arguments. `asgo x A4 ...`
is short but changes the argument grammar and can be mistaken for a team.
Neither is needed to gain a common family. The family is three commands, not a
single parser; that is an intentional simplicity. Their interfaces differ:
Claude and Codex accept a first message; Hermes currently does not, and
supports its own model/toolset options. The common family must not imply full
interchangeability.

Tests cover the old names: same arguments, titles, output and exit code, plus
the reminder. Keep `asco` and `ashe` indefinitely unless a separate decision
changes that. `asdraft` remains Claude. A Hermes draft is a separate future
choice, not implied by a rename.

Assembly-specific names, help, aliases and routing belong in this repository;
`mct` remains the upstream tmux/team mechanism and needs coordination with
William only if its generic behavior must change. The personal team table owns
team, agent, folder and per-team Codex sandbox; personal preferences or future
quota policy belong in personal config, not committed examples or manifests.
A manifest already specifies `runner: claude|codex|hermes`: its explicit
runner is the decision regardless of the friendly shell name. Today
`assembly-launch --plan` maps it to the existing functions; its generated
Hermes MCP config for Claude/Codex is explicitly **not wired** into launches.

## Choosing the runner

**Today:** the typed command makes the choice; a manifest makes the same choice
with its explicit runner. Choose Codex when the person wants its environment,
tools or available allowance; choose Claude for its environment or Remote
Control; choose Hermes for its native profile, provider or toolsets. A task's
needs and the installed configuration matter more than a universal ranking of
models. A full pool or unavailable service can make a runner unsuitable.

**Possible later loop:** collect signals → check task requirements and
availability → suggest one runner with a reason → let the person override →
launch one seat and keep its runner for that task. An explicit command or
manifest always wins; no hidden rerouting. Example explanation: “Codex:
Claude's 5-hour reserve is protected; Codex has room before its weekly reset.”
A separate opt-in automatic mode could be considered only after reliable
measurements and trusted explanations exist. It must remain visible and
reversible before launch.

For token-aware suggestions, compare each available provider's 5-hour and
weekly remaining allowance and reset time, including a weekly balance likely
to expire unused and a minimum reserve for the short window. These are
provider-reported usage limits, not interchangeable token counts or a
prediction of task cost. First investigate supported, authorized usage
interfaces; do not assume an API exists or scrape a UI or credentials. A
manual, timestamped local entry is an honest fallback. Mark missing, stale or
incomparable readings unknown, and ask the person rather than inventing a
percentage. Personal config could hold opt-in, freshness limits, reserve and
expiry thresholds; repo code could implement a documented policy and adapters
without storing credentials. Thresholds need real usage evidence and Gérico's
choice, not invented defaults.

Task fit can be an explicit requirement (for example Remote Control, a
particular tool, sandbox or provider), supplemented later by transparent,
user-maintained preferences. Check local availability before suggesting; if
a runner is limited or unavailable, explain and offer another runner or a
retry after reset. Starting a different runner creates a new seat and requires
an explicit handoff of context; it does not resume the same conversation.
Never switch runners mid-task, bypass a declared restriction, transfer secrets
or task context to another provider without authorization, or silently spend
another pool. An override cannot make an unavailable service available.

## Phases

1. **Now:** keep explicit choices, document differences, and use the
   family names (`asgo`/`asgox`/`asgoh`, old names kept). The manifest
   remains explicit; no quota claims.
2. **Next, if wanted:** show a dry-run plan and optional manual usage notes;
   recommend without launching, with a one-line reason and override.
3. **Long term:** only if supported usage sources prove reliable, add opt-in
   local adapters and configurable policy, then evaluate task fit and availability.
   Unknown data falls back to asking, never a fabricated decision.

The invariant: one team's identity and folder remain anchored in the personal
table; each seat truthfully names its actual runner and keeps its own tools,
permissions, session and provider for the task.
