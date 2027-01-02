# The companion's page, on a phone and on a tablet

**Built in:** `claude/mia-episode-companion/phone-capture/public/index.html`. **Tested by:** `phone-capture/test/layouts.test.mjs`, `phone-capture/test/written-page.test.mjs`, `phone-capture/test/beat-page.test.mjs` and `phone-capture/test/keyboard-page.test.mjs`. **Issues:** jgwill/miadi-orchestration-kit#294, jgwill/miadi-orchestration-kit#300, jgwill/miadi-orchestration-kit#390, jgwill/Miadi#1524. **Asked by** Guillaume on 2026-12-24 (Episode 587, take 261224100817): a layout of its own for the tablet, with room for the drawings, and parts that any companion can use.

## Desired outcome

A person talks with a companion from a phone held in one hand, or from a tablet with a drawing in front of them. Record is always in sight, in the same place, and takes the touch. What a message names is seen without leaving the conversation or the recording.

## The parts

| part | in the page | what it holds |
|---|---|---|
| Head | `.head`, `<companion-menu>` | the menu, the episode, who is listening, and where the conversation is held |
| Controls | `.dock` | Record, the time, Pause, what goes with a recording or without one (`<companion-extras>`), the companion's voice, one place where the page says what happens |
| Instead | `#instead`, in the controls | the question after a recording that failed or holds no sound, with its answers. Shown only then |
| Words | `#words` | the conversation, newest first. The only part that scrolls once a conversation is chosen |
| Pinned | `#pins` | one bar over the top of the words with what is pinned, which unfolds over them (`rispecs/pin-and-tell/`) |
| Other conversations | `#talksHere` | the episode's conversations, one touch away. Shown on tablets when the episode has two or more |
| Beside | `#shown` | the drawing or the page a message names, with its name, a way to close it and a way to its own tab. Or the keyboard, which has no tab of its own |

`<companion-menu>` and `<companion-extras>` are `@miadi/companion-message`, and `<orpheus-keyboard>` is `@miadi/orpheus-keyboard` (both in jgwill/Miadi). The others are this file's markup.

## Where they stand

The page's own size decides, in `rem`, so a larger text set on the device changes the layout as a smaller screen does.

| screen | when | layout |
|---|---|---|
| Phone | narrower than 42rem, or lower than 34rem | head, words, controls at the bottom. What is beside takes the place of the words |
| Phone on its side | 40rem or wider, and lower than 34rem | head and controls at the left (21rem), controls at the bottom. The words have the whole height |
| Tablet | 42rem by 34rem or larger | head, controls, other conversations at the left (22rem). The words have the rest |
| Tablet upright, with something beside | 42rem by 56rem or larger, upright | it takes the lower 52%, under both columns |
| Tablet on its side, with something beside | 58rem by 34rem or larger, on its side | it takes the right, and the words go under the controls |

With nothing chosen, the choices stand in the page and the page scrolls.

For a person who is moving, with gloves or one hand, a mode with three large places lies over the page. The menu's first row turns it on. It is specified in `on-the-go.spec.md`.

## Rules

- R1. Record keeps its place through a recording, a pause, the menu, a drawing opened or closed, and a message that arrives. Nothing covers it while a recording is in hand.
- R2. Every control is 44 px or more in both directions.
- R3. Nothing is wider than its part, whatever a person or a companion writes.
- R4. What a person reads stays where it is when something arrives, opens or closes. On a tablet, the card they touched stays in sight beside what it opened.
- R5. A new message shows as one bar over the words' first line. A touch brings them there.
- R6. What opens beside has no microphone and cannot take the page elsewhere. A page written in an episode reads nothing of this one. When it is closed, what played in it stops.
- R7. Miadi's and the loom's addresses open beside, and so do the pages and pictures gaia serves with a reply. Any other address opens in a tab.
- R8. While the keyboard is up, Record and the words that go with it stand above it.
- R9. The page follows the safe areas and the text size of the device.
- R10. What the page says is read with nothing over it. On a phone it shares its place with the links to the ceremony and the circle. When a text is laid whole, the links wait, and a touch on the text folds it and brings them back.

## A message without a recording

A person can write to a companion where they cannot speak, and a recording that failed does not take their words with it.

| what happens | what the page shows |
|---|---|
| Nothing is recorded, and the box holds words | **Send** in the box. A picture alone cannot be sent |
| The person adds a sound file (m4a, mp3, wav, ogg or webm, 100 MB at most) | the file's name and size, and a line that says what it goes with. It goes with the next recording or the next words by itself, like a picture. **Send it now, as if I had just said it** makes it a take instead |
| The recording ended and holds no sound | "No sound", how long it lasts, and the question |
| The recording could not begin, or gave nothing | "Nothing was recorded", the reason the browser gave, and the question when words wait |
| The microphone gives nothing while recording | "No sound" after four seconds, or "Mic is taken" when its track is muted. Stop & send stays where it is |

**The question** is one sentence and at most four answers: send what I wrote, send the sound as it is (only for a companion that
hears sound), record again, leave it in the box. The words are back in the box while it is asked. Without words it offers to
record again, and says that a picture stays in the box.

- W1. The person's words and pictures go only when the person says so. A recording without sound that nobody answers for reaches the
  companion like any other, because a very soft voice can be measured as silence.
- W2. The page names what the browser told it, and says "perhaps a call". A browser does not tell a page that there is a call.
- W3. Each recording that could not begin or gave nothing leaves one line on the host, sent later when there is no network.
- W4. The words heard in a sound file stand apart from the person's own, under "Heard in this file".
- W5. While the question is open, the page's other sentences and the links wait under it, and R1 to R3 hold.

The question's state (`insteadOf`) is apart from what draws it (`drawQuestion`), so the On-the-go mode
(`on-the-go.spec.md`) asks the same with its own places.

## The beat of a recording

A person who sings or plays to a companion that measures sound (Orpheus) hears within seconds which beat was heard, over their own recording, and puts it right with one touch. **Find the beat** stands under each of their recordings, when the host can look for it.

The card, from its top: the times, when the recording holds more than one piece of music, the number, one line for the state, the player, the four touches, and under them what changes in length.

| the line for the state | when | what stands under the touches |
|---|---|---|
| "I am looking for the beat of your recording" | the seconds after the touch, before there is a player | **Stop looking** |
| "This is the beat I heard" | Orpheus is sure | the bars and their beats, or that nobody knows where a bar begins |
| "I am not sure of this beat" | Orpheus is unsure, and Beat This! reads | "I am looking for another one, it takes a few minutes", **Stop looking**, the bars, each doubt |
| "Another beat is here", or "Grace has set another beat" | it came while the first one plays. When nothing plays, it takes the place by itself | "I am not sure of the one that plays" |
| "The other beat I heard" | the person asked for it | the same as above |
| "Set by Ada" | a person corrected or accepted the beat | "I am still looking for another beat. It will not replace this one", while Beat This! still reads |
| "I have no other beat to give" | every beat was refused | what the person can do: count it aloud, or clap it alone |

The number is the tempo, or "Between 78 and 84" when the person does not keep one.

The four touches are **This is one**, **Half as fast**, **Twice as fast** and **It is something else**. When another beat is here, the fourth is **Hear the other beat**, in the same place, and the three others wait. The service's part is in `phone-capture/README.md`.

- B1. One player for each recording, and one sound at a time in the page. A touch that changes the clicks goes on from the same place of the recording, or from its beginning when it had ended. The On-the-go mode stops them when it opens.
- B2. What a person hears is never changed under their ear by something they did not touch.
- B3. "This is one" takes the place where the finger came down. A second touch on the next "one" gives the length of the bar, and the clicks wait for it eight beats, and six seconds at most.
- B4. **No button moves under a finger**, after a touch or when another beat comes: two touches in a row reach the same button. Over the four stands only what keeps its height. When the words get too short to stay where they were, the card keeps that room.
- B5. A touch about clicks that another person has changed meanwhile is refused in words, and the card shows the new ones.
- B6. The On-the-go mode has no place for it: its three places are for recording and hearing (`on-the-go.spec.md`, G1). The card is in the whole page, one touch away.
- B7. A doubt is as easy to see as the number, because a number can be right while the clicks are in the wrong place.

## The keyboard

A person who talks with Orpheus plays a keyboard, hears it, keeps a take, and Orpheus reads that take note by note. The keyboard is the one on the screen, or a MIDI keyboard plugged into the device. Asked by Guillaume on 2027-01-01 (Episode 587, take 270101150300), from Jerry's prototype.

**Play a keyboard** stands in the box with pictures and sound files, only for a companion that hears music. It opens beside, and the box folds.

| what the person does | what the page shows |
|---|---|
| Opens it | the keys, **Start a take**, and **Connect a MIDI keyboard** where the browser has MIDI. Where it has none, one sentence says so under the keys |
| Plays | the keys that sound, the name of the chord and its notes |
| Ends a take | how long it is and how many notes, **Add it to my message**, **Start another take**, **Hear it** |
| Adds it | the box counts one more thing added. The take goes with the next recording or the next words, by the way every file goes |
| Records while it is open | the keys fade and are silent, and a sentence says that they wait. A take in progress ends and is kept |
| Closes it, opens a drawing, or starts the On-the-go mode | the take ends and is kept. It is there when the keyboard is opened again |

- K1. The keyboard has no way of its own to gaia. A take is a MIDI file in the person's message, and the person sends it.
- K2. No key sounds while the microphone is open. The keys are silent before the page asks for the microphone.
- K3. The browser asks for the MIDI permission when the person touches **Connect a MIDI keyboard**, and never before.
- K4. The clock of the file is 120 and says nothing of the music's tempo. The file says so in words, and so does Orpheus's skill.
- K5. A voice that arrives waits until nobody has played for ten seconds.

### Which browsers hear a keyboard that is plugged in

Read on 2027-01-01 in MDN's browser-compat-data and at caniuse.com/webmidi.

| browser | a keyboard plugged in | the keys on the screen |
|---|---|---|
| Chrome on Android | yes, after the person allows it. This is the first device to serve | yes |
| Chrome and Edge on a computer | yes, after the person allows it | yes |
| Firefox on a computer | yes, from version 108, after the person allows it | yes |
| Firefox on Android | no | yes |
| Safari on a Mac | no | yes |
| every browser on iPhone and iPad | no. They all run on WebKit, which has not put Web MIDI in and names tracking by fingerprint as the reason (webkit.org/tracking-prevention) | yes |

A browser gives MIDI to a page only at an `https` address or at `localhost`. The page has to be opened in the browser itself: a page shown inside another app may have no MIDI.

### Notes that come from anything else

What makes a take out of notes (`@miadi/orpheus-core/played-take`) knows nothing of MIDI ports, of a page or of a browser. It takes a note that begins, a note that ends or a pedal, each with its time. The element has one way in for them, `play(event, at)`, and the cable and the keys on the screen both use it. Hands in front of a camera, a phone that is tilted or a sound that is sung would give the same events through it. None of these is built.

## What a companion can change

- **Its name.** The page takes it from the conversation's record, for the head, the voice's button and each message.
- **Its voice**, which gaia renders for each reply.
- **The colours**, eight names in `:root` (`--bg`, `--panel`, `--line`, `--ink`, `--muted`, `--mint`, `--live`, `--gold`). Every companion has the same ones today.

A companion changes neither the place of a part nor its size, so a person who knows one companion's page knows the next.

## Decisions

### D1. The controls under the thumb on the phone, the drawing beside on the tablet

Three layouts were made as working pages on an invented conversation, and are kept in `layouts/` with the program that takes their pictures: `o1` (the drawing beside), `o2` (the conversations beside), `o3` (the controls under the thumb). A critic read them as a person who records while walking, then as a person who sits with a tablet. The critic, Mia and the session that built them agreed on `o3` for the phone and `o1` for the tablet. On 2026-12-25 Guillaume asked that the work be finished, and the two were built on that agreement. Guillaume had not chosen between the three.

The tablet also takes from `o2` the other conversations under the controls.

### D2. To choose another layout

A layout is only the rules under "where each part stands" and the container queries of the page's styles: which part has which place, at which size. Change `grid-template` there. The markup, the script and the parts stay. R1 to R10 and their test hold for any layout.

### D3. Miadi draws the drawings

The three working pages held a small drawing board of their own. The page opens Miadi's in a frame, which already keeps a person's marks and walks through a drawing with them.

## Not tried

A real iPhone and a real iPad. The tests run in WebKit on gaia at 390 × 664, 440 × 760, 844 × 342, 820 × 1106 and 1180 × 746, the keyboard for writing is simulated, and Safari's bar is not there.

A MIDI keyboard. Neither Chrome on Android nor Chrome on a computer was tried with a real one, and the sound of the keys was not heard on a real phone. The tests put a stand-in in the place of the browser's MIDI, because the account that runs them on gaia cannot open the computer's MIDI ports.
