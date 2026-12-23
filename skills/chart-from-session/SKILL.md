---
name: chart-from-session
description: Read one agent session's work as a whole and write its structural tension chart - the desired result a person asked for, the current reality with its sources, the action steps with the ones the agent deleted, and the levels a flat to-do list left out - then restructure what remains or finish and revise what it changed. Load when asked to chart a session, to rebuild the structure behind a TODO list or a plan, to say what a session was asked and what became of it, or to take up another session's work. Triggers on "chart this session", "chart from the todo", "what was this session asked", "restructure that session's work", "finish and revise".
---

# A session's work, and the chart written from it

An agent's to-do list says steps and their status. It does not say what the steps are for, or what is true now. The person's words, the files and the commits of the same session say both. This skill reads them together and writes the chart. Grounding: `miadi-foundation://todo-lists-to-structural-tension-charts`. Issue: jgwill/miadi-orchestration-kit#250.

`S` below is the session's id. `$SKILL` is this folder.

## 1. Read

```bash
node $SKILL/chart.mjs read $S
```

It prints the session in order of time: the opening prompt (`P1`), each steering (`S1`…), each change of a list, the files, the commits, the lists as they ended. Every step, file and commit names the words it answers. It ends with the session's **mode**, decided by `session-mode.dmdf.json` and written in `~/.miadi/decisions/session-mode.jsonl`.

- It opens a session only when your account owns its capture. For a session of another account, ask the seat of that account to run it.
- The page is bounded and says what it left out. Read a part of it whole with `miadi-hooks-interpret timeline $S --since <time> --until <time> --full`.
- When a prompt sends the agent to a brief, the intention is in the brief. Read that file, and cite it as `brief:<path>` beside the prompt.
- Read a commit or a file of the session when the page does not say what became of it.

## 2. Write

```bash
node $SKILL/chart.mjs skeleton $S --out chart.json
```

Every item of every list is already in it, with its status, and so is every place where a list went back on itself. Write the texts.

| part | what it says | where it is read |
|---|---|---|
| `desired` | what will exist, as a result and not as a task | the words, `P1` or `S2`, and the brief they name |
| `reality` | what is true now, one fact a line, each with its source | commits, files, changes of the list |
| `steps` | what was done, what is open, what was deleted, and with `proposed` what should be done next | the items. A step the agent took and never listed cites its commit |
| `level_of` | another chart that opens one step | a subagent's list, an item's description or `blockedBy`, or a steering that asks for a second result |
| `went_back` | an item reopened, reworded back, or deleted and added again, and what the record shows of why | `todo:<list>#<call>` |
| `words_apart` | a typed text that asks for nothing, with the reason | the words |
| `not_found` | what a chart needs and the record does not hold | |

A source is one of `P1`, `S2`, `item:<list>/<id>`, `left:<list>/<n>`, `todo:<list>#<call>`, `commit:<sha>`, `file:<path>`, `brief:<path>`, or `checked:<what you looked at>` with `checked_at`, for a fact you checked yourself after the session. Take the hour from `date -u`, never from memory.

1. **Give the substance of what a person asked, with the number of the text. Never copy their words.** What a person typed is private, and the chart is kept where others read it.
2. **Write nothing the record does not hold.** An intention nobody stated goes in `not_found`, and `desired` becomes `null` with `desired_not_found`.
3. **Two results make two charts.** A steering that corrects the work changes the reality or the steps of the chart it corrects. One that asks for something else opens a chart, or a level.
4. **An agent's report is not evidence.** "Tests pass" in a reply is a claim. Its source is a commit, a file, or what you checked.
5. **An item's status is the list's.** When the commits contradict it, say so in the reality. An item that left its list once it was completed is `completed`: agents clear a finished plan and write the next one.

## 3. Check, and render

```bash
node $SKILL/chart.mjs check chart.json
node $SKILL/chart.mjs render chart.json --out chart-of-<short name>.md
```

`check` refuses a source the record does not hold, an item or a typed text the chart is silent about, and eight words in a row that a person typed. `render` runs it first, then writes the chart with the list it was rebuilt from beneath it.

Keep `chart.json` and the page in the episode the session belongs to. Never put `view.json` there: it holds what was typed. Keep the chart with the wheel's chart tools too (`create_structural_tension_chart`, `telescope_action_step` for a level) when the work goes on.

## 4. Then, by the mode

- **`restructure`**: work remains. Add the steps that lead from the reality to the desired result as `proposed`, in the order they depend on each other, and take them up or hand them to the seat that will.
- **`finish_and_revise`**: the list is done and nothing was typed since. Read the diff of the session's commits against the desired result, not against the list. Mend what differs, in a new pass, and add what you found to the reality.
- **`no_list`**: the session kept no list. Its steps come from its commits and files, and the page says the list is missing.

The mode counts, it does not read. When the last text typed is a thank-you, or when commits already answered it, the count says `restructure` and nothing remains. Say so in `mode.why`, and write a ruling line in the ledger beside the run: `{"kind":"ruling","decision_id":"<id>","decision":"ruling","outcome":"finish_and_revise","by":"<who>","reason":"…","at":"…"}`.

## What it needs

`miadi-hooks-interpret` 0.18.1 and `smcx` 0.1.9 on `PATH`. When one is absent or older, the script runs the released package through `npx`. A session has a list only when its agent was offered one: Claude Code with `--tools` naming `TaskCreate`, `TaskUpdate`, `TaskList` and `TaskGet`, Codex with `-c 'tools.update_plan={enabled=true}'`.

Tests: `node --test $SKILL/chart.test.mjs`.
