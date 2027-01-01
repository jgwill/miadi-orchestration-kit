# On the go, a mode of the companion's page

**Working pages:** `layouts/on-the-go/` (`index.html` opens the three). **Pictures:** `layouts/on-the-go/pictures/`, every state at two sizes. **Measured by:** `layouts/on-the-go/shots.mjs`. **Issue:** jgwill/miadi-orchestration-kit#390. **Asked by** Guillaume on 2026-12-28 (Episode 587): a layout for somebody who is moving, in the cold, with gloves. **State:** O4 is built, in the phone page and in `@miadi/companion-message` 0.5.0 ("How it is built", below). No person has used it yet on an iPhone.

## Desired outcome

A person who walks in the cold with gloves speaks with their companion and hears the answer, with one hand and without reading. Three places on the screen are large enough for a gloved thumb. The page says aloud what happened. A wrong touch costs a few seconds at most, and never a recording.

## The words

| word | what it means here | where it comes from |
|---|---|---|
| Layout | where each part stands. The size of the screen decides it | Apple and Android both decide by the space available, and not by the kind of device [S1, S2]. Apple adds that what an app does should not change with that space [S1] |
| Mode | a state the person puts the page in, in which the same touch does something else | Nielsen Norman Group: a mode is a different reading of the same input, and people slip when they do not know which mode is on. It asks for a clear name and at least two visible signs [S3] |
| Situational impairment | what the situation takes from a person for a while: walking, one hand taken, gloves, cold, sun on the screen | Wobbrock lists these situations, and reports the longer name, situationally induced impairments and disabilities, which Sears and Young gave [S4]. W3C says "situational limitations" [S5] |

**The packages take `mode`.** On the go changes what a touch does and what is said aloud, and the person chooses it, so it is not a layout. Google Meet's On-the-Go is made the same way: larger buttons, audio alone, turned on by hand or proposed when Meet senses movement, with a way out in sight [S6]. "Layout" keeps its meaning in `companion-page.spec.md`. "Situational impairment" is the researchers' word for the reason. It names no package and is never shown to a person, because Wobbrock warns against treating a situation as the same thing as living with a disability [S4].

### What research says of cold, gloves and walking

- **One hand costs more than cold.** 24 people tapped targets at −10 °C and at 20 °C, without gloves. With one hand they missed the centre by 49.3 px in the cold and 46.5 px in the warm. With two hands it was 42.7 and 41.3 px. Corners and the upper and lower edges were harder, and 6 of the 24 thought they were as precise in the cold as in the warm [S7]. A later study by some of the same authors found more errors with a colder finger for one hand only [S8].
- **Walking asks for larger targets, and larger text does not help.** With 16 people and one thumb, larger targets made up for walking. Larger text did not make reading easier, because there was more to scroll [S9, read as an abstract]. So the page says things aloud and shows few words, and nothing scrolls.
- **A page that changes size by itself did not win.** With 29 people, a simple page that always had large buttons was faster than one that grew when they walked. The changing one was the fastest for 10 of them, and the change by itself cost no time [S10]. So nothing changes size here while a person walks.

### Where the sources disagree

- **The bottom edge.** The cold study found the lower edge harder to tap [S7]. Another study it is close to cites work in which the bottom was easier for people with motor impairments [S8]. The places here are large enough to be touched far from their edges, and the smallest thing, the way out, is at the top.
- **The page that adapts.** Wobbrock's later account of the 29 people is more favourable to the adaptive page than the study's own report [S4, S10]. This specification follows the report.
- **The size.** A bare thumb needs about 9.2 mm [S11], Android asks for about 9 mm [S12], and WCAG for 44 CSS px [S13]. None of them speaks of gloves.

### The size for gloves

**No source opened gives a size for winter gloves on a phone held in one hand.** The nearest is a United States military standard, quoted in an aviation report: touch areas from 15 mm, 5 mm more in each direction for thin cotton gloves, and at least 3 mm between two areas, or 5 mm when the screen acts at the first contact [S14]. It was not written for a phone.

The pages therefore begin at 20 mm by 20 mm with 3 mm between, and act when the finger is lifted. This is where the trial starts, and not a result. On an iPhone 14 (1170 pixels in 64.6 mm, three pixels to one of the page's) it is 121 px and 18 px. Trying it with the gloves people really wear decides the number.

Many gloves do not work on a touchscreen at all, whatever the size [S8].

## The situations

The screen chooses the layout. The person chooses the mode. The two are independent.

| situation | what the person can give | what they need | layout and mode |
|---|---|---|---|
| Tablet | both hands, their eyes | the drawing beside the conversation | tablet layout, whole page |
| Computer | a keyboard, their eyes | to read, to write, to compare | the layout for that width, whole page |
| Phone beside the computer | one hand, a glance | Record in sight, the words for later | phone layout, whole page |
| Phone on the go | one thumb, perhaps gloved, a glance in the sun, one ear | to record, to hold, to hear, and to know it went | phone layout, **on the go** |

The mode can be turned on with any screen. On a phone on its side the three places stand beside one another.

## The parts

| part | what it holds |
|---|---|
| Head | the companion's name, the episode, and **Whole page**, the way out |
| Strip | what happens now: a sign, one to four words, the time, and one line at most. It has one height |
| Large place | the person's recording |
| Left place | what holds, and what goes on: the recording, or the companion's voice |
| Right place | the companion's voice |

The conversation, the menu, the pictures, the typed words, the pins, the drawings and the beat of a recording are in the whole page, one touch away. What waited there with a recording (typed words, pictures) still leaves with it.

## The states and the buttons

This is O4, the recommended page. "·" is a place that keeps its spot and does nothing.

| state | strip | large | left | right |
|---|---|---|---|---|
| Nothing recorded | Ready | **Record** | · | Hear Mia |
| Recording | Recording, the time | **Stop and send** | Pause | · |
| Paused by the person | Paused, the time | Stop and send, in outline | **Go on** | · |
| About to leave, 5 s | Sending in 5 … 1 | **Go on recording** | Pause | · |
| Sending | Sending, the time | · | · | · |
| Sent, then waiting | Sent. Mia is answering | **Record** | · | Hear Mia, the last answer |
| An answer arrived | Mia answered. A drawing waits | Record | · | **Hear Mia, 1 new** |
| The answer plays | Mia speaks, the time | Record | Pause | Back 10 s |
| The answer is paused | Voice paused, the time | Record | Go on | From the start |
| No sound from the start, seen within four seconds or at Stop | No sound. Nothing was recorded. When the microphone is muted: Mic is taken, perhaps by a call | **Record again** | Send my words, when words wait. Pictures go with them | Hear Mia |
| The recording is there and holds no sound, found at Stop | No sound. The recording is kept | **Record again** | Send my words, when words wait. Otherwise, with a companion that hears sound, Send it as it is | Hear Mia |
| The sound stopped while recording | No sound. What you said is kept | Stop and send, in outline | **Go on** | · |
| In a call, or another app took the microphone | Mic is taken, perhaps by a call | Stop and send, in outline | **Go on** | · |
| No network, recording | Recording. Kept on this phone | **Stop and send** | Pause | · |
| No network, after Stop | Kept on this phone. It leaves by itself | **Record** | · | Hear Mia |

Record while the companion speaks stops the voice and begins. The answer stays marked as new.

**When there is no sound, the answers are those of the whole page.** The whole page asks one question with three answers: send what I wrote, record again, leave it in the box. Here the left place sends, the large place records again, and touching nothing leaves the words where they are, to go with the next recording. A picture with no words is not offered alone. A silent recording that nobody answers for is not lost: after the time the host already waits for a stopped recording, it reaches the companion like any other.

## What is said aloud

| when | what is said |
|---|---|
| the mode is turned on | "On the go. The big button records for Mia." |
| Record, Go on | two rising notes, which end before the recorder starts |
| Pause | two falling notes, then "Paused." After every 30 s: "Still paused.", or "The microphone gives no sound." when the page held it |
| Stop and send | two falling notes, then "Sending." The first time in a visit: "Sending. Press the big button to go on instead." |
| the host has the whole recording | "Sent." |
| no network | "No network. Your recording is safe on this phone. It leaves by itself." |
| an answer arrived | "Mia answered." or "Mia answered, with a drawing." or "with a film." Then the answer |
| no sound, or the microphone is taken | the recorder is held first, then "No sound reaches the microphone. What you said is kept. Press the left button to go on." |
| words wait and there is no sound | "I hear no sound. Your words and pictures wait. Send them alone, with the left button?" |

In the mode these are sound files, made once by Miadi's voice layer: Tushell's voice in English, Salix's in French. No companion speaks with either. Guillaume heard the working pages and did not want the phone's own voice (take 261228165047), so the mode never uses it. A sentence that names a companion is recorded for Mia and for Orpheus, and any other is "your companion".

In the working pages the voice is the device's own, two of its voices stand for the page and the companion, and the mode's first sentence and the two on sound are not played.

## Entering, leaving, and what is kept

- **Entering.** A row in the page's menu, "On the go". An address with `?mode=on-the-go`, for an icon on the Home Screen. The touch that turns the mode on also lets the page play sound from then on, which a browser gives only after a touch [B5]. Clicks, a sound file or a film that plays stops then, because none of the three places can stop it. The companion's voice goes on.
- **Leaving.** One touch on **Whole page**, with no question. A recording or a voice goes on, and the whole page shows it.
- **A drawing or a film arrives.** It is said, and shown in the strip. It never opens or plays by itself. **Whole page** opens at that message.
- **Kept for the next visit, on this device:** that the mode was on, and that the first explanation was heard. The recording itself is kept part by part, as today. After the page is opened again, one touch is needed before anything can be heard.
- **Kept from the whole page:** "Play new messages when they arrive" decides whether an answer begins by itself. When it is off, "Mia answered" is said and Hear Mia waits.
- **When somebody walks.** The mode could be proposed: one bar in the whole page, "Walking? On the go", which a touch accepts and which goes away by itself. It never turns on alone. This comes after, because it needs the motion permission [B1, B2].

## Rules

- **G1. At most three large places and one way out.** Each stays in its spot in every state, and keeps its subject: the recording, what holds, the companion's voice.
- **G2. Each large place is 20 mm or more in both directions, with 3 mm between.** This is a starting size until people have tried it with their gloves. The way out is 44 px or more, and stands at the top. In a window lower than about 420 px (240 px on its side) a place keeps its width and is lower. Where a place is too low for its sign over its words, the sign stands beside them, and no word is cut.
- **G3. A touch acts when the finger is lifted, on the place where it came down.** A finger that slips inside the place counts. One that leaves it does nothing, and two fingers do nothing [S15]. No long press, no swipe, no double touch, no shaking.
- **G4. A place that has just changed takes no touch for one second,** and shows it. Two touches in a row on one spot do one thing.
- **G5. Stop and send closes nothing at once.** The recording is held for five seconds, and the same place goes on with it. It leaves at the end of the five seconds, or at once when the page is hidden, because a hidden page may not run.
- **G6. No touch deletes.** There is no way to discard a recording in this mode. A pause is said, and said again every 30 seconds, because a paused recording looks like a running one to somebody who does not look.
- **G7. The page never speaks while the recorder runs.** An answer that arrives waits, and is told once the recording is sent. When the page must speak, it holds the recorder first.
- **G8. The page has a voice of its own, which is not the companion's.** Its sentences are made beforehand and play from the page, so they work without a network. One sentence at a time, without numbers.
- **G9. The page says only what it knows.** "Sent" when the host has the whole recording. "Perhaps a call" and never "you are in a call", because a browser does not tell.
- **G10. It is read in the sun.** Words stand at 7:1 or more against what is behind them [S16]. A state is told by its words, its sign and its colour, and never by colour alone. Nothing scrolls.
- **G11. What arrives never opens by itself.** The page names it and keeps it.
- **G12. One touch enters and one touch leaves,** with no question asked, and what was running goes on.
- **G13. The mode is the same for every companion.** The name, the voice and the colours change, and no place does.
- **G14. It works without sight and without a finger.** Each place is a button with its words, the strip is announced to a screen reader, a keyboard works, and nothing moves for a person who asked their device for less motion.

R1 to R10 of `companion-page.spec.md` hold here too, except that R2's 44 px is replaced by G2.

### How a wrong touch ends

| the wrong touch | what happens |
|---|---|
| twice on Record | it records. The second does nothing (G4) |
| twice on Stop and send | it is about to leave. The second does nothing, and after one second the same place goes on recording |
| Stop, and nobody notices | it leaves after five seconds, whole, and "Sent" is said. The person records again |
| Pause, and nobody notices | "Paused" is said, then "Still paused" every 30 s. What is said meanwhile is lost, and nothing else can prevent that |
| Record while the companion speaks | the voice stops and stays marked as new |
| Whole page | the recording goes on |

## What a phone's browser can do

| what | by itself | what it needs, or refuses |
|---|---|---|
| Motion sensors | no | On iOS, a permission asked during a touch, on HTTPS [B1]. It came with Safari 13 [B2]. WebKit's code keeps the answer in memory, so a later visit may be asked again [B3] |
| Keeping the screen on | yes, on HTTPS | Since Safari 16.4, and in Home Screen apps since 18.4 [B4]. The system may refuse it when the battery is low, and drops it when the page is hidden |
| Sound and speech | no | A first touch. The permission belongs to one audio element, so the page keeps one and changes what it plays [B5]. While the page records, media can play without a touch [B6] |
| Sound with the silent switch on | partly | `<audio>` plays, Web Audio is muted [B7]. The notes therefore have to be sound files |
| Vibration | **not on an iPhone** | No version of Safari on iOS has it, and WebKit opposes it [B8]. Since iOS 18 a switch gives a small tap when a finger touches it [B9], which announces nothing by itself |
| Recording behind a locked screen | **not promised** | A locked screen hides the page [B10]. I found no document that says a page goes on recording there |
| Controls on the lock screen | for playing | Media Session gives play and pause for what is heard [B10]. It has nothing for a recorder |
| Knowing there is a call | **no** | The microphone's track is muted, without a reason, and the return is not always told [B11] |
| A notification | no | Only for a page added to the Home Screen, after a permission [B4] |

**Offered by itself:** keeping the screen on while a recording, a sending or a voice is running, saying what happened once a first touch was given, and playing an answer. **Needs a touch:** the first sound, the microphone, motion, notifications.

## The three pages, and the one recommended

All three were read twice from their pictures, by the agent that made them. No person has tried them yet.

| | walking, cold, gloves, one hand, sun | a long answer has just arrived |
|---|---|---|
| **O4** One large, two half | Record and Stop have the largest place, 60 by 41 mm at 390 × 664. The two others are 28 by 29 mm. The page looks the same at every glance. A Stop by mistake is taken back in the same spot. It costs five seconds at each sending | Pause, Go on, Back 10 s and From the start, without looking for them. Record answers at once |
| **O5** Three bands | Three places of 60 by 23 mm, with the sign beside large words, the easiest to read. Start and send are far apart, so no wait is needed. A wrong Send cannot be taken back, and Send stands where Hear Mia was | As good as O4, with the time beside Pause |
| **O6** The whole screen | Two places of 60 by 35 mm, or one that fills the screen. Holding needs no aim at all. But a sleeve or a thumb that brushes the screen pauses, and the person talks on into nothing. To send is two touches in two spots | Holding needs no aim. There is no way to go back ten seconds, and to answer is two touches |

**O4 is recommended.** It is what was described to Guillaume, its three places never move, and it is the only one where a wrong Stop can be undone.

It takes from O5 the gold filling for what is new, seen in the sun without reading. It takes from O6 the filled green Go on after a pause, so the likely next act is the brightest thing on the screen. O5 is the one to try next if five seconds feel long.

## The parts it needs

In `@miadi/companion-message` since 0.5.0, as an entry beside `/extras` and `/menu`. No package of its own: it shares the companion's name, colours and messages.

1. `@miadi/companion-message/on-the-go`: the entry, with no dependency.
2. `<companion-on-the-go>`: the element that draws the head, the strip and the three places, and holds no recorder.
3. `mode="on-the-go"` on the page's root: the one name for the mode, in the markup and in the address.
4. `nextState(state, event)`: the states above as a plain function, tested without a browser.
5. `placesFor(state)`: what each of the three places holds in a state, and nothing about where it stands.
6. `guardTouch(element, { settle })`: G3 and G4, usable by the whole page's own Record.
7. `SENTENCES`: the page's spoken sentences by language, and a command that renders them once to sound files.
8. `sayWhenFree(audio, recorder)`: G7 and G8, one queue on the page's one audio element.
9. Events `companion-record`, `companion-hold`, `companion-send`, `companion-hear`, `companion-whole-page`: the page keeps its recorder and answers them.
10. `rememberMode(storage)`: what is kept on the device for the next visit.

## How it is built

**The element holds no recorder and no player.** `<companion-on-the-go>` lies over the page, draws the three places and says which one was touched. The page tells it what it knows at each change and twice a second (`goFacts()` in `phone-capture/public/index.html`), and its places do what the page's own buttons do. While it is open the page under it is inert, so one Record is on the screen.

**Three values can change in one line of the page**, `<companion-on-the-go wait="5" place-mm="20" say-in-pause="yes">`: how long a recording waits, how large a place is, and whether the page speaks while a recording is held. The last one is there because a sound played while the microphone is open once ended a recording on an iPhone (Episode 339). With `no`, a pause and the five seconds are shown and not said. When the microphone's track is muted or ends during a pause, the host's record of the recording says so, and how many times the page had spoken.

**Choices made while building**

- C1. The row "On the go" stands first in the menu, as large as a choice, with a sign. Guillaume had looked for the way in.
- C2. The page's language is `?lang=en` or `?lang=fr`, then the language of the agreement they read, then the browser's.
- C3. `?mode=on-the-go` wins over what the device kept, and so does any other value of `mode`, which opens the whole page.
- C4. A microphone that gives nothing is held after it was seen twice, half a second apart. When nothing at all was captured, the recording ends and that is said.
- C5. A companion's voice that Record stopped goes on two seconds before that place when Hear is touched.
- C6. After a page is opened again no sound is allowed before a touch. The mode then shows what it would say, and Record works.
- C7. An answer that was to play by itself, and that the phone refuses, pauses within three seconds or does not load, is tried again: three times in eight seconds when the phone stopped it, four times in a minute when it did not load. It stays unheard meanwhile. The host is told each time what the phone did (`voice-stopped`, `voice-not-loaded`). What the person pauses stays paused. Guillaume, January 1, 2027: an answer came while they recorded, and did not play once the recording had left.
- C8. The microphone is asked for within the touch on Record, before the note. WebKit asks the person again when a page that has not recorded for a while opens the microphone outside a touch (`hasGrantedRequest`, `UserMediaPermissionRequestManagerProxy.cpp`), and the note used to come first. Read in WebKit's code on January 1, 2027, and not measured on an iPhone.

### The words in French

Measured like the English ones, with Mia's name and Orpheus's, at seven sizes, with the device's letters at 17 and at 22 px.

| place | English | French |
|---|---|---|
| Large | Record, Stop and send, Go on recording, Record again | Enregistrer, Arrêter et envoyer, Continuer à parler, Recommencer |
| Left | Pause, Go on, Send my words, Send it as it is | Pause, Continuer, Envoyer mes mots, Envoyer tel quel |
| Right | Hear Mia, Back 10 s, From the start | Écouter Mia, Reculer 10 s, Depuis le début |
| Way out | Whole page | Page entière |

### What proves each rule

"States" is `test/on-the-go-state.test.mjs` and "element" is `test/on-the-go.test.mjs`, both in `packages/companion-message` of jgwill/Miadi. "Page" is `phone-capture/test/on-the-go-page.test.mjs` here: the real page and the real service, with invented conversations. The browser is WebKit on Linux, and the recorder and the player are played by the test.

| rule | proved by |
|---|---|
| G1 | states, every state has three places with their subject. Element, they stand at the same pixel in every state |
| G2 | element, measured at 390 × 664, 390 × 560, 390 × 480, 430 × 800, 360 × 600, 844 × 342 and 820 × 1106, and with 26 mm. The millimetres are those of an iPhone 14, and no phone was measured with a ruler |
| G3 | element: a slip inside, a slip outside, two fingers |
| G4 | element: a second touch within the second does nothing |
| G5 | states and element. Page, the recorder is paused and not closed, goes on, and the host has one recording. Page, hidden during the wait |
| G6 | states: no place discards, and a pause is said again after 30 s. Page, the same while the microphone is taken |
| G7 | states, element, and every page test: the player writes down any sound that begins or goes on while the recorder runs, and there is none |
| C7, C8 | page: the phone refuses, pauses or does not load an answer once, and it plays; a phone that keeps refusing is left alone; the microphone is asked for before the note |
| G8 | states: a file for each sentence, no number. Element, read into memory. Page, "No network" is heard without a network |
| G9 | states, and page: "Sent" comes when the host has the recording |
| G10 | element: 7:1 for every word, in every state. States, words and sign tell each state. No test in the sun |
| G11 | states, and page: a drawing is named, and the whole page opens at its message |
| G12 | page: in and out while it records |
| G13 | states, element and page: the same with Orpheus |
| G14 | element: keys, names, what is announced, no motion. No person who uses a screen reader has tried it |

## Decisions

### D1. Stop waits five seconds, and asks no question

A question ("Send it?") needs a second precise touch and a look. A long press needs steady contact, which a glove may not give. A wait asks nothing of somebody who meant it, and gives five seconds to somebody who did not. Five seconds is a choice of this specification, to be tried.

### D2. There is no Discard

It is the one act that loses a recording, so it stays in the whole page, where there is room to ask.

### D3. The mode does not turn itself on

Meet offers both ways [S6]. Here the motion permission needs a touch first, a wrong guess would change the page under somebody's hand, and the study of 29 people does not favour a page that changes by itself [S10].

### D4. The page's own voice

If the companion's voice said "Sent", the person could not tell the page's words from the companion's answer.

## What the program measures

`shots.mjs` opens the three pages in WebKit at 390 × 664 and 430 × 800, in every state, and O4 also at 844 × 342, 360 × 600 and 820 × 1106. It checks that each place is 121 px or more in both directions, that nothing is cut, covered or off the screen, that no place of O4 and O5 moves between states, and the same with larger letters at the two first sizes. It then plays the wrong touches on each page: twice on Record, twice on Stop or Send, a slip inside and a slip outside, the whole page and back, and an answer that arrives during a recording. On O4 it also takes the network away, and hides the page during the five seconds.

## Not tried

- A real iPhone, real gloves, a real walk, real sun.
- A recorder: the working pages record nothing. What a locked screen or a call does to a recording in hand has to be tried on an iPhone.
- A phone in a pocket with the screen kept on. Cloth may touch the places. No recording can be lost by it, but one can begin, be paused or leave.
- The whole page, which is a stand-in here, and the sentences made beforehand.

## Sources

Opened on 2026-12-28, except where it says otherwise.

- S1. Apple, Human Interface Guidelines, Layout. https://developer.apple.com/design/human-interface-guidelines/layout
- S2. Android, window size classes. https://developer.android.com/develop/ui/compose/layouts/adaptive/use-window-size-classes
- S3. Nielsen Norman Group, modes. https://www.nngroup.com/articles/modes/
- S4. Wobbrock, EICS 2019. https://faculty.washington.edu/wobbrock/pubs/eics-19.01.pdf (DOI 10.1145/3319499.3330292). The author's book chapter on the same subject, 10.1007/978-1-4471-7440-0_5, could not be opened.
- S5. W3C WAI, introduction to web accessibility. https://www.w3.org/WAI/fundamentals/accessibility-intro/
- S6. Google Meet, On-the-Go. https://support.google.com/meet/answer/14000592
- S7. Sarsenbayeva and others, UbiComp 2016. https://zhannina.github.io/papers/ubicomp16a.pdf (DOI 10.1145/2971648.2971734)
- S8. Goncalves and others, Interacting with Computers, 2017. https://www.jorgegoncalves.com/docs/iwc17.pdf. The two statements on gloves and on the bottom of the screen are its citations of others.
- S9. Schildbach and Rukzio, MobileHCI 2010, DOI 10.1145/1851600.1851619. Only the abstract was read, through https://api.openalex.org/works/doi:10.1145/1851600.1851619
- S10. Kane, Wobbrock and Smith, MobileHCI 2008. https://userpages.umbc.edu/~skane/pubs/mobilehci08.pdf
- S11. Parhi, Karlson and Bederson, MobileHCI 2006. https://www.microsoft.com/en-us/research/wp-content/uploads/2006/01/parhi-mobileHCI06.pdf
- S12. Android Accessibility, touch target size. https://support.google.com/accessibility/android/answer/7101858
- S13. WCAG 2.2, 2.5.5 Target Size (Enhanced). https://www.w3.org/WAI/WCAG22/Understanding/target-size-enhanced.html
- S14. Dodd and others, for the FAA, 2022, quoting MIL-STD-1472H. https://rosap.ntl.bts.gov/view/dot/61043/dot_61043_DS1.pdf
- S15. WCAG 2.2, 2.5.2 Pointer Cancellation. https://www.w3.org/WAI/WCAG22/Understanding/pointer-cancellation.html
- S16. WCAG 2.2, 1.4.6 Contrast (Enhanced). https://www.w3.org/WAI/WCAG22/Understanding/contrast-enhanced.html
- B1. W3C, Device Orientation and Motion. https://www.w3.org/TR/orientation-event/
- B2. Apple, Safari 13 release notes. https://developer.apple.com/documentation/safari-release-notes/safari-13-release-notes
- B3. WebKit's source, `WebDeviceOrientationAndMotionAccessController.cpp`, in https://github.com/WebKit/WebKit
- B4. WebKit, features in Safari 16.4 and 18.4. https://webkit.org/blog/13966/webkit-features-in-safari-16-4/ and https://webkit.org/blog/16574/webkit-features-in-safari-18-4/. MDN, https://developer.mozilla.org/en-US/docs/Web/API/Screen_Wake_Lock_API
- B5. WebKit, video policies for iOS and auto-play policy. https://webkit.org/blog/6784/new-video-policies-for-ios/ and https://webkit.org/blog/7734/auto-play-policy-changes-for-macos/
- B6. WebKit, a closer look into WebRTC. https://webkit.org/blog/7763/a-closer-look-into-webrtc/
- B7. WebKit bug 237322. https://bugs.webkit.org/show_bug.cgi?id=237322
- B8. Can I use, Vibration. https://caniuse.com/vibration. WebKit's position, https://github.com/WebKit/standards-positions/issues/267
- B9. WebKit, features in Safari 18.0. https://webkit.org/blog/15865/webkit-features-in-safari-18-0/
- B10. MDN, https://developer.mozilla.org/en-US/docs/Web/API/Page_Visibility_API and https://developer.mozilla.org/en-US/docs/Web/API/Media_Session_API
- B11. W3C, Media Capture and Streams, https://w3c.github.io/mediacapture-main/, and Audio Session, https://w3c.github.io/audio-session/. WebKit bug 208516, https://bugs.webkit.org/show_bug.cgi?id=208516
