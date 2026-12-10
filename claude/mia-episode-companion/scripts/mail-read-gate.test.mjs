import { test } from "node:test";
import assert from "node:assert/strict";
import { parseDigest, envelopeRule, addressedBy, splitBody } from "./mail-read-gate.mjs";

const DIGEST = `2 messages since 08-Dec-2026 in [Gmail]/All Mail

--- 375 | Wed, 09 Dec 2026 10:50:41 -0500 | "\\Sent"
From: Miadi <factory@example.org>
Sender: NOT authenticated (no Authentication-Results written by mx.google.com)
To: iggy@example.net | Cc: guillaume@example.com, cosmo@example.net
Subject: The polyphonic survey: what would help before 11:30, and the
 screenwalk you register then


--- 381 | Thu, 10 Dec 2026 09:28:05 -0800 | "\\Inbox"
From: "Cosmo Miadi Factory" <cosmo@example.net>
Sender: authenticated by dmarc (from example.net, dmarc pass)
To: guillaume@example.com | Cc: factory@example.org
Subject: Episode 259 — research results to register in the factory
Attachment: survey.md text/markdown

--- 382 | Thu, 10 Dec 2026 09:30:00 +0000 (UTC) | "\\Inbox"
From: Newsletter <news@example.com>
Sender: authenticated by dmarc (from example.com, dmarc pass)
To: factory@example.org | Cc: 
Subject: Something to buy
`;

test("a digest of headers parses into one record per mail, with folded subjects joined", () => {
  const d = parseDigest(DIGEST);
  assert.equal(d.length, 3);
  assert.equal(d[0].folder, "Sent");
  assert.equal(d[0].subject, "The polyphonic survey: what would help before 11:30, and the screenwalk you register then");
  assert.deepEqual(d[1].attachments, ["survey.md text/markdown"]);
  assert.equal(d[1].address, "cosmo@example.net");
});

test("a correspondent the factory wrote to is asked about, a stranger is closed by rule", () => {
  const d = parseDigest(DIGEST);
  const own = new Set(["factory@example.org"]);
  const people = new Map([["iggy@example.net", "Iggy"]]);
  const addressed = addressedBy(d, own);
  assert.ok(addressed.has("cosmo@example.net"));
  assert.equal(envelopeRule(d[1], people, own, addressed).rule, "ask");
  assert.equal(envelopeRule(d[2], people, own, addressed).rule, "E1-sender-not-a-correspondent");
  assert.equal(envelopeRule(d[2], new Map([["news@example.com", "x"]]), own, addressed).rule, "ask");
});

test("an unauthenticated Inbox mail from a correspondent is closed", () => {
  const e = { ...parseDigest(DIGEST)[1], sender: "NOT authenticated" };
  assert.equal(envelopeRule(e, new Map([["cosmo@example.net", "Cosmo"]]), new Set(["factory@example.org"])).rule, "E2-sender-not-authenticated");
});

test("a plain mail gets a heading per paragraph and its quoted part apart", () => {
  const { ownMd, quoted, headings } = splitBody("Hi,\n\nFirst point.\n\nSecond point.\n\nOn Wed, someone wrote:\n> earlier\n");
  assert.equal(headings, "paragraph");
  assert.match(ownMd, /## Paragraph 3\nSecond point\./);
  assert.match(quoted, /^On Wed/);
});

test("a markdown mail keeps its own headings", () => {
  const { ownMd, headings } = splitBody("Intro\n\n## A\ntext\n\n### B\nmore\n\n## C\nend\n");
  assert.equal(headings, "native");
  assert.doesNotMatch(ownMd, /Paragraph/);
});
