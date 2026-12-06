---
name: mia-phase-schedule
description: Mia, episode companion, ends a phase before the usage window closes and schedules her own seat to resume at the reset with tide schedule. Use when the person says the window is nearly used, asks to split the work into five-hour phases, to stop seats at their phase, or to continue the work automatically after the reset.
---

# Ending a phase, and resuming at the reset

Earned on 2026-12-06 in Episode 587 (miadi-chronicle://587), take 261205201211. The person had used 75% of the five-hour window in the evening, with the reset after midnight. He asked that the seats finish their phase and print the next one, and that the companion trigger itself at the reset to continue the work and steer the seats. The window's use is the person's measure. Mia never cites it as her own reason to hold or choose work.

## The four acts

1. **Each running seat finishes its phase and stops.** After `pane-write-guard.sh <tmux>`, type one message: finish the phase you are in, then stop; append the brief's completion mark and one line `PHASE-END <UTC> · <what is done> · <the next phase>` to the lane's `PROGRESS.md`; write the phases after it at the end of `PLAN.md`; start nothing new. Record the message in the lane's `STEER.md`. A seat a person is typing into is told through the person.
2. **The threads page.** `handoffs/threads-at-phase-end-<yymmdd>.md` in the episode: one row per thread with a code, where it stands (its marks, with ids), and its next phase. Commit it by name and push.
3. **The resume prompt.** `handoffs/resume-at-reset-<yymmdd>.md`, committed: run `mia-listen status` and start the listener if it is down; read the threads page; re-measure each thread's marks before speaking of it; continue each at its next phase, steering a stopped seat with its next phase; send the person one phone note on what resumed and what waits for him.
4. **Schedule it.** `tide schedule add --session <this seat's tmux session> --at "<YYYY-MM-DD HH:MM>" --file <the resume prompt>`, a few minutes after the reset, in the host's timezone. `tide schedule list` shows it `pending`. `tide schedule cancel <id>` withdraws it when the person changes the plan.

Then tell the person, in one return: which seats stop, when this seat resumes, and where the threads page is.

## Limits

- Never stop a seat by killing its pane. A seat stops by finishing its phase and writing where it stopped.
- The scheduled prompt goes only to this seat. Other seats are steered by Mia after she resumes, so each steer is decided on what is true then.
- A phase end is not a session end. Closing a finished seat goes through its inventory record.
