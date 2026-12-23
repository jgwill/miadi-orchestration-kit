# One update, two points of view

The person asked what `miadi-chronicle-client` 0.1.9 brings over the installed 0.1.8, under 55
words per item, then asked for the point of view of a person with no technical ability. The
answers are kept from 2026-12-23. They describe that update only.

## Technician

`miadi-chronicle-client` 0.1.9 adds the `mkchapter` command and helps decide between opening a
chapter and creating an episode (jgwill/Miadi#1347).

### F1 · Versions
`passages` goes from 0.3.12 to 0.4.0, and `@miadi/inquiry-weave` from 0.21.3 to 0.22.0.
`@miadi/voice-mcp` (0.5.0) and `@medicine-wheel/mcp` (4.31.0) are unchanged.

### F2 · `mkchapter` (new)
Opens the next chapter of an existing episode in the local chronicle folder
(`MIADI_CHRONICLE_ROOT`). It writes the script file and the `episode.yaml` entry, takes no
episode number, never overwrites a file, and prints the address and the git commands.

### F3 · `mkepisode`: chapter or episode
`--nearest` creates nothing and prints the rule with the closest episodes.
`--opened-as made_again|starts_from|separate`, with `--because`, records why. The first two also
need `--of`. Without these flags, minting works as before and prints the rule.

### F4 · `mkepisode`: number check
A new episode number that skips ahead, or is 999 or higher, is now refused.
`--out-of-sequence` overrides it. This arrived in `passages` 0.3.13, so 0.1.8 does not have it.

### F5 · `inquiry-weave`
Chapter addresses such as miadi-chronicle://596/chapter-03 now resolve. `lineage` accepts
`--kind branch-of`. The MCP tool `chronicle_episode_mint` shows the rule on a dry run and
accepts `openedAs`.

### F6 · Not in 0.1.9
`inquiry-weave` 0.22.1, already used by the episode kit plugin, is not packaged yet. It adds a
status answer for visitors that leaves out host paths and URLs (jgwill/Miadi#1361).

I compared the published npm releases and did not run the new commands.

## A person with no technical ability

**Point of view: a person who records their projects in Miadi by talking to an assistant, and
who has never typed a computer command.**

With this update, your assistant can add a chapter to an episode you already have, instead of
starting a new episode for each piece of work.

### F1 · What you will see
Nothing new appears on your screen, neither an icon nor a window. The update improves tools
that your assistant uses in the background. Voice features work as before.

### F2 · Adding a chapter
You can say, "Add this to the episode about packaging." The assistant starts a chapter there
with its own title and address. What you wrote earlier stays as it was. The assistant still has
to save and share the new chapter.

### F3 · Chapter or new episode
Before starting something, your assistant can look at related work you already have. If the
result serves the goal of an open episode, it becomes a chapter. Otherwise it gets its own
episode, with a note saying why.

### F4 · Episode numbers
Episodes are numbered in order. A new episode can no longer skip ahead by mistake. If you want
a particular number, you can ask for it.

### F5 · Finding things again
An address can now lead straight to one chapter. The record can also show that an episode makes
the same thing as an earlier one, in another way.

### F6 · Not included yet
A newer improvement lets visitors see how far an episode has progressed without showing details
of the computer that stores it. This update does not include it.

### R1 · What has to be set up for you
Installing the update is not enough. Someone must connect an assistant that can run tools on
your computer, give it access, and put a copy of your chronicle there. Without that copy, it
cannot add chapters.
