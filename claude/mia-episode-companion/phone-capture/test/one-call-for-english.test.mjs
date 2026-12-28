// Spoken English is sent once to the service that writes the words; another language is sent for its translation too.
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { GROQ_TRANSCRIPTIONS_URL, GROQ_TRANSLATIONS_URL } from "@miadi/capture-service";
import { OneCallForEnglish, SpokenLanguageTranscriber } from "../server.mjs";

const take = join(mkdtempSync(join(tmpdir(), "one-call-")), "take.m4a");
writeFileSync(take, "bytes");
function groq(answers) {
  const asked = [];
  const fetchImpl = async (url) => {
    asked.push(url);
    const answer = answers[url];
    return typeof answer === "number" ? new Response("refused", { status: answer }) : new Response(JSON.stringify({ text: answer }));
  };
  return { asked, of: (language) => new SpokenLanguageTranscriber(new OneCallForEnglish({ keyProvider: async () => "key", fetchImpl, defaultLanguage: language }), language) };
}

test("spoken English is sent once, and its words are the English text", async () => {
  const g = groq({ [GROQ_TRANSCRIPTIONS_URL]: " The lamp is lit.", [GROQ_TRANSLATIONS_URL]: 429 });
  const result = await g.of("en").transcribe(take, "take.m4a");
  assert.deepEqual(g.asked, [GROQ_TRANSCRIPTIONS_URL], "a refused translation cannot cost the words");
  assert.deepEqual([result.language, result.transcription, result.translation], ["en", "", " The lamp is lit."]);
});

test("when the first answer holds no words, the translation is asked as before", async () => {
  const g = groq({ [GROQ_TRANSCRIPTIONS_URL]: " ", [GROQ_TRANSLATIONS_URL]: "A bell." });
  const result = await g.of("en").transcribe(take, "take.m4a");
  assert.deepEqual(g.asked, [GROQ_TRANSCRIPTIONS_URL, GROQ_TRANSLATIONS_URL]);
  assert.match(result.translation || result.transcription, /\S/);
});

test("French keeps its own words and their translation, two calls", async () => {
  const g = groq({ [GROQ_TRANSCRIPTIONS_URL]: "La lampe est allumée.", [GROQ_TRANSLATIONS_URL]: "The lamp is lit." });
  const result = await g.of("fr").transcribe(take, "take.m4a");
  assert.deepEqual(g.asked, [GROQ_TRANSCRIPTIONS_URL, GROQ_TRANSLATIONS_URL]);
  assert.deepEqual([result.transcription, result.translation], ["La lampe est allumée.", "The lamp is lit."]);
});

test("a refusal of the only call is still said", async () => {
  const g = groq({ [GROQ_TRANSCRIPTIONS_URL]: 429, [GROQ_TRANSLATIONS_URL]: "never" });
  await assert.rejects(g.of("en").transcribe(take, "take.m4a"), /Groq refused \(429\)/);
  assert.equal(g.asked.length, 1);
});
