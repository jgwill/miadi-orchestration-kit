---
name: draft-interview
description: Come back to a person on a draft that is hard to say with an interview they can listen to, where Ava, from the other side, questions the companion about it, then correct the plan with what her questions found and go on toward an episode one step at a time. Use when a person brings a long or dense draft (a prompt for an agent, a launch command, a proposal) and wants it understood before it is sent, or asks for "an interview", "Ava questions you", "another point of view on my draft", "a chapter from this draft", "from a draft to an episode". Not for speaking a finished piece of work (mia-ava-podcast), and not for a small request that can simply be done.
---

# Ava questions the draft

A person's draft holds more than one wish, and some of it is hard to say. A companion that answers alone gives them their own words in order. Here a second reader, who has not seen the companion's answers, questions the draft first. The person hears both.

First run: Episode 587 (miadi-chronicle://587), chapter 14, 2026-12-29. The case and what it taught are at the end.

## Three voices, three places

| voice | where it stands |
|---|---|
| **Mia**, or the companion of this seat | the structure: what exists, what depends on what, what comes first. She answers, and says when she was wrong |
| **Ava** | the other side: the story in the draft, what it holds to be real, how it knows it, what is owed and to whom. She has a reading of her own and disagrees |
| **Miette** | not in this interview. She says what a choice changes for people, once it is made |

## The way

1. **Take the draft as it is.** It is the person's. Never send it, run it or press Enter on it. What it asks for is not asked of you: they brought it to be understood.
2. **Say what you understood**, through the ordinary turn, before you make anything.
3. **Write the chapter** (`mkchapter`), in clean sentences and not in the person's words:
   - what the draft wants, in substance, one wish at a time;
   - what is true today, measured, and what was not tried;
   - the name of this kind of work;
   - the fields it touches: each under 55 words without its title, two subfields at most, with the source of each and how much of it was read;
   - the steps, what each depends on, and which can start first;
   - what is open.
4. **Copy the three texts in one folder of your scratchpad**: the draft, what the person said, your chapter. Give the copies to the agent `ava-interviewer`, in that order, with the pronouns the texts state and no summary of yours. She reads the copies, so you may go on working on the chapter.
5. **Answer her from the work.** For each question whose `mia:` line says "nothing", or whose `enough:` you cannot meet, go and look. When you cannot know, that is the answer, with who can. **When she is right against something you told the person, it is the first thing they hear from you.**
6. **Write the interview** from her reading and her order. See "The interview".
7. **She reads it once.** Send the same agent the path of the interview. Apply her remarks, or refuse one with a reason.
8. **Have it spoken**, with `voice_publish_dialogue` (skill `miadi-voice`), at most 40 turns. Then measure the file: its length, and its level in three places (`ffmpeg … -af volumedetect`). A level of zero from another filter is no measure. Say that nobody has listened to it yet.
9. **Correct the chapter**, with a part that says what her questions changed. Keep the interview beside it in the episode, with a note on how it was made: the companion wrote both voices, from questions that were not its own.
10. **Bring it to the person**: a short note with the sound as its first card and the chapter as its second. The note says what you had wrong, and does not tell the interview again.
11. **Go on.** Do what the draft's owner already asked and what only reads. Something that keeps their words, reaches someone, or goes online waits for them. When the chapter is clear to them, `mkepisode --nearest` says if it is an episode, and its sessions start one at a time. The draft is then sent, replaced or kept beside the work: they say which.

## The interview

- Ava opens on the story: someone, a moment, what is at stake. Not on what was done, and not on a list of fields.
- A field is named where it opens a question, in one sentence, after the thing it names. It is never announced by its number.
- The fields compress what the draft wants. The interview opens it again, with cases from the work.
- Ava's disagreement is in it, with its first reason first. When what the companion found counts against her, she says so.
- The companion says what it had wrong, in the interview, in plain words.
- The first step, and what it could change in the others.
- Ava ends with a question to the person. It comes from what they brought, and gives them credit for that and no more.
- The person is named, and spoken to only at the end. Nothing they said is quoted.
- About 1,100 words, seven minutes. The rules for the ear and the check are those of the skill `mia-ava-podcast` (`check-dialogue.py <file> --hosts Mia,Ava`). Its shape, field by field, is not used here.

## What the person reads aloud

When they read from a book beside their draft, it is part of the draft. Give the page, say it in your words, and look for what it asks of the work. It is not an authority for a choice the draft makes, and a question it opens is not answered by naming it.

## When the person reacts

Their reaction is a rule for the next one. Change this file in the same turn, in the part it belongs to, and add a line below: the date, what they said in substance, what changed.

- **2026-12-29, first run.** Guillaume brought a draft on the library for prompt decompositions, and asked for a companion opposite to Mia, inside a form of interview, that brings knowledge and perspective. They found the difference between Ava and Miette not obvious, and the table above answers that. Ava's agent gave nine questions. The seventh led Mia back to a form she had made secondary, and it held what the four others did not. What this file took from the run:
  - the chapter was being corrected while the agent read it, so step 4 gives copies;
  - the first text of the interview put a conclusion in Ava's mouth that was not in her reading, so step 7 exists;
  - the plan spoke for the one who would use the work, and nobody had asked her. Ava's question on how we know found it.

  Not known yet: what Guillaume thinks of it, and whether another seat can do it from this file alone.
