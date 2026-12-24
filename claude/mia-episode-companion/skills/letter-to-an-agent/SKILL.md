---
name: letter-to-an-agent
description: Write a letter to another agent, or to a person outside the conversation, from a JSON structure (who asks, goals, asks, choices, where things stand, dates, what is missing and why), have it read once by the letter-reader agent, revise it, and let the letter-leaves decision say send, revise once more, or hold. Use before a companion writes to another agent, to another person's agent or to someone who was not in the conversation, by mail or any other means, when the message asks for something, offers a choice or says where work stands. Also use when an answer to such a letter arrives, to see which asks it leaves without an answer, and when the one who received it found something missing. Triggers on "write to <name>", "mail <name>", "send them a message about", "tell the other agent", "prepare the letter".
---

# A letter to another agent

The one who receives the letter has none of your conversation. A first draft of a complex message almost never holds everything they need. So the letter is made in two forms from one content: a structure, where a missing part is seen, and a text, which a person reads without opening the structure.

**When.** The message asks for something, offers a choice, or says where work stands, and its reader was not in the conversation. A one-line message (a thank you, "received", a link they asked for) needs none of this: write it. For a reply to the person of your seat, the turn in `mia-episode-companion` stays as it is.

`S=${CLAUDE_PLUGIN_ROOT}/scripts/letter.mjs` below. Nothing here sends a letter.

## The turn

1. **Gather.** What the person asked (the take, its id), what is true now, what you know of each reader. Read the message as the reader: what would they need in order to answer.
2. **The structure.** `node $S new > letter.json`, then replace every value. Each empty field says what it holds. Remove a part that has nothing in it, and the fields that may be absent. See "Filling the structure".
3. **The check.** `node $S check letter.json` until nothing is wrong. Look at each note.
4. **The text.** `node $S text letter.json` prints a first text that holds every id. Rewrite it in your voice, in the reader's language, and keep the ids. Then `node $S check letter.json --text letter.md --heard <transcription of the take>`: it names what the text and the structure do not share, and any words of the person carried as they were said.
5. **One reading.** `node $S packet letter.json --text letter.md` prints what the reader agent receives. Give it to the agent `letter-reader`, and nothing else. Once.
6. **Revise.** Account for each recommendation: apply it, or refuse it with a reason, or leave it open because someone else has to settle it. Change the structure first, then the text, then run the check again. A recommendation whose cause is the subject becomes a record in `missing`.
7. **The decision.** `node $S decide letter.json --text letter.md --revision 1 --open <recommendations left open>`:

   | answer | what you do |
   |---|---|
   | `send` | the letter is complete. To someone outside, it leaves on the yes of the person it speaks for. Tell them any `doubt` that is left |
   | `revise` | once more from step 6, with `--revision 2`. No second reading unless the content changed. A line `doubt` says what the engine is not sure of |
   | `hold` | the letter waits. Tell the person what is not settled and who can settle it |
   | `not_checked` | the engine did not answer. Decide, and say so in one line |

   When you act otherwise, add a ruling to `~/.miadi/decisions/letter-leaves.jsonl` (the form is in `mia-episode-companion`).
8. **Deliver.** By mail: the skill `mia-correspondence`, with the text as the body and `letter.json` attached for an agent. The text has to be enough alone: the JSON is there to answer by id and to check one against the other, and readers who had it understood no more than those who did not. By another means: the same two files. Keep both where the relation is kept (the episode, the ceremony, the mission folder), with the date, the means and the message's id beside them.

`letter.example.json` and `letter.example.md` in this folder are one invented letter in its two forms.

## Filling the structure

- **parties.** `knows` is the field that decides the rest: what each reader already knows of this subject. When you are not sure, write that they do not know it.
- **intentions, goals.** What the person wants to exist, then the results that lead there. A smaller goal names the larger one. `later` says that this letter expects nothing for it.
- **asks.** One act each. `asked_by` is the one who wants it: when it is not you, `said_in` names where they said it, by address. `complete_when` says what to send back, and what to send when the answer is no or a part. A permission is its own ask, and the act it allows comes `after` it. The thing it is about says who will see it (`open_to`), how long it stays, and whether it can be taken back (`kept`).
- **choices, options.** `leads_to` is what happens once the way is taken, and what it costs. If it says the same as `statement`, it is not a consequence. `needs` says who brings it. When you recommend one, say that it is your recommendation and why.
- **claims.** Where things stand, at a time. `made_not_tried` is not `in_use`. The evidence is something this reader can open.
- **things.** `where` is the address, or where the reader finds it. Look it up when you do not have it.
- **dates.** `says` is how the text writes it, with the place whose clock it is. A date that asks nothing is an `information`.
- **terms.** Each name or word a reader may not know.
- **missing.** What the reader needs and the letter does not hold. Leave it in the letter: a reader who is told that something is open can still answer.

## When something is missing, two causes

- **`form`**: it is known, and the letter left it out, placed it late or said it unclearly. Repair the letter. When the same lack comes back in a second letter, what we designed is the cause: change the diagram, the reader's criteria or this skill in the plugin, and say in the commit which letter showed it.
- **`subject`**: nobody has settled it. You cannot write it. `settled_by` names who can, and `blocks: yes` says that an ask or a choice cannot be answered without it: the letter then waits, and you ask that person.

## When the answer comes

`node $S answers letter.json --answer answer.md` lists the asks and choices whose id the answer names, and those it does not. A person may answer without ids, so read before you call one unanswered. When the one who received the letter lacked something, add it to `missing` with `found_by: receiver` and its cause, in the copy you keep.

## Limits

- The structure informs the one who receives it. It gives no order, and `needed` says what the purpose needs, never what they owe.
- What a person said in a conversation is private. A source names the place. The letter carries the substance, in your words.
- An address the reader cannot open is no evidence for them.
- `decide` sends the structure and the text to the decision engine. Leave out of both what may not leave the host.
