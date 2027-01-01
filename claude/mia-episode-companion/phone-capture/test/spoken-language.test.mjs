import { test } from "node:test";
import assert from "node:assert/strict";

import { spokenLanguage } from "../spoken-language.mjs";

test("a French reply is spoken in French", () => {
  assert.equal(spokenLanguage("Bonjour Jerry, c'est Mia. Le cercle est ouvert, et je t'écoute."), "fr");
  assert.equal(spokenLanguage("J’ai comparé les fichiers du studio avec ceux d’Orpheus."), "fr");
  assert.equal(spokenLanguage("Oui, c'est fait."), "fr");
});

test("an English reply is spoken in English, with French names in it too", () => {
  assert.equal(spokenLanguage("The circle is open in Episode 256, and a Mia is there listening."), "en");
  assert.equal(spokenLanguage("I read \"Le déménagement\" and the film is in place."), "en");
  assert.equal(spokenLanguage("It's done. Don't wait for me."), "en");
});

test("a French reply that names an English thing stays French", () => {
  assert.equal(spokenLanguage("Le plugin s'appelle The Studio Companion, et il est dans le kit d'orchestration."), "fr");
});

test("words that say neither keep English", () => {
  for (const text of ["", null, "OK", "Am, C, G, F"]) assert.equal(spokenLanguage(text), "en");
});
