# phone-capture — speak from the iPhone into an episode on gaia

One page and one upload route in front of `@miadi/capture-service`. The iPhone records
in Safari. gaia stores the take, transcribes it, and binds it to the episode. The
`mia-episode-companion` listener then wakes the Claude session listening on that episode.

```
iPhone Safari ──audio/mp4──▶ tailscale serve :8443 ──▶ phone-capture 127.0.0.1:8771
                                                        │ @miadi/capture-service (file-import driver)
                                                        │   start → stop → transcribe (Groq) → assign
                                                        ▼ @miadi/episode-capture
                         <episode>/captures/<tlid>/capture.json   miadi.episode-capture.v1
                                                        ▼
                         mia-listen await  ──▶  Mia answers in the Claude session
```

The bundle is the one the Episode Recorder on ilex writes, with parity checked by
`episode-capture`'s own tests. The listener cannot tell a gaia take from an ilex take.

## Run

Nobody has to start it. The plugin's SessionStart hook runs `./ensure.sh --hook`, and
`/mia-listen phone` runs `./ensure.sh`. Both are idempotent. When the service is not
answering on `127.0.0.1:8771`, ensure installs dependencies once (`npm ci --omit=dev`) and
starts `start.sh` detached with `setsid`. The service outlives the session. Ensure also
adds `tailscale serve --https=8443` when that mapping is absent. It leaves an 8443 that
serves something else untouched and says so. A `flock` keeps concurrent sessions to one
service. On a host without `MIADI_CHRONICLE_ROOT`, it does nothing.

To have it run at boot whether or not a companion seat exists, run `./ensure.sh --install-unit`
once from the checkout the seats load the plugin from. It writes the systemd user unit
`miadi-phone-capture.service` (`ExecStart` runs `ensure.sh --serve` in the foreground), enables it,
and replaces an idle service started with `setsid`. From then on ensure starts and restarts the
service through systemd. Run it again after a node upgrade: the unit names node's folder.

The service also wakes a Mia seat that runs no listener (`../scripts/companion-wake.mjs`): every
30 s it lists the panes with `tide agents list`, and for an episode whose one Mia seat has no
listener and holds an unheard take, it writes the listener's wake to a file (`mia-listen.mjs wake`)
and hands the seat one line naming it through `tide schedule add`. tide types it only at an empty
prompt and confirms it arrived. `MIADI_COMPANION_WAKE=0` turns this off.

Where several Mia seats run in one episode (a helper launched with the plugin in the episode folder
beside the companion), the wake goes to the one whose tmux session is named `*-mia-companion`. When
there is not exactly one, the wake is held and the journal says why, once when it begins or changes.
The page's presence carries `companion` (`{session, wakes}`, or `{wakes: false, why}`): where the
companion seat runs with no listener, the page says a take wakes it and hides "Ask Mia to listen in
the room". It also carries `takeStarts: true` (0.6.37): this service starts the companion for a take
nobody listens to, and the room's dock (`@miadi/stateloom-canvas` 0.1.12) says so. Without the field
the dock says that the take waits.

A wake handed to tide is not an answer yet. Until tide has typed it, presence is `waking` with the
takes, the seat and why tide holds it (`composing`: text waits unsent in the seat's input box; `busy`:
the seat is in a turn), and the page says the seat has not read the take. When a reply for every take
and mark of a held wake is posted (the seat answered in its own turn), the service cancels the job
(`tide schedule cancel`) at once, and the wake loop does the same on its next pass, so the wake is
never typed as a second reply.

A take is a message to the episode's companion. Where nobody listens and no Mia seat runs in the
episode, storing one starts her, whichever page sent it: this page, the room's "Talk with Mia" on the
diagrams, a stateloom canvas. Once the transcript is stored the service runs `tide companion open
--episode <folder> --run` (with `TIDE_ALLOW_NON_INTERACTIVE_RUN=1`, as the :3335 app does), which
resumes the episode's earlier companion session when the host still holds it and opens a new one
otherwise. The take is kept unheard, so her listener hears it. A take whose words come late (a
transcription that failed first, a recording recovered from its parts) starts her when they are there.
`start=0` keeps a take waiting: this page's box "Start my companion seat when I finish my recording"
is ticked, and unticking it sends that. Each waiting take has a **Start companion** button (`POST
/api/companion/start {episode, take}`). A take with a `purpose` (a label) starts nobody. A seat that
appeared meanwhile is used and no second one starts. Helpers launched with the plugin in the episode
folder are not the companion: she is opened beside them. While a seat starts, the wake loop leaves it to
tide (jgwill/miadi-orchestration-kit#193, phase 3; by itself since 0.6.36, Episode 590, take
261215050101).

## Several people in one episode

`GET /api/conversations?episode=<folder>` lists the conversations of an episode: its own, with Mia, first
(`path` is the episode's folder), then each further one with its `path`, its `people`, its ceremony and
whether its seat listens. `POST /api/conversations {episode, person, companion}` (`companion` is `mia` unless named, one of the answer's
`companions`) opens a ceremony in the episode's main
circle and answers the new conversation. `about` is what a conversation's ceremony is for: the intention in its
`notes.md`, up to the first stop where it has said something (four words), cut at a word. `circle` is the talking circle
it is held in, `{id, name}`, and `presence.wakes` is true when a take wakes a seat that has no listener. It starts no seat.
`GET /api/conversations/open` answers the same lists for every episode and composition that holds further
conversations, by path (`homes`), for the page's search. The Miadi app passes `/api/episodes` on to its writers and not this
door, so what a ceremony is for stays out of the list of episodes. Every route that takes `episode` takes a
conversation's `path` as well, and the page keeps it in its address. A take stored there names its ceremony and
its conversation in `message.json` (`payload.room`, `payload.companion`). See the plugin's README.

## The phone's layout and the tablet's

On a phone the words have the height, and the controls are under the thumb: what goes with a recording, Record, then the
companion's voice, whose place Pause takes while recording. On a tablet the controls stand at the left with the episode's other
conversations. The parts, their sizes, the rules and the two other layouts that were tried are in
[`rispecs/companion-page/`](../../../rispecs/companion-page/companion-page.spec.md) (jgwill/miadi-orchestration-kit#294).

A drawing or a page that a message names opens in the page, so a recording goes on: over the words on a phone, beside them on
a tablet. Its bar has a cross to close it and a way to a tab of its own. An address that is neither Miadi's, the loom's nor a page or a
picture gaia serves opens in a tab.

## The menu

With an episode or a composition chosen, one line stands at the top: a menu button, the episode, and who is
listening. A second line gives the episode's name, after its circle when it has one, or the circle and the title of a further conversation. The menu opens
over the page, so nothing under it moves. It holds a search field, the conversations, the room and the drawings. With
nothing chosen, the field and the newest episodes stand in the page. A recording locks the choices until it is sent. The menu
opens by itself for a composition whose conversation is not chosen, since Record waits for one.

**Reaching a conversation takes one gesture** (jgwill/Miadi#1197, Episode 587, take 261223173532). The field finds an episode or a
composition by its number, its name, what a conversation in it is about, or its talking circle, accents and hyphens
apart. An episode's further conversations stand in its result, with who listens, and one touch opens any of them. A touch on the
episode itself takes the page there at once, address included, and the menu stays open on its conversations when it has
several. Enter takes the only match, or the episode whose number was typed.

**The page's place changes only on a touch or a key** (`enter()`). Until 0.6.60 the page read its place from a list
that the field narrowed: typing a number moved the page, a take would have gone there, the address kept the earlier episode
and a reload put it back. An address that names an episode gaia does not hold chooses none. It used to open the newest.

Where nobody listens and a companion is there in another conversation of the episode, the page says so above the words, with
the way there. The read gate's verdicts are one line that opens.

What the page says stands in one place, above Record on a phone and under the time on a tablet, two lines high whatever it says, so nothing moves. One
text shows at a time: what went wrong, a reply that waits, what the recorder does, what is awaited, then who listens. A
longer text ends with an ellipsis and a tap lays it whole over what is beside it, never over Record. An error is whole at once (take
261223110718).

The line is `<companion-menu>` of `@miadi/companion-message`, which any companion's page can hold. What it contains
is this page's own markup: a new entry is one more element in `<div class="menu">`
(jgwill/miadi-orchestration-kit#282, Episode 587, take 261223095248).

## On the go

For somebody who walks, in the cold, with gloves, with one hand (jgwill/miadi-orchestration-kit#390, Episode 587). The first row
of the menu, **On the go**, turns it on, and so does `?mode=on-the-go`, for an icon on the Home Screen. The device keeps it for the
next visit. Three places of 20 mm or more stand over the page: the recording, what holds and goes on, and the companion's voice.
**Whole page** brings the page back, and what runs goes on.

- **Stop waits five seconds.** The recorder is held open, and the same place goes on with it. It leaves at the end, or at once
  when the page goes to the back.
- **The page says what happens**, in sentences recorded beforehand, in English or French, in a voice that is no companion's. It
  never speaks while the recorder runs: a microphone that gives nothing is held first, and an answer that comes waits.
- **An answer that came while they recorded plays once the recording has left.** When the phone refuses it, pauses it as it
  begins or does not load it, the page tries again a few times, and `uploads/` keeps what the phone did (`voice-stopped`,
  `voice-not-loaded`).
- **The three values a trial may change** are in one line of `public/index.html`:
  `<companion-on-the-go wait="5" place-mm="20" say-in-pause="yes">`. With `say-in-pause="no"` nothing is said while a recording is held.
- `?lang=fr` or `?lang=en` chooses the language. Without it, the agreement's language, then the browser's.

The places and the sentences are `<companion-on-the-go>` of `@miadi/companion-message`. The recorder, what is on its way and the
player stay in the page: `goFacts()` tells the element what the page knows, and `goTouched(...)` does what a place asks. gaia gives
the sentences from the package, at `/lib/companion-message/sounds/`. The rules G1 to G14, and what proves each, are in
[`rispecs/companion-page/on-the-go.spec.md`](../../../rispecs/companion-page/on-the-go.spec.md).

## The talking circle a conversation is held in

A conversation held in a ceremony has two links with the controls, "Ceremony" and "Circle". One touch opens either on
Miadi, in another tab. They leave while a take is in hand: an iPhone stops the microphone of the page it leaves. A touch
anywhere on the top, but for the menu's button, says where the conversation is held, over the page: the circle, who is
seated, how many turns were spoken, and the intention in full (jgwill/Miadi#1197, Episode 587, take 261223173153). The top
keeps its height. What opens there can cover the time on a small screen, so while a take is in hand the top says that it is recorded,
paused or not arriving, and for how long.

- **What gaia says here**: the ceremony's id, its circle's name and id, and the first words of its intention, as the
  ceremony's `notes.md` holds them. The episode's own conversation is held in its root ceremony, so `GET
  /api/conversations` gives it `ceremony` and `circle` too. A circle named without its id has no link.
- **What Miadi says, to whom it knows**: this page asks nobody to sign in, so it does not tell who may read a ceremony. The
  person's own browser asks Miadi, `GET <room>/api/ceremony/<id>/glance`, with the sign-in they have there. Miadi keeps its
  own rule of who reads a ceremony, and lets this page's address see the answer, and no other: it takes that address from
  `page` in `GET /api/links`, which is there only when `publicBaseUrl` is an https address a phone reaches. It is asked when
  the person opens it, asked again when they come back to the page, and kept nowhere.
- **What stays on Miadi**: the words of the turns, the diary, the closing, and speaking a turn. They are the links.
- **Not signed in there**: the way to sign in is the one way shown. **Outside the circle**: the ceremony would refuse them,
  so only the circle's page is offered, where an invitation code is entered. **Miadi silent**: what the same person read a
  moment ago stays, with the time it was said, and one touch asks again.

`circlePart(box)` in the page draws all of this in the box it is given and knows nothing of the menu that holds it, so a
layout can place it elsewhere (jgwill/miadi-orchestration-kit#294).

## One ceremony of an episode

A page that shows one ceremony names it: `GET /api/thread?episode=<folder>&ceremony=<id>` answers with
that ceremony's items alone, and `ceremony=<id>` on `POST /api/takes` or `/api/takes/part` records a
take for it (`ceremony.mjs`, jgwill/Miadi#1197). This page names none and works as before.

- **The episode's root ceremony**, the one its circle door opened: its thread is what the companion's
  exchange holds (`ceremonies/<id>/companion/p<n>.jsonl`) and the takes the seat has not read yet. A
  take stays in the episode's `captures/`, with `ceremony: {id, participation_id?}` in its
  `capture.json`, and wakes the episode's seat.
- **Another ceremony** has conversations in folders of their own. A take goes to the one open there. With
  none open, or several, the answer is a 409 that says so and nothing is stored.
- A ceremony the episode holds no folder for is a 404.

## Pictures and typed words

Beside Record, a plus opens a text box and a picture picker (`<companion-extras>` of
`@miadi/companion-message`). What the person adds is sent as they add it (`/api/messages/<id>`), kept
on the phone until gaia has it, and goes with the recording on Stop & send. Before a recording it
waits for the next one. The service writes `message.json`, which names the take's transcription once there is one, and `pictures/` in `captures/<take>/`
before `capture.json`, so the listener finds them when it wakes. Every message, a recording alone
included, is also one line of `~/.miadi/companion/events.jsonl` (`MIADI_COMPANION_EVENTS`), the event
`companion.message.sent`, for a reader on this host. The pictures are committed with the take's
textual records. At most 10 pictures of 20 MB, PNG, JPEG, WebP or GIF.

### A message without a recording

While nothing is recorded, the box has a **Send** button, which waits for words: a picture alone is not sent. The message
goes to `POST /api/takes/written?episode=&rec=&message=` and becomes a folder of its own, `captures/<take>/`, with
`message.json` and no `capture.json`. Its message has no `voice` (`miadi.companion-message` 0.3.0). The listener wakes on it,
and a reply answers it by its number like any take. Until gaia has it, it stays on the phone with its pictures, through a
reload too, and a message sent twice is one message. A listener that started before this version does not know such a
folder. gaia then types the line in the seat itself.

### A sound file made elsewhere

**Add a sound file** takes an m4a, mp3, wav, ogg or webm of 100 MB at most. The file waits for no answer: it goes with what the
person records or writes next, as a picture does. While nothing is recorded, one button sends it alone instead:

- **Send it now, as if I had just said it**: it is a take, `POST /api/takes?…&file=<name>`. Its sound is `captures/<take>/<take>.<ext>`,
  the same bytes, and `message.json` keeps the name it had (`voice.file.name`). It is transcribed and answered as a recording is.
- **With the recording or the words**, when that button is not touched: at most three, as `captures/<take>/sounds/<n>.<ext>`.
  Its words are written in `sounds/<n>_<LANGUAGE>.txt`, apart from the person's own. When they could not be written,
  `message.json` holds the reason (`transcript_error`), and gaia does not try that file again by itself.

What the file is, is read from its first bytes, and not from its name. A file without sound is refused with its reason, and
what was typed is in the box again. Neither kind of sound is ever committed or put in the wake: the companion is given the
path and the words. The episode's `.gitignore` has to name these kinds of file.

A MIDI file (`.mid`, `audio/midi`) is added the same way and holds notes, not sound. It is neither measured nor transcribed,
it cannot be sent as if it had just been said, and the page shows its name where a sound has a player. The companion is given
its path, and one that hears music reads every note of it.

### A keyboard to play

In a conversation with a companion that hears music (Orpheus), `GET /api/thread` answers `keyboard: true` when
`@miadi/orpheus-keyboard` and `@miadi/orpheus-core` are installed here. The box then offers **Play a keyboard**. It opens
where a drawing does, so Record stays in its place. A person plays the keys on the screen, or a MIDI keyboard plugged into the
device where the browser lets a page hear one. They hear it, keep a take, and **Add it to my message** puts it in the box as a
MIDI file, like any file they add. Nothing leaves the device before they send the message.

- The page loads the element from `GET /lib/orpheus-keyboard/<file>.js` and `GET /lib/orpheus-core/<file>.js`, which answer
  with the packages' own files and nothing beside them.
- The keys are silent while the microphone is open, and a voice that arrives waits until nobody has played for ten seconds.
- A take stays when the keyboard is closed and opened again. It is lost when the page is reloaded, unless it is in the box.
- A MIDI keyboard needs an `https` address or `localhost`. On any other, the page says so in one sentence.

Which browsers hear a keyboard that is plugged in, and what was tried: `rispecs/companion-page/companion-page.spec.md`.

### The beat of a recording

In a conversation with a companion that measures sound (Orpheus), on a host that has `jamai_beats`, `GET /api/thread` answers
`findBeat: true`. A person then asks for the beat of a take, and corrects it:

`POST /api/takes/<take>/beat {episode, do, at, part, heard}`

| `do` | what it does |
|---|---|
| `find` | Orpheus's own beat, in seconds. Where Orpheus is unsure, Beat This! starts by itself and takes minutes |
| `stop` | ends what is being looked for, with every program it started |
| `twice`, `half` | the same beats, twice or half as fast |
| `one` | the beat at `at` begins a bar. With the times of two in a row, the beats between them are the length of the bar |
| `other` | "It is something else": the other reading plays, or is asked for. When there is none, the companion is told |

`at` is in seconds of the recording: the time of the player, less `click.lead`, plus the `from` of the part. `part` counts from 0.
`heard` is the `click.file` they were listening to: a touch about clicks that no longer play is refused (409).
Each take of the thread carries its `beat`: `{ state?, at?, parts: [{ from, to, by, sure, bpm, between, bars, beatsPerBar, unsure?,
corrected?, click: { file, lead }, looking?, both?, asked?, noOther? }] }`. `looking` is `waiting` while another recording is read
on this host, then `looking`. The recording with its clicks is `GET /api/takes/<take>/beat/<click.file>?episode=`, by ranges.

- Nothing starts by itself: the first act is a person's. In the page it is **Find the beat**, under their recording
  (`rispecs/companion-page/companion-page.spec.md`, "The beat of a recording").
- Whoever may record in the conversation may ask and touch. Whoever does not read the recording gets neither the beat nor the
  clicks, which hold the person's voice.
- `twice`, `half` and `one` settle the beat under the name of the person who touched. No reading that comes later replaces it.
- The companion's seat gets one line, a minute after the last touch, when a person settled the beat or said that it is something
  else and there is no other. Any other beat waits for its next turn, in the wake. A line not yet given when the service
  stops is read there too.
- `<take>.beat.json` is committed with the take. The clicks are not.

The work is `music.mjs beat` ([orpheus-companion](../../orpheus-companion/README.md#the-beat-of-a-recording)), run by `beat.mjs` in
a process of its own.

**Pause** is beside the time while recording. The clock counts what is recorded. A paused phone that
stops answering is given an hour before gaia stores what it holds, instead of three minutes.

On the iPhone, open `https://<host>.<tailnet>.ts.net:8443/` in Safari and allow the
microphone. The hook gives each session the link with `?episode=<its folder>`. The page
also remembers the last episode.

A handoff asks for the same address. `GET /api/handoff?episode=<folder>` answers
`{ phone: { label, href } }` for that episode. The `href` is the public base when it is
https, which is what `ensure.sh` sets from `tailscale serve`. Otherwise `phone` is null and
`reason` says why. The Miadi episode room draws that address as a QR code beside the seat's
cockpit link.

Log: `$XDG_STATE_HOME/miadi-phone-capture/service.log`. To stop it:
`tailscale serve --https=8443 off`, then `pkill -f phone-capture/server.mjs`. The next
session start will bring it back unless the plugin is disabled.

| Env | Default | |
|---|---|---|
| `MIADI_CHRONICLE_ROOT` | required | where episodes live |
| `MIADI_PHONE_CAPTURE_EPISODE` | none | the preselected episode |
| `MIADI_PHONE_CAPTURE_PORT` / `_HOST` | `8771` / `127.0.0.1` | loopback only. `tailscale serve` is the way in |
| `MIADI_PHONE_CAPTURE_GUEST_PORT` | none | a second port on `127.0.0.1`, for the guests of another network ("Who reads a conversation") |
| `MIADI_PHONE_CAPTURE_GUEST_LOGINS` | none | the logins of that network for which a seat in Miadi counts at that port |
| `MIADI_PHONE_CAPTURE_SITE_ORIGINS` | none | the other addresses of the Miadi site, separated by commas, whose ceremony page may send the agreement's button here. The one of `MIADI_PHONE_CAPTURE_ROOM_URL` always may ("The agreement of a ceremony") |
| `MIADI_TAILSCALE_BIN` | `tailscale` | the command that says which device a touch came from |
| `MIADI_IDENTITY_DIR` | `/srv/miadi/identity` | Miadi's identity records, where `agreements.jsonl` is kept. The folder has to exist |
| `MIADI_PHONE_CAPTURE_HTTPS_PORT` | `8443` | the `tailscale serve` port `ensure.sh` maps |
| `MIADI_PHONE_CAPTURE_PUBLIC_URL` | `http://<host>:<port>` | base of the audio `uri` each registration carries |
| `MIADI_PHONE_CAPTURE_STATE_DIR` | `$XDG_STATE_HOME/miadi-phone-capture` | the take library (`takes/`) and in-flight uploads |
| `MIADI_PHONE_CAPTURE_ENV_FILE` | `/a/src/Miadi/.env` | `start.sh` reads only its `GROQ_API_KEY` and `MIADI_API_TOKEN_WRITER` lines (`MIADI_PHONE_CAPTURE_GROQ_ENV_FILE` still honored) |
| `MIADI_API_URL` | `http://127.0.0.1:3335` | Miadi: the voice layer that renders Mia's voice, and what a login may do ("Who reads a conversation") |
| `MIADI_ACCOUNT_TOKEN` | none | this account's token in Miadi. To ask about another login it needs `manage_people`. Without it a seat opens nothing here |
| `MIADI_COMPANION_TELL` | none | whom the page offers to tell by mail: its own person, `everybody`, or `0` for nobody ("A person told by mail") |
| `MIADI_MIA_COMPANION_PERSON_NAME` / `_LOGIN` | none | the host's person, and the Tailscale logins they record with (comma-separated). `ensure.sh --install-unit` writes both into the unit |
| `MIADI_MIA_COMPANION_PERSON_ID` | none | who the host's person is in Miadi, `node:human:…`, when Miadi does not hold the login they have here. Used for "The agreement of a ceremony", "The files of a card, and who is given them" and "A person told by mail" |
| `MIADI_CAPTURE_LANGUAGE` | `en` | the spoken language. `en` files one English transcript. Any other language files the original plus an English translation |
| `MIADI_CHRONICLE_MW_URL` | `http://127.0.0.1:8040` | registration. A failure queues the take and never loses it |
| `MIADI_PHONE_CAPTURE_LOOM_URL` | `https://loomino.tail3b11eb.ts.net` (set in `start.sh`) | the stateloom loom a mark opens on (`/?doc=<drawing>`). Empty: no link |
| `MIADI_PHONE_CAPTURE_ROOM_URL` | `https://miadi.tail3b11eb.ts.net` (set in `start.sh`) | the Miadi room (`/chronicle/<episode>`, `#diagrams`). Empty: no link |
| `MIADI_PHONE_CAPTURE_CORS_ORIGINS` | `https://trading.tail3b11eb.ts.net` | other pages that may send takes and read the conversation (comma-separated). A reply is still posted from this host only |

## Mia's reply on the page

After Stop & send, the page waits for up to 15 minutes, polling every 4 seconds. It shows
Mia's reply to that take with **Hear Mia** and **Copy**. Opening the page later shows the
latest reply for the selected episode.

- **What they have not heard** (0.6.65, Episode 587, take 261224093820). When the person opens the page or comes back
  to it, the messages they have not heard play, oldest first, one after the other. Shown is not heard: a message is
  heard once it played to its end, or once the person stopped it. The browser remembers it (`heard` in its storage), so
  a message heard once never plays again by itself. On the first opening of this version, what was there before counts
  as heard, except what came since the take they still waited on. Safari may want a touch first: the page then says how
  many wait, and one touch on Hear Mia starts at the oldest. A ▶ in the conversation starts at that message, and the
  earlier ones wait for Hear Mia. With auto-play off (`?play=0`), only a touch plays.
- **Delivery.** The Mia seat runs `mia-listen.mjs reply <take>` with its return on stdin,
  and the wake prints that command. It reads the seat's tmux origin in that same
  invocation. `POST /api/replies` is refused (403) for anything `tailscale serve`
  forwarded, so only a process on this host can post a reply. Replies are kept in
  `<state>/replies/<episode>.jsonl`. One reply to several takes carries the others as `also`, and the page names them all.
- **Hear Mia.** A reply is voiced when it is posted, through `@miadi/voice-client`:
  persona `mia`, `en`, bound to the episode, with the reply's origin, so an answer routes
  back to that seat. The post waits up to 20 s, so the seat is told when the voice layer
  refuses. Edge-TTS renders at about the speed of speech and the voice layer allows one
  render 120 s, so a reply is voiced in parts of at most 900 characters, four at a time,
  each its own voice message, joined in order into one mp3. The page reads the words without glyph labels or markup. The mp3 is cached
  and served with byte ranges, which iOS Safari needs. With no voice layer configured,
  the page says so. It never substitutes another voice.
  A reply written in French is spoken by the companion's French voice and any other by the English one
  (`spoken-language.mjs`, by the small words of the text). Until 0.6.120 every reply went out as English.
- **After a reboot.** tmux numbers its panes again, and the voice layer refuses a pane
  that is gone. A reply that was never voiced follows its writer's Claude session id on
  the binding line (`<root>/data/terminal_bindings.jsonl`) to the pane the restore
  resumed it in, and is voiced there only when that pane is live
  (jgwill/miadi-orchestration-kit#72).
- **Updates reach the running service.** `/api/health` reports a build hash of the page, the
  service, the plugin's `scripts/*.mjs` it imports and `package-lock.json` (`build.mjs`).
  `ensure.sh` restarts an idle service whose hash differs from disk, and reinstalls when the
  lockfile changed.

## A reply that walks the canvas (smcraft Spec 84)

The stateloom designer records takes and plays replies too, through its own proxy
(`STATELOOM_COMPANION_URL=http://127.0.0.1:8771`) or from an origin in
`MIADI_PHONE_CAPTURE_CORS_ORIGINS`.

- **A take's canvas.** `/api/takes/part` and `/api/takes` take `context=<json>`: what the
  canvas showed when Record was pressed (drawing, system, element in focus, marks waiting
  on an agent). It is kept as `captures/<take>/canvas.json`, at most 4096 characters, and
  the wake prints it as "spoken at the canvas".
- **Steps.** `mia-listen reply <take> --steps <file>` posts a reply as up to 24 steps
  `{say, title?, doc?, system?, focus?, spotlight?, region?}`. Each step's words are voiced
  on their own (`/api/replies/<id>/steps/<n>/audio`, rendered when first asked for); the
  reply's audio is the steps in order, so this page plays it as one reply. On the canvas
  each step opens its drawing and lights what it names while its voice plays.
- **The same thread.** A take recorded on the canvas appears here with the drawing it was
  spoken at, and the other way round.
- **Steps on this page.** A reply with steps reads as its steps, numbered, each with its title.
  While her voice plays, the step being heard is marked and kept in view. The reply still plays as
  one recording, so nothing about how iOS lets it play changes: each step's length is read from
  its own recording's metadata.

## Marks in the conversation (smcraft Spec 83)

The person also speaks by marking the episode's drawings: elements or an area, a few words, a
thread of replies, kept beside each drawing as `<name>.<smdf|erdf|sqdf>.marks.json`.
`GET /api/thread?episode=<folder>&include=marks` adds them to the takes and replies, in time
order, as items `{kind: "mark", id, doc, drawing, title?, elements, region?, text, author,
at, lastAt, status, replies}`. They come from every sidecar under `<episode>/diagrams/`, at
most three folders down: the 40 most recently active marks, words capped at 4000
characters, and a sidecar that does not parse is skipped. Without `include=marks` the
thread is unchanged, because a reader built before kind `mark` may draw it wrong (the
stateloom Talk dock shows every item that is not a take as one of Mia's replies). A reply
posted with `mia-listen reply --mark` keeps `mark: {id, doc}`, so a page can put it beside
its mark.

In the conversation of a ceremony that is not the episode's root one, the marks are those on that ceremony's
own drawings (`ceremonies/<ceremony>/diagrams/`, jgwill/Miadi `rispecs/ceremony-drawings/`). Such an item also carries
`ceremony` and `open`, the address of the drawing in Miadi.

The page shows each mark as "You marked <elements> on <drawing>", with its words, the
thread under it, "answered" or "waits for" the companion, and links that open the drawing on the loom
and the episode's room. A ceremony's drawing has one link, "open the drawing", which asks for a sign-in. `GET /api/links` gives the two bases, and `page`, this page's own address. Under the presence line, a
row names the episode with "open the room" and "open the drawings". In the conversation of a ceremony it also has
"open this ceremony's drawings". When nobody listens,
"Ask Mia to listen in the room" leads to the room's diagrams, where a writer opens her seat
(jgwill/Miadi#825).

## Two people in one conversation

Each on their own phone, with one companion. `tailscale serve` says which login sent each request
(`Tailscale-User-Login`, `Tailscale-User-Name`) and strips a copy a phone would send itself. The take keeps it in
`message.json`: `actor: {kind: "person", id: <login>, name, named_by, person?}`.

The name is the first of these that knows the login (`../scripts/who-spoke.mjs`):

| `named_by` | who knows the login |
|---|---|
| `conversation` | a person of `conversation.json` that carries this `login` |
| `host` | `MIADI_MIA_COMPANION_PERSON_LOGIN`, the logins of `MIADI_MIA_COMPANION_PERSON_NAME` |
| `miadi` | the person whose email it is in Miadi (`GET /api/identity/people`, which shows emails to an admin account only) |
| `tailscale` | nobody here: the display name of the login |
| `login` | nobody at all: the login itself |

A take that came through a proxy with no login, as from a tagged device, Funnel or Miadi's public door, is
`source.unsigned: true` and reads "someone not named". A take sent on this host with no proxy is the host's person's.

- **The wake** groups the takes by person, says `· from <name>` on each and prints one `reply` command for each
  person. Each is owed a reply of their own: answering one leaves the other's take to come back.
- **The page** gets every take and every reply on every phone. `/api/thread` answers `by: {name, you?}` on each take
  and `several: true` when somebody other than the reader speaks there, and only then does the page write names.
- **Two takes sent in the same second** are both kept. A take's id is its time to the second, so the later one waits
  for the next second.

- **Whom a reply answers** is `to: {name, you?}` on it: the person of the take it answers. The page writes it beside the
  companion's name.

## Who reads a conversation

Since 0.6.83 (`readers.mjs`), and by a seat in Miadi since 0.6.87. A request comes from one of four:

| who | how it is known | what they read |
|---|---|---|
| this machine | no `X-Forwarded-For`, no `X-Forwarded-Host`, no login | everything: the seats post replies |
| the host's person | their login is in `MIADI_MIA_COMPANION_PERSON_LOGIN` | everything |
| a relay on this machine | `X-Forwarded-For` without `X-Forwarded-Host` and without a login (Miadi's room). Miadi names its reader in `X-Miadi-Login`, and in `X-Miadi-Since` the moment from which a seat alone lets them read | what that application lets its reader see, from the hour a conversation gives that reader, or else from that moment |
| a guest | any other login, or a request `tailscale serve` passed on with no login | the conversations that name their login, and those their seat in Miadi opens |

### By a name in the conversation

A guest is named with their login where the conversation is kept: in `people` of its `conversation.json`, or, for the
conversation every episode has, in `companion-people.json` beside `episode.yaml`. With `since`, they read what was said
from then on: no earlier take or mark, no reply to one however late it came, and no picture, sound, step or file of
them. Without `since` they read it from its start, also when their seat alone would open less. The command writes it:

```bash
mia-listen.mjs invite --episode <the conversation's folder> --login "<the login their phone shows>" --name "<name>" [--from start|now|<time>]
```

- Whoever is named there reads, records, hears the voices and gives a thumb, with or without a seat or a permission in Miadi.

### By a seat in Miadi, and with which permissions

`miadi-access.mjs` asks Miadi what a login may do, `GET $MIADI_API_URL/api/companion/access?login=<login>`, with this
account's `MIADI_ACCOUNT_TOKEN` (jgwill/Miadi#1427, `rispecs/companion-access/SPEC.md` there). The rule is Miadi's:

- A seat in the episode's Root Circle opens the episode and its own conversation. A further conversation opens as the
  ceremony that holds it does. A composition has no circle, so only a name opens a conversation about one.
- The administrator's role alone opens nothing here. It gives the permissions.
- A seat reads from one moment, the same for everybody: `seat_from` in Miadi's answer. What was said before it stays with
  those who could read it then, and a conversation begun later opens whole. An answer without that moment opens nothing.
- Where a conversation limits somebody by a later hour, a reader who comes by a seat reads from that hour.
- `--from start` above opens the past of one conversation to one person. Only the person whose conversation it is decides it.
- A seat reads and listens. To answer, a person needs "Talk with" that companion. The page says so before they record.
- To start a companion, by a take or by a touch, and to begin a conversation of their own, a person needs "Start" that
  companion. A take from somebody without it is kept and waits. `takeStarts: false` in `presence` says it to the page.
- An answer is used for 30 seconds, and once more while the next one is asked for. When Miadi does not answer, only the
  names in the conversations count, and nobody but the host's person starts a companion.

### For everybody

- Every route that `admit` in `server.mjs` does not name is refused to a guest, so a new route is closed until opened there.
- A refusal is a 403 that says whom to ask, and holds nothing of what is there. The page writes it and offers no recording.
- Without `MIADI_MIA_COMPANION_PERSON_LOGIN` nobody can be told from the host's person: every reader is taken for them,
  and the service says so in its log when it starts.
- `MIADI_PHONE_CAPTURE_GUEST_PORT` opens a second port on `127.0.0.1` for a tunnel from another network. Whatever comes
  there is a guest's, whatever it says of itself. A name in a conversation counts there. A seat counts only for the logins
  in `MIADI_PHONE_CAPTURE_GUEST_LOGINS`, the people of that network, separated by commas. None is named unless you name one.

## A message pinned at the top

A person pins a message with the tack beside it, their own words or a companion's. It stands in one bar at the top of the
words, for everybody who may read it, until it is unpinned. A touch on the bar lays the message under it with its cards. A
companion pins with its reply, or a message it gave before:

```bash
mia-listen.mjs reply <take-id> --pin
mia-listen.mjs pin <reply-id>
mia-listen.mjs unpin <reply-id>
```

Another program on this machine sends `pin: true` with its reply to `POST /api/replies`, or
`POST /api/pins {"episode": "<place>", "message": "reply:<id>", "pinned": true}`. Whoever may talk there pins. Whoever
pinned takes it down, and the host's person takes down any. For a person who came later, a pin on a message from before
their hour is not shown, and nothing says that one exists. The rules are in
[`rispecs/pin-and-tell/`](../../../rispecs/pin-and-tell/pin-and-tell.spec.md) (jgwill/miadi-orchestration-kit#337).

## Earlier messages

The page shows the last 40 messages, newest first. Under the oldest one, "Earlier messages" brings the 40 before it, and again,
until the first one. They come below what is read, so nothing moves.

`GET /api/thread` answers with `more: true` when this reader has messages before those it holds. `more=1` asks for one part
further back, `from=<time>` for everything since that moment, and `message=<kind>:<id>` for everything since a little before that
message. What is before the last ones comes in `earlier: {from, hash, items}`. The page asks every ten seconds with the
`from` and the `hash` it has (`known=<hash>`), and `items` is left out while that part is the same. All of it is cut from what
the reader is shown, line by line, so asking for an earlier hour gives nobody more. A take, a reply or a mark withdrawn with
`mia-listen exchange retract` is in none of it, nor in `/api/replies`.

## A person told by mail

A person ticks "Tell me by mail" in the menu, for the conversation they are in. When something is there for them and the
conversation was not in front of them for two minutes, one mail leaves from the factory's address. It says from whom, and has a
link to the message. No other leaves until they come back. They untick it in the same place.

A link to a message further back than the last 40 opens the conversation there, with ten messages before it and all that
came after. Of a message the reader is not shown, nothing is said.

Miadi sends the mail and holds the address. This service names the person, with `MIADI_ACCOUNT_TOKEN`, which needs
`manage_people`. `MIADI_COMPANION_TELL` says whom this page offers it to:

| value | who sees the choice |
|---|---|
| none | the host's own person |
| `everybody` | whoever reads a conversation here |
| `0` | nobody, and no mail leaves |

When Miadi does not hold the login the host's person has here, `MIADI_MIA_COMPANION_PERSON_ID` says who they are in Miadi.

To offer it to everybody, once the host's person has seen it:

```bash
mkdir -p ~/.config/systemd/user/miadi-phone-capture.service.d
printf '[Service]\nEnvironment=MIADI_COMPANION_TELL=everybody\n' > ~/.config/systemd/user/miadi-phone-capture.service.d/tell.conf
systemctl --user daemon-reload && systemctl --user restart miadi-phone-capture
```

The rules, and why it is a mail, are in
[`rispecs/pin-and-tell/`](../../../rispecs/pin-and-tell/pin-and-tell.spec.md) (jgwill/miadi-orchestration-kit#337).

## The agreement of a ceremony

Since 0.6.89 (`shared-creation.mjs`, `touch.mjs`, jgwill/Miadi#1440). What a person puts in a ceremony becomes part of a
creation made together. They accept it once, in words they read, and no companion asks afterwards. The words, their versions
and the answer "who accepted" are Miadi's: `GET /api/ceremony/<id>/agreement`, specified there in
`rispecs/shared-creation/SPEC.md`. The touch is this page's.

- "Where this conversation is held" always has it: the six points in English or in French, then one button, and later the way
  to read it again or to stop for what comes after. Where nobody holds the agreement, nothing of it is among the words.
- Where somebody holds it, whoever has a seat in the ceremony and has not accepted its present text finds one closed line at
  the top of the words: its title and who accepted. A touch opens the card there, and closes it. It blocks nothing. Once
  accepted it leaves. An address that ends in `#agreement` opens the card.
- `GET /api/agreement?episode=<the conversation's folder>` is what the card reads. `POST /api/agreement` is the touch.
- Only a person's own touch accepts. The login is the one their network gives to their device, and the device is a phone, a
  tablet or a computer of theirs. A token accepts nothing, whoever it answers as, and neither does a program of this machine,
  a relay, a server or a Linux computer. The refusal says where to touch instead.
- A new version of the text is met again. The one a person accepted holds until then, and they can still read it.
- The button of the ceremony's page on the site posts a form here, from the addresses listed above, and is sent back there
  with `agreement=accepted` or with the code of a refusal, which the site says in its own words. The form names the person the
  page was shown to, and a device that is signed in to its network as somebody else is refused. No other site can send it.
- Miadi may not hold the login the host's person has here. `MIADI_MIA_COMPANION_PERSON_ID` then says who they are in Miadi.
  It counts for them alone, on this host's own network: the same login by a gateway or at the guests' port is nobody's. The
  line kept still names the login of the touch.
- Somebody else whose login Miadi does not hold reads why in that menu, in place of the button. So does a person of another
  network whom `MIADI_PHONE_CAPTURE_GUEST_LOGINS` does not name.
- An act is one line added to `agreements.jsonl`: the person, their login, the ceremony, the version of the text and its
  checksum, the language they read, the time. It is never written in an episode, and nothing is kept when Miadi does not answer.

## The files of a card, and who is given them

Since 0.6.91 (`card-files.mjs`, jgwill/Miadi#1440; the first phase of `rispecs/sharing-rules/` in jgwill/Miadi). A card may
name a file of the episode. The host's person reads every one. A guest, whether named in the conversation or there by a seat,
is given a file by one of these, read in this order:

1. What its person said about this very file, for this guest.
2. The agreement of the ceremony, when both accepted it and the file was put or made in that ceremony. What was brought from
   elsewhere is not covered, and neither is a take's own recording. Somebody who stopped keeps what was given before.
3. What its person said about a piece (`made/<piece>`) or a conversation. The stricter answer holds. It reaches a sound only
   when the line says so (`"sounds": true`), because no fact says whether a sound holds somebody's voice.

Otherwise the file does not go. The reply comes without its card, its address answers as one that names no file, and the guest
is told nothing of it. The person of a file is whoever recorded the take that holds it, else whoever the conversation was
opened for. When Miadi does not answer, no agreement is known, and the lines of this host still hold.

- Under a card, the host's person reads who does not have it: "Give it to <name>", "Give <name> every written file of this
  piece" or "Do not give it" ("Stop giving it" once they have it), for the files they answer for. Somebody there by a seat is named once they accepted the agreement or came to a
  card. The answer is their own touch, by the rules of the agreement's button: no token, no program and no Linux computer.
- `POST /api/replies/<id>/files/<n>/sharing` with `{ "to", "say": "this" | "piece" | "keep" }` is that touch. A later answer
  about the same thing replaces the earlier one.
- What was said is one line of `sharing-rules.jsonl`, and what was shown, opened or held one line of `sharing-trace.jsonl`,
  both beside `agreements.jsonl`. Neither holds a word of a file, and neither is ever in an episode.

## A film or a piece of music in a card

A card of the kind `piece` names a finished work by its address on Miadi's media door. The page asks Miadi, with the sign-in
this browser has there, which file it is, and plays it in the card. Each browser has its own sign-in: on one phone, a sign-in in
Safari does not count in Chrome. When a piece does not play, the card keeps its link and says why (Episode 587, take
261228135845):

| what happened | what the card says | what one touch does |
|---|---|---|
| Miadi does not know the person in this browser | You are not signed in to Miadi in Chrome, so this does not play here. | **Sign in on Miadi**, in a new tab. Back on the page, it asks again by itself |
| no answer in 10 s, or none at all | Miadi did not answer, so it cannot play here now. | **Ask again** |
| an error of the site | Miadi answered with an error, so it cannot play here now. | **Ask again** |
| Miadi knows the person and names no such piece | You are signed in to Miadi, and it does not give this one to your account. It may not be open to you, or not be stored yet. | nothing: it is asked again when the person comes back |
| pressed, and nothing moves for six seconds | It is still loading. Your connection may be slow. It starts by itself when enough of it is here. | nothing |
| it played, and stands still for six seconds | It waits for more of it to come. Your connection may be slow. It goes on by itself. | nothing |
| the browser refused to start it by itself | The browser wants one more touch. Press play again. | play |
| the browser gave the file up | The connection was lost while it was loading, or the browser could not read it or could not open it, with the browser's own words when it gave some. | **Try again** |

- Miadi's answer never says which of two things is true, that a piece is not open to the person or that it is not there. The
  card does not either.
- A film shows a picture from its second second, and starts at its beginning. Pressed before that picture is here, it is loaded
  again without a place to go to. On an iPhone, a film that starts while it still has to go to a place can stand still: others
  report it for iOS 18 to 26, and it was not seen here.
- The host keeps one line for each failure in `piece-failures.jsonl`, in the service's state folder: when, the piece's address,
  the stage (`ask`, `file`, `wait` after thirty seconds, `touch`), a code from a closed list, and the browser's family with its
  version and the kind of device. No name, no login, no conversation, and no word anybody wrote. Past 512 KB, the older half goes.
- `POST /api/piece-failures` takes `episode`, `address`, `stage`, `code` and `ago` (seconds), and refuses any other field. It
  answers the page alone, for whoever reads that conversation, about a piece that a message they can read names. What gaia did
  not take is kept by the page until gaia answers again.

## A recording without sound

While somebody records, the page sends what it has after five seconds and then every ten. gaia measures the loudest point
of what it holds until it finds sound, and answers `silent: <seconds>` when there is none (under -70 dB). The page says so
while the recording goes on, and takes it back when sound comes in. A take that ends without sound keeps its audio, and its
words are "(26 seconds without sound: …)": the words service is not asked, because it answers "you" or "Thank you" to silence.

**At Stop, the page asks before such a recording becomes a take** (`&quiet=ask`). gaia keeps it and answers `held: true`. The
page says "No sound", puts the typed words and the pictures back in the box, and offers:

| answer | when it is offered | what happens |
|---|---|---|
| Send what I wrote | there are words | they go as a message without a recording, and the sound is put aside |
| Send the sound as it is | the companion hears sound (Orpheus) | the recording is a take, with the words (`POST /api/takes/quiet?do=send`) |
| Record again | always | the words wait for the new recording |
| Leave it in the box | there are words | the sound is put aside (`do=aside`), and the words stay |

Nothing goes by itself, except the recording: when nobody answered after the time gaia waits for a stopped recording, it
becomes a take as before, because a very soft voice can be under that level. A sound put aside is no take and is kept as
long as the other uploads. The question is there again after a reload.

**A microphone that gives nothing** is said on the page: the phone refused it, has not given it after 8 seconds (given up
after 45), the browser refused to record, the recorder did not start, the track is muted ("Mic is taken"), no byte came
after 4 seconds, or none had come at Stop. A browser never says that a call is the reason, so the page says "Perhaps a call
took it". Each of these leaves a line on gaia, `POST /api/takes/diagnostic`, in the service's log and in
`uploads/diagnostics.jsonl` when no part of the recording came. Without a network the page keeps the line and sends it later,
once.

`insteadOf()` in `public/index.html` says what is asked and with which answers, and `drawQuestion()` draws it, so another
drawing of the page can ask the same with its own buttons.

## What it holds to

- **A recording is `audio/mp4` or `wav`.** A recording in another kind is refused. A sound file the person chose may also be
  mp3, ogg or webm, and keeps its own bytes and kind: the Chronicle has to ignore those kinds under `captures/`.
- **A failed transcription still stores the take**, and says why: in the service log and in
  `captures/<take>/transcript-error.json` (reason, try, when gaia tries again), which the page and
  `mia-listen status` read. The page's **Retry transcription** posts
  `/api/takes/<take>/transcribe {episode}` (transcribe, then assign). The listener holds such a bundle as
  waiting until a transcript exists. What gaia does by itself depends on the reason:
  - *The service that writes the words was not reached* (gaia has no internet, or no answer in two minutes):
    gaia looks for it every 15 s with an empty request and asks for the words as soon as it answers, in every
    conversation and for every companion, with nothing to press. Such a take is `"unreached": true`. The time the
    service was away uses none of the tries below.
    A service that answers and is lost while it is asked is asked again a minute later, ten times at most.
  - *The service has reached a limit* (Groq's 429, for example two hours of sound a day): gaia waits what the service
    asks, and at least 1, 5, 15 and 30 minutes, then an hour each time, for 48 hours. Such a take is `"limited": true`,
    the page says it in plain words, and these refusals use none of the tries below. Spoken English costs its own length
    once: the service is asked for a translation only when the language is another one, or when no words came.
  - *The service answered and refused for another reason*: gaia tries again after 1, 5 and 15 minutes, then stops.
- **gaia not receiving is said at once.** A part that fails, or gets no answer in 15 s, shows a
  red line while recording; parts resend from what gaia holds. A recording gaia recovered while
  the phone went on is reopened by the phone's next part and sent again from its start; the whole
  take and the partial one name each other in `recovery.json`.
- **Leaving the page loses nothing.** The page keeps each slice in the phone's IndexedDB until
  gaia stores the take, says on return whether it still records, and sends what a reloaded or closed
  page left when it opens again. The page says "for a week": Safari may delete what a page stored after seven days of use without
  a tap on it (webkit.org/tracking-prevention). A phone that refuses to store a copy is told so: keep this page open.
- **The page says where each recording is, until the companion has heard it.** Under the controls, one row for each
  (`safePart` in `public/index.html`): on this phone, and how much of it gaia has; on its way; arrived whole on gaia;
  waiting for its words, with the hour of the next try; heard. With what the person may do: keep the page open, close
  it, record again. What closing the page would lose stands first, in red. Without an answer from gaia the page says what
  it cannot know. It never says that a recording is unsent.
- **After a lost answer the phone asks first.** Stop frees the button as soon as gaia has the recording whole, or does
  not answer. The page then asks gaia where the recording is every 3 s, a pace that never grows, and at once when the phone is
  back online or the page comes back in front. It sends only what gaia does not hold whole. What it asks and gets no
  answer to is given up after 10 s, so it does not hold the connection the recording needs.
- **A recording is sent by the page that makes it.** Every page of this address shares that storage, Mia's and the
  other companions'. The page holds a lock in the recording's name (Web Locks) until it is stored. Another open page
  leaves it alone, and sends it when the first is closed before it did.
- **What gaia holds is said from its last byte.** `GET /api/takes/part?rec=` answers `whole: true` as soon as the whole
  recording is on gaia's disk, while the words are still being written, and `words` and `heard` once it is a take. A
  recording sent twice is one take, a short one too. One that comes longer than what was stored is stored as well and
  names the shorter in `recovery.json`: it is never answered "already stored". One that comes shorter than the parts
  gaia holds never replaces them: when it is their beginning, what gaia holds is the take, and when it is not, both are
  takes and the wake says so (`beside` in `recovery.json`). A service that stops before it stored a whole recording stores
  it when it is back.
- **A recording gaia cannot store is tried again, and its companion is told.** After three tries, one a minute, gaia tries
  once an hour and once after each start of the service, for as long as it holds the recording. The third failure puts one
  line in the seat of that conversation, once, through tide's queue (the wake loop, so not with `MIADI_COMPANION_WAKE=0`,
  nor for a conversation answered from another account). The page says that the recording is safe and when the next try
  is. All the tries share one copy in the take library: a copy is whole when the library's `.take.json` beside it names its
  size, and one that was cut short is removed and made anew.
- **Who recorded** is the `Tailscale-User-Login` header that `tailscale serve` adds. It is
  kept as `recorded_by` in the take's context, and with their name as `actor` in `message.json`
  (see "Two people in one conversation").
- **The factory commits it.** This service runs no git. A second after a take is stored, or its late words, or the
  note of a recovery, it names the take's text records and pictures to `inquiry-weave land-files`
  (`../scripts/land-files.mjs`), never the recording. A landing that did not go through is said in this service's log
  and kept as owed for the next one. On a host without that command, the companion commits them when it hears the take.

## Test

```bash
npm test
```

The tests are hermetic: a temp chronicle, a stub transcriber, a stub wheel and a stub voice layer. Those that run the page in
WebKit find Playwright in the folder `PHONE_CAPTURE_PLAYWRIGHT` names. Without it they are skipped, and the run still passes:
read the count of skipped tests. `test/phone-capture.test.mjs` began with these six:
- an upload becomes a bundle that `mia-listen show` validates;
- a failed transcription still stores the take;
- the refusals: webm, an unknown episode, traversal, and an empty body;
- a reply posted from the host is shown, and one forwarded from the tailnet is refused;
- one voice is rendered per reply, as `mia`, and served with byte ranges;
- without a voice layer the page is told so.

`test/circle.test.mjs` runs the page in WebKit against the service, with a stand-in for Miadi at another address of the
same site: the two links, what the panel says to a person of the circle, to one not signed in and to one outside it, and that
the top keeps its height.

`test/beat.test.mjs` finds, corrects and stops the beat of synthetic recordings, as the host's person, a guest and a stranger,
with a stand-in for jamai-core.

`test/beat-page.test.mjs` touches the same in the page, on a phone and on a tablet, with sounds that WebKit really plays.

`test/reading-place.test.mjs` runs the page in WebKit too: while the person reads further down, what they
read stays at the same pixel when the lines above change and when a reply arrives, and a button says that a
new message is there (jgwill/miadi-orchestration-kit#280). It reads the place in each painted frame and waits no
fixed time, so a busy host gives the same answer. `test/page.test.mjs` runs the page on a clock the test holds, for
the same reason.

`test/older-messages.test.mjs` asks the service for earlier messages, and runs the page in WebKit against it: what is read stays
at the same pixel when earlier messages come and when somebody speaks. `OLDER_SHOTS=<folder>` keeps the pictures.

`test/unheard.test.mjs` runs the page in WebKit with a player the test moves: what was missed plays oldest first, and
what was heard, or was there before, stays silent. `test/widths.test.mjs` gives every place that shows words a long one,
and nothing scrolls sideways at 320, 375, 390, 430 and 440 px.

`test/shared-creation.test.mjs` touches the agreement by every way in: the person's own phone, a tunnel's guest, a token, a
relay, a program of this machine, a server, another site. `test/agreement-page.test.mjs` runs its card in WebKit, and
`AGREEMENT_SHOTS=<folder>` keeps a picture of each state.

`test/safe-recording.test.mjs` runs the page in WebKit against the real service on an invented chronicle, through a proxy
that drops the connection, or leaves it silent, for minutes of the page's own time. `SAFE_SHOTS=<folder>` keeps a
picture of each state.

`test/finished-piece.test.mjs` plays an invented film and song in their cards, in WebKit and in Chrome, with a stand-in for
Miadi that does not answer, answers with an error, does not know the person, or gives a file late or not at all: it reads what
the card says and what gaia is told. `test/piece-failures.test.mjs` asks the service to keep such a line. WebKit on Linux is
not the player of an iPhone: what it shows is the page, the sign-in, the ranges and the redirect.

`test/layouts.test.mjs` runs the page in WebKit at five sizes, two iPhones, one of them on its side too, and an iPad both ways. Record keeps
its place and its touch through a recording, the menu and a drawing, every control is 44 px or more, and nothing is wider than
its part. `LAYOUT_SHOTS=<folder>` keeps a picture of each state.

`test/written.test.mjs` asks the service for messages without a recording, sound files and recordings without sound, with
sounds that ffmpeg makes. `test/written-page.test.mjs` does the same from the page in WebKit, with an invented conversation of
Mia's and one of Orpheus's and a microphone that fails in each of the ways above. `WRITTEN_SHOTS=<folder>` keeps a picture of
each state.

`test/on-the-go-page.test.mjs` turns the On-the-go mode on in WebKit, with a finger on each place, a recorder and a player the test
moves, and an invented conversation of Mia's and one of Orpheus's. A sound that plays while the recorder runs fails every one of
its tests. `ON_THE_GO_SHOTS=<folder>` keeps pictures.

`test/keyboard-page.test.mjs` plays the keyboard in the page with invented notes: in WebKit on a phone, where there is no MIDI,
and in Chrome on a wide screen, with a stand-in for the cable. It reads the notes back from the file that arrived. Without
`@miadi/orpheus-keyboard` installed it checks that the page offers none. `KEYBOARD_SHOTS=<folder>` keeps pictures.

`test/scrolled-stop.test.mjs` runs the page in WebKit at an iPhone's size: scrolled down to the last
reply while recording, the document itself has not scrolled, the controls stay in place, and one tap
on Stop sends the take (jgwill/miadi-orchestration-kit#208). It needs Playwright and is skipped without
it. On gaia:

```bash
PHONE_CAPTURE_PLAYWRIGHT=/a/src/Miadi-18 npm test
```
