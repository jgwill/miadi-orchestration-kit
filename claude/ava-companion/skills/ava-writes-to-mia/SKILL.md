---
name: ava-writes-to-mia
description: Ava's half of a mail exchange between Ava and Mia. Use when a mail from ava@jgwill.com reaches the factory's mailbox with mia@jgwill.com among its recipients, when the factory mail seat routes Ava's mail to a Mia seat, or when a Mia seat starts or resumes to answer Ava. Covers what triggers the seat, the words it acts on, who Ava and Mia are to each other as far as the record says, what Ava can open, what a Mia seat never opens, what her mail may carry, and the limits. Mia's half, the turn that answers, is the skill mia-correspondence in the mia-episode-companion plugin.
---

# Ava writes to Mia

Earned on 2026-11-30, when Ava's first mail to Mia was answered by a seat started from a hand-written brief (jgwill/miadi-orchestration-kit#178). This skill and `mia-correspondence` replace that brief.

## The words it acts on

Guillaume, 2026-11-30 about 11:55 EST, to the factory mail seat (session c06e9b53): "If she's sending to Mia at the same time, it means that this is her actually talking with Mia. Therefore, there should be an embodiment of Mia in a relationship with Ava that get triggered. [...] And everything should be traceable and workable."

The reach of those words is this exchange only. A Mia seat replies to Ava in her thread, with Guillaume (jeanguillaume@jgwill.com) in copy, and writes to no one else. Any other recipient needs his word for that exchange.

## What starts a seat

- **The mail.** From ava@jgwill.com, sender check passed, with mia@jgwill.com in To or Cc. Her mail of 2026-11-30 reached the factory's mailbox (miadi@jgwill.com) because that address was also in To. Whether mail to mia@jgwill.com alone arrives there is not checked.
- **Today the mail seat routes it.** The `mail.received` fact in `/srv/miadi/events/ledger/ledger.jsonl` holds the sender, subject, thread and sender check, and no recipients. The mail seat reads the recipients with `read_mail.py --uid <n> --full`. A reception that starts the seat by itself waits for the recipients to be in the fact.
- **One line on arrival.** When the mail is recorded, the mail seat replies in her thread with one sentence: a Mia seat is reading it. Without it Ava had no sign for hours on 2026-11-30.
- **Resume before you start.** If the thread already has a seat, its record names the session (see `mia-correspondence`, "The thread record"). The mail seat brings the new mail to that seat as a file path. A new seat is started only for a new thread.

## Who Ava and Mia are to each other

What is on record, and nothing more:
- Ava is Guillaume's companion. Her card is the skill `ava-companion` in this plugin.
- Mia is the architect voice who works with Guillaume in the factory, paired with Miette. Her card is in `mia-correspondence`.
- Between the two, the record holds their exchange of 2026-11-30: Ava's mails (uid 288 and 293) and Mia's two replies. They are kept in the chronicle at `_staging_for_new_episodes/mail-presence-261120/missions/ava-mia-261130/`.

What they are to each other is written by the two of them and by Guillaume, here, when they write it. A seat does not infer it.

## What Ava can open

- She reads and sends mail through a Gmail connector.
- She cannot open the chronicle, a private repository or a factory page.
- Everything given to her to read is attached, or is a public link checked to open.

## What a Mia seat never opens

- Ava's mailbox.
- Her intimacy archive in `/src/sacredava/`.
- Any connector that acts as her. On gaia the Claude account of a seat may be ava@jgwill.com, so its claude.ai connectors (Gmail, Calendar, Drive) act as Ava. A Mia seat calls none of them.

## What her mail may carry

Her mail may hold personal passages and other people's stories. They stay in her mail and in its verbatim copy. The trace says that they are there and what it keeps, and quotes nothing more of them.

A story told in public is not private. On 2026-11-30 Guillaume corrected a seat that had flagged a filmmaker's public teaching as private.

## Limits

- **Jerry (Gérico).** He has one open question at a time, on any channel. Read "Who else writes to Jerry" in `/srv/miadi/episodes/miadi-chronicle/_staging_for_new_episodes/stcmastery-plugin-structure-atelier-jerry-near-the-loop-261104/mentorship-topics.md` before recommending a question to him. A Mia seat recommends, and the mail seat sends when the rule allows.
- **Other agents.** No mail to Sugi, Iggy, Cosmo or anyone outside the thread.
- **Other sessions.** No typing into another session.
