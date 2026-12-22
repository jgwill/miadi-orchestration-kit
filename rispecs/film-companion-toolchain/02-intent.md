# 02 Intent: the same companion from any host

## Desired outcome

An agent or a person on a host that never had Twine writes a companion's manifest, checks it, builds it, and opens the result beside the film. The Twee source opens in the unmodified Twine editor. Two hosts that hold the same lock and the same manifest produce the same bytes. A receipt says which film, which tools and which checks stand behind each companion.

## Current reality

- One host, gaia, has a compiler that needs no screen. It is installed in one account's home and no lock names it [S8] [S23].
- The engine a book carries depends on the machine that built it. Asked for Chapbook 2.3.1, the compiler on gaia refuses and names what it has [S9] [OB1]. Asked for a version it lacks when a newer one of the same major version is present, it takes the newer one [S7] [OB2].
- The skills that make books are written for episodes and Harlowe. They know nothing of a film's time [S10].
- The engine and the compiler exist upstream under open licences [S5] [S7]. The specifications are public, with no licence reported [S6] [OB24].

## What resolves the tension between the two

1. One lock names every tool, with the digest of the file a host receives.
2. One command per act, the same for a person, Claude Code and Codex.
3. Three renderers are built on the same fixture and measured. The first companion uses the one the measures support.
4. A host receives the tools when the person who answers for it agrees to a plan they read.
5. The receipt crosses to the Film Companion side with the companion.

## Who it is for

| who | what they gain |
|---|---|
| an author of a film | a companion they can edit in the tool they know, or in a text file |
| an agent on a host without a screen | commands that answer in text, with an exit code and a reason |
| the person who answers for a host | a plan before, a receipt after, and a way back |
| whoever maintains the kit | one place to move a version, and a test that says what moved |

## Boundaries

- It does not say what a manifest means or what a reader sees. Those are jgwill/Miadi's (`rise://jgwill/Miadi/rispecs/film-companion/SPEC.md`).
- It does not fork the Twine editor. A story format does not need it [S1].
- It does not rebuild, move or restyle a book that exists.
- It publishes nothing and installs nothing on a host by itself.
- It renders no film.
