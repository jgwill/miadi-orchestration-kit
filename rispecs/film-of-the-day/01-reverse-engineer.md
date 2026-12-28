# 01 Reverse-engineer: what making one film showed

One film was made on December 24, 2026, in Episode 587 (miadi-chronicle://587): 1 minute 55 seconds, nine scenes, on the hours from December 23, 15:00 to December 24, 19:00. `[S…]` names a source and `[OB…]` an observation in [`06-source-ledger.md`](./06-source-ledger.md).

## A. Core creative intent

Guillaume asked for a short film of the last 24 hours, with pictures of what was built, our own diagrams, a few bars of music and Mia's narration, and for a page beside it. The film tells a person what changed for them. It is not a report of the work.

## B. How it was made, in the order it was made

| | step | what it took | what it showed |
|---|---|---|---|
| 1 | read the merged changes of the day | 30 titles and descriptions | nine of the thirty changed something a person can open, see, hear or do [OB1] |
| 2 | find the question | one reading of the nine | nobody had planned the day around a question. One held most of it: when a person speaks to their companion, how do they know they are heard? [OB2] |
| 3 | choose a picture for each scene | the pictures that the day's trials had already taken | a picture has to be opened and looked at before it is used. A code to scan is read by a program first, because it can carry a real address [OB3] |
| 4 | say the words | nine voices, by the `miadi-voice` server | the voice gives the length of everything else. One sentence was not true and was said again [OB4] |
| 5 | write the music | four bars of melody, then a score as long as the voices | scenes counted in bars start with their voice and their music [OB5]. The music tool heard one sound that the score does not have, and the film shows it [OB6] |
| 6 | draw the picture | one web page moved by one clock, photographed | this is the slow part: 25 to 35 minutes on a busy host. Drawing scene by scene lets a correction cost one scene [OB7] |
| 7 | join and check | under two minutes | length, loudness, voice over music, every scene looked at from the finished file |
| 8 | build the page | seconds | a card on the phone page opens no video. A page that holds the drawing and the sound plays the film there [OB8] |
| 9 | have the page read by a critic | six minutes | three things broke on a phone, and the maker had seen none of them [OB9] |

The film was finished 62 minutes after the work began. The page, its corrections and this text took the rest of the evening.

## C. What exists already

| exists | what it gives this work | source |
|---|---|---|
| `miadi-film` | the films of an episode, and the storing of a checked version in the factory's media storage | [S2] |
| the workspace of a film, `<episode>/film/<yymmdd>-<name>/` | a place and a record, `film.json`. Designed, not in service | [S3] |
| `orpheus-companion`, `music.mjs` | renders a score and hears a recording | [S4] |
| the `miadi-voice` server | says a text with a companion's voice, and keeps a record | [S5] |
| the media storage | one address for a film, for a person signed in | [S6] |
| the Film Companion | five rules for a reading beside a finished film. Specified, not built | [S7] |
| `mia-episode-companion` | the companion that knows the episode, and the phone page where a person finds a card | [S8] |

## D. What nobody holds

No text says who reads the day, on which days there is a film, or what the film may never contain. No code reads the day's changes. The scripts that made the first film are in its episode and serve that film only.
