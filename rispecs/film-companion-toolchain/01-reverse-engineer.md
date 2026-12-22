# 01 Reverse-engineer: how a story is made here today

Read on 2026-12-22 at jgwill/miadi-orchestration-kit `6395078` and jgwill/Miadi `4c5c003e`, on the host gaia. `[S…]` names a source and `[OB…]` an observation in [`06-source-ledger.md`](./06-source-ledger.md) of this folder.

## A. Core creative intent

People here already turn episodes into stories that can be walked. A person writes or promotes an episode's branches into passages, and the result opens in Twine on their desktop and on the platform's book page. jgwill/miadi-orchestration-kit#257 asks that the same be possible for a film's companion, on any host, by a person or by an agent, with tools that are the same everywhere [S1].

Two earlier texts point the same way, and no rule here rests on either. A written formulation of 2026-11-30 reached this work through the session brief, and is not quoted because no agreement to publish it was found [S19]. The walk 2612050753 of Episode 257 (miadi-chronicle://257) is named by the brief as an ancestor. Its headings were read by a machine and are marked unverified [S20].

## B. User creation flows

| who | what they do today | with what |
|---|---|---|
| an author or an agent | promotes an episode into passages, checks their grounding, publishes an HTML book | the skill `miadi-chronicle-to-twine` [S10] |
| the same | gives the book its look | the skill `miadi-chronicle-twine-style-signature` [S10] |
| an agent | derives a Twee source from an episode's files | `passages sketch` [S11] |
| an agent | compares a book with its episode and walks its links | `passages validate` [S11] |
| a person | opens and edits the published HTML | the Twine desktop editor, on their own machine [S10] |

## C. Feature inventory

| exists | what it gives this work | source |
|---|---|---|
| `tweego` 2.1.1 on gaia | a compiler from Twee to HTML that needs no screen | [S8] |
| its formats folder on gaia | Harlowe, SugarCube, Snowman, Paperthin and Chapbook 1.0.0. Chapbook 2.3.1 is not there | [S8] [OB1] |
| Chapbook 2.3.1, inside Twine 2.12.1 | a story engine under the MIT licence, with documented custom inserts | [S4] [S5] |
| the Twine specifications | Twee 3, the HTML a compiler writes, the shape of a story format | [S6] |
| `skills/` with one copy, linked by the episode kit plugin | how a skill reaches Claude Code | [S14] |
| `~/.agents/skills`, links to `skills/` | how a shared skill reaches Codex. On gaia the two Twine skills are linked there. `codex/miadi-chronicle-episode-kit` holds one skill with a text of its own | [S14] |
| `miadi-chronicle-client` 0.1.8 | how the chronicle's commands reach a host by apt, `passages` among them | [S12] |
| `runtime/*.miadi-pin` and `update = none` in jgwill/Miadi | how the Factory pins someone else's source without fetching it for everyone | [S13] |

Two routes build an HTML book today. The skill uses the story library's own script, which places passages inside a donor Harlowe file [S10]. In `passages`, `episode-to-book.spec.md` says to build with `tweego`, while `episode-to-passages.contract.md` keeps the donor file and names one `tweego` call as a trap [S11] [OB11]. Neither names a digest for the engine that ends up in the page.

What does not exist, in `skills`, `claude`, `codex`, `packages`, `scripts` and `rispecs` of this repository: a lock of Twine tools, a story format of ours, a build of a companion [S23]. In jgwill/Miadi, `@miadi/story-format` is the document contract of the Story Architect studio, and is not a Twine story format in spite of its name [S15] [OB14].

On the host `hu`, a survey of 2026-12-17 found no Twine editor, no `tweego` and no Chapbook [S1]. This session did not visit that host.

## D. Aspirational and creative goals

- An agent on a new host builds a companion that is the same, byte for byte, as the one built elsewhere.
- A person who prefers a mouse opens the same story in Twine and changes its words.
- The choice of the engine comes from measures, and can be made again when the measures change.
- What was built before keeps working: the books, the formats, the hosts.

## E. Structural patterns worth preserving

1. **Source and rendering side by side, stamped.** `passages` refuses a book that drifted from its files [S11].
2. **One copy of a skill, linked by each harness** [S14].
3. **Our changes beside someone else's code, before a patch, before a fork.** The rule of the skill `miadi-submodules` [S13].
4. **A pin says the commit, the version and the reason** [S13].
5. **A package is tested in a clean container before it is published** [S12].

## F. Prototype addresses

| prototype | address |
|---|---|
| the skill that promotes an episode to Twine | jgwill/miadi-orchestration-kit `skills/miadi-chronicle-to-twine/SKILL.md` |
| the look of the books | jgwill/miadi-orchestration-kit `skills/miadi-chronicle-twine-style-signature/SKILL.md` |
| `passages` | jgwill/Miadi `packages/passages/` |
| the book page | jgwill/Miadi `app/chronicle/books/[story]/route.ts` |
