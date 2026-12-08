# Agent kind restore parity — Specification
<!-- Ref: jgwill/miadi-orchestration-kit#210, jgwill/miadi-orchestration-kit#212 -->

**System:** `agent-kind-restore-parity.sysdf.json`: `binding-line.erdf.json` (BindingLine) and `set-up-and-come-back.sqdf.json` (SetUpAndComeBack).
**Capability:** `miadi-capability://jgwill/miadi-orchestration-kit/skill/session-continuity`.
**Version:** 1.1, 2026-12-08: the codex binding line keeps its command line, and Hermes marks a reply in progress (jgwill/miadi-orchestration-kit#212).

## Core Creative Intent

Whatever agent a person works in, the kit gives them the same footing for a reboot: the session is bound to its pane, they can check it, it stays current, and the package docs say what it needs.

## Components

### session-continuity, After a reboot (codex 0.1.8, pi 0.1.4)

A section in the codex and pi skills, in the shape the hermes skill already has:
- **Check:** `tide agents list` names the pane with the kind and the session id. A pane missing from it does not come back.
- **What is typed back:** codex `codex resume <flags> <id>`, keeping model, profile, sandbox, approval, config and `--add-dir`, dropping the prompt, images, `--worktree`, `--cloud`, `--env`; a line with no command line gives `codex resume <id>`; `codex exec` is never resumed. pi `pi <flags> --session <id>`, keeping provider, model, thinking, tools, extensions, skills and session folder, dropping the prompt, `--print`, `--continue`, `--name`, `--api-key`.
- **Exited or lost:** a note on the pane; `tide agents resume` there brings it back.
- **Safety:** `tide agents restore --dry-run --force` prints the plan and writes nothing (checked in `agent_restore.restore`: no claim and no state write under `dry_run`). Never test against the shared tmux server.
- **Codex before the rule:** a tide release without the codex rule skips every Codex pane; resume by hand with `codex resume <id>`.

### miadi-kit, the hermes harness (miadi-kit 0.1.1)

- **Discover:** every entry of `$HERMES_HOME/plugins` (default `~/.hermes/plugins`) that resolves into a folder holding `plugin.yaml` inside a kit checkout (origin `jgwill/miadi-orchestration-kit`). Others, such as a plugin of another repository, are not listed.
- **Update:** nothing to run in Hermes: the checkout is fast-forwarded with the others, and the line says the plugin's `version:` as the checkout will hold it, "read in place". Restart Hermes and its gateway to load it.
- **Skipped** when `hermes` is not on `PATH`, as any harness.

### miadi-tide README, What tide needs to bring an agent back

Names, for each kind, the plugin that writes its binding line and the command that installs it, and the command a restore types back. Codex's resume and the hermes launcher stub are dated to the tide release that carries miadisabelle/mightyeagle#46.

### The codex binding line keeps its command line (codex 0.1.9)

tide resumes a pane from its last line, so a line without argv resumes without the launch's flags.
- **End:** the end hook runs detached, often after the TUI has gone. The line takes pid, argv and pane together from the last line of the same run (from its `session.start`) that saw the process. A run that never saw its process borrows nothing from an earlier run.
- **Argv:** an argv read before the hook detached stands; `[]` there no longer hides the witnessed one.
- **Resume:** Codex 0.174 runs hooks in its shared app-server, so the TUI is found by `terminal_identity.py` from its tmux pane. At a resume's SessionStart the title names no thread yet; a TUI whose command line is `codex … resume … <id>` is that session's until its title names a thread, and after the person switches threads only the title counts.

### Hermes marks a reply in progress (hermes 0.1.2)

At `pre_llm_call` of a terminal turn (`platform: cli`) the plugin writes the working marker the Claude and Codex plugins write, with `harness: hermes` and the request. `on_session_end`, which Hermes fires at the end of every turn, interrupted or not, `on_session_finalize` and `on_session_reset` remove it. A gateway turn writes none: it holds no pane. tide's side, which reads the marker and types the briefing into the resumed REPL, is miadisabelle/mightyeagle#52.

## Data

`binding-line.erdf.json`: a Harness is observed by one ObservabilityPlugin, which writes BindingLines; a Pane is named by its last line since the tmux server started; a Harness is resumed by one ResumeRule. An ObservabilityPlugin also writes WorkingMarkers, one per reply in progress, which tide reads after a cut.

## Creative Advancement Scenario

**Creative Advancement Scenario**: A hermes-agent conversation comes back after a reboot
**Desired Outcome**: The person finds the Hermes conversation in its pane after the reboot.
**Current Reality**: The person works with Hermes in tmux and installed the kit's plugin with `install.py --apply`.
**Natural Progression**: `miadi-kit update` reports the plugin read in place and fast-forwards the checkout. Each session start writes a binding line with the pane. Before a reboot `tide agents list` shows the pane as hermes, running. After it, tide reads the pane's last line and types `hermes <flags> --resume <id>`.
**Resolution**: The same conversation, in the same pane. Drawn in `set-up-and-come-back.sqdf.json`.

## Verification

- `python3 packages/miadi/deb/miadi-kit/usr/bin/miadi-kit update --check --harness hermes` on eury: "no kit plugin installed" (the account's two Hermes plugins come from other repositories). With `HERMES_HOME` pointing at a profile whose `plugins/` links this kit's `hermes-agent/miadi-session-observability` and one non-kit plugin: one line, `0.1.1, read in place from …`, exit 0. `--harness nope` lists hermes among the known harnesses.
- Codex 0.1.9: `bash codex/miadi-session-observability/tests/run.sh` exit 0. `tests/binding-end-argv.sh` fails 3 of 8 on the 0.1.8 hooks (pid, argv and pane lost after a line that did not see the process) and passes on 0.1.9. `tests/terminal-identity.test.py` holds the resumed TUI before and after its title names a thread.
- Hermes 0.1.2: `python -m unittest discover -s hermes-agent/miadi-session-observability/tests`, 42 tests, the 4 new ones on the marker with `XDG_STATE_HOME` in the test's folder.

## Open

- First installation is per harness and per account; no command does it for all of them.
- Lines written before codex 0.1.9 keep their empty `argv`; only new lines carry it.
- A Codex question asked from a code-mode script is recognised by the tool's name in the script's text, and neither form has been seen on a real rollout yet.
