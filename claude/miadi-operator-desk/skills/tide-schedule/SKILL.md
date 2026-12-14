---
name: tide-schedule
description: Send a prompt to an agent seat in tmux at a later time with tide schedule, so it arrives when no one is at the keyboard, including after a reboot or after Claude Code's usage limit resets. Use when a person or an agent says "send this at 10:50", "continue after the reset", "the limit cut my message", "schedule a prompt", "resume that seat later", or asks what tide can do for a seat. Covers the commands, the account that owns the queue, one-line text, the margin after a limit reset, how to check a job, and a short map of tide's other doors for agents.
---

# Scheduling a prompt for a seat with tide

`tide schedule` keeps a prompt for one agent in one tmux session and types it there when it is due. The job is bound to the agent's session id, so it still reaches the seat after `tide agents restore` brings it back from a reboot (jgwill/Miadi#1181). tide-runtime (T1, `runtime/tide-runtime/` in jgwill/Miadi) owns it. The tool is right when this text and `tide schedule --help` disagree.

## Commands

```sh
tide schedule add --session <tmux session> --at "YYYY-MM-DD HH:MM" --file <prompt file | ->   # host timezone
tide schedule add ... --pane %<id>          # when the session has more than one agent
tide schedule add ... --after-limit         # the seat shows Claude Code's usage-limit dialog
tide schedule list [--all]                  # pending jobs; --all adds received, settled, cancelled
tide schedule show <job>                    # target, text, status, reason, history
tide schedule edit <job> --at ... | --file ...   # only while pending
tide schedule cancel <job>
```

`add` refuses a session where it cannot find exactly one live, verified agent binding. It prints the job id and `worker: active` when the scheduler is running.

## What decides whether it arrives

1. **The account that owns the tmux session.** The queue is per account (`~/.miadi/navigator/schedule/queue.db`) and the scheduler runs in that account's `tide-runtime.service`. For a seat of mia's, run `sudo -u mia tide schedule ...`.
2. **One line, no trailing newline.** The job becomes `received` only when the seat records exactly the scheduled text as a prompt (`scheduled_prompt.py`, `received`). A line break is pasted as pasted content and never matches. Use `printf '%s' "$text" | tide schedule add ... --file -`.
3. **A margin after a usage-limit reset.** Claude Code shows the reset to the minute ("resets 10:50am"). A prompt typed before the real reset meets the limit again, and the job still ends `received`. Schedule two or more minutes after the shown time.
4. **The seat must be free.** Delivery waits while a person is typing in the pane, while the agent works, or while a dialog is open (`pane-write-guard.sh`, `_ready`). It types when the input box is empty.
5. **It survives a reboot** when the account's units and linger are on. Check with `tide doctor` and read `schedule_worker` and `schedule_boot`. Under `sudo -u <account>`, set `XDG_RUNTIME_DIR=/run/user/$(id -u <account>)`, or `schedule_boot` reports a false warning.

## Sending a prompt the limit cut

The person's last prompt in a Claude seat is the last line of its user-input capture. `tide agents list` gives the session id for the tmux session.

```sh
tail -1 /src/_sessiondata/<session id>/_claude_user_inputs.jsonl | python3 -c 'import json,sys; print(json.loads(sys.stdin.read())["prompt"], end="")' \
  | sudo -u mia tide schedule add --session <tmux session> --at "<reset + 2 min>" --file -
```

Send the person's words unchanged. Read the job back with `tide schedule show <job>`.

## Reading the result

| status | meaning |
|---|---|
| `pending` | not due, or due and waiting; `reason` says for what |
| `dispatching` | being typed now |
| `submitted` | typed, and the seat has not recorded it yet |
| `uncertain` | the worker stopped while typing. It is never typed twice: look at the pane |
| `received` | the seat recorded the prompt. Read the pane or `tide agents transcript <id>` to see the answer |
| `settled` | ended without typing, for the reason given (restore jobs) |
| `cancelled` | withdrawn |

## tide's other doors, for an agent

| command | what it answers |
|---|---|
| `tide agents list` | which agent each pane holds, its state and session id |
| `tide agents recovery` | what the last restore did not bring back, and bringing parked ones back |
| `tide agents return` | sessions whose process ended while tmux kept running |
| `tide agents transcript <id>` | the dialogue of one session, running or not |
| `tide drafts` | unsent lines at shell prompts, typed back after a restore |
| `tide doctor` | install, queue, worker and boot checks |

Run `--help` on any of them before quoting it.

## Cases

- 2026-12-14: a prompt cut by the 5-hour limit at 08:11 in `fork1-doc-t8-tide-fucking-restore-again-2612140603`, scheduled for 10:52, job `01dc3344e551465e9733045ecbc89426`. Result: jgwill/Miadi#1286.

## Related

- `claude/mia-episode-companion/skills/mia-phase-schedule/SKILL.md`: the companion ends a phase and schedules its own seat to resume at the reset.
- jgwill/Miadi `runtime/tide-runtime/tide_runtime/schedule_cli.py`, `scheduled_prompt.py`, `usage_limit.py`.
- jgwill/Miadi#1181, jgwill/Miadi#1207, jgwill/Miadi#1286.
