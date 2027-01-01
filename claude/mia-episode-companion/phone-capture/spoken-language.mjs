// The language a reply is spoken in. A companion answers each person in their language, and the voice layer
// has a voice for each (@miadi/voice, voice-map.ts), so the page says which one the words are in. Until
// January 1, 2027 it said "en" for every reply, and French words were read by an English voice.
// Counted on small words that one language has and the other has not. Equal counts, or none, keep English.
const FRENCH = new Set("le les des du une est et sont dans avec pour sur pas ne que qui vous nous je tu il elle ils elles ce cette ces mon ton son ta sa mes tes ses leur leurs mais ou où donc très aussi être avoir fait peut au aux quand comme plus bonjour merci oui voici ici à".split(" "));
const ENGLISH = new Set("the and is are in with for not that who which you we i he she they this these my your his her its their but or so very also be have has can at when as more hello thanks yes here to of it was were from will".split(" "));
// j'ai, c'est, qu'on, l'épisode: one written word, its first part French.
const ELIDED = /(?:^|[^\p{L}])(?:j|c|d|l|m|n|s|t|qu|jusqu|lorsqu|puisqu)['’](?=\p{L}{2})/giu;

export function spokenLanguage(text) {
  const said = String(text ?? "").toLowerCase();
  let french = (said.match(ELIDED) ?? []).length, english = 0;
  for (const word of said.match(/\p{L}+/gu) ?? []) {
    if (FRENCH.has(word)) french += 1;
    if (ENGLISH.has(word)) english += 1;
  }
  return french > english ? "fr" : "en";
}
