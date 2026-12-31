---
name: tide-schedule
description: Write to another agent's session with `tide message` (it reads it in the same turn, busy or not), send a seat a prompt later with `tide schedule`, or receive subscription usage notices with `tide usage notify`. Load before writing to any other session, scheduling a prompt, continuing after a usage-limit reset, or watching subscription limits.
---

# Scheduling a prompt for a seat with tide

`tide schedule` keeps a prompt for one agent in one tmux session and types it there when it is due. The job is bound to the agent's session id, so it still reaches the seat after `tide agents restore` brings it back from a reboot (jgwill/Miadi#1181). tide-runtime (T1, `runtime/tide-runtime/` in jgwill/Miadi) owns it. The tool is right when this text and `tide schedule --help` disagree.

## A message to another agent's session: `tide message`

`tide schedule add` types a prompt as saved, and the agent reads it as a person's prompt. To write to another agent as this session, in any local account of this host or in an account of another host this one steers, use `tide message` from your own seat:

```sh
printf '%s' "$text" | tide message miadi-tmux://mia@gaia:episode-587-mia-companion --file -
```

- It reaches a busy seat in the same turn, whatever is in its input box: the recipient's inbox hands it to the model at its next step. An idle seat is woken with one line, which names your address and says that no person typed it. The model reads it as a colleague's message, with the address to answer to.
- It answers within 30 seconds with the job and what became of it: `read at 15:40:12 (PostToolUse)`, or why it still waits: that session is at work, someone writes in its box, a question is open there for a person, its usage limit resets at a given hour. Do not wait for it or ask again: tide keeps the message for a day. Your session hears that it was read later with its next step or prompt, and is woken only when that session is out of reach, so that you can write elsewhere (ironsilk 0.9.148).
- A seat started before its adapter (`miadi-session-observability` 0.1.67) has no inbox until its next prompt. Until then the message is typed once the seat is free, its first line naming you.
- Several lines are fine, up to 8000 characters.
- A session on another host is reached over SSH, since ironsilk 0.9.141 on both hosts (jgwill/Miadi#1267). Your environment must name its account in `MIADI_TIDE_SSH_ACCOUNTS`, and `MIADI_TIDE_SSH_OBSERVE` must not: an account named there is read and never written to. On gaia these two are set for the factory service only, so a refusal in a terminal says which one is missing. The recipient sees your address with your host. It can answer only when its own host steers yours.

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

## Watch subscription usage (jgwill/Miadi#850)

Run the watch command in the account whose usage you need, naming your
coordinating session as the recipient. For example, to watch both accounts
from a session called `coordinator` in mia on gaia:

```sh
tide usage notify --to miadi-tmux://mia@gaia:coordinator --at 80,95
sudo -n -u jgi -H tide usage notify --to miadi-tmux://mia@gaia:coordinator --at 80,95
tide usage notify list
tide usage notify remove --to miadi-tmux://mia@gaia:coordinator
tide usage --json --account mia --account jgi
```

List and remove in the same account that owns the watch. Marks default to
80% and 95%, expiry to 24 hours (`--for-hours 6` or `--until <ISO time>`
sets another expiry). A closed tmux session expires its watch. Tide sends
one message per mark per window, one after a confirmed reset, and a warning
if the last reading has been stale for 30 minutes. Read the observation
time and reset time in each line. A failed probe's old percentage is
historical. Probes spend no model turns and run every five minutes above
70% of the five-hour window. The JSON account entries carry the same
`shared_key` if they share a subscription. An unreadable account cache
reports its error under the existing permissions.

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
