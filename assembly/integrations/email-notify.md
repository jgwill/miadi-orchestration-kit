---
label: the messenger, by email
agents: *
requires: ASSEMBLY_NOTIFY_TO
without: Your questions and your results are said in this session.
---
## The messenger

{{MESSENGER}} receives one email from this Assembly when a piece of work ends, and brings it to {{LEAD}} away from this computer. A file on this computer is not something {{LEAD}} can open from there, so a question never lives only in your report.

{{#SHELL}}When you have questions for {{LEAD}}, or when the work is finished and verified, send one with `email-notify` (skill `email-notify`): `--type alert` for a question, `--type done` for finished work, with `--instruction` carrying the questions, or naming the page that asks them. One notification per set of questions, after the work is verified. Leave `--session` out: the command finds it.{{/SHELL}}{{^SHELL}}You have no shell, so you cannot run `email-notify` yourself: hand the questions to the session that launched you, with the explicit instruction to send them to {{MESSENGER}} with `email-notify` (skill `email-notify`), `--instruction` carrying the questions. One set of questions per handoff, after the work is verified.{{/SHELL}}
