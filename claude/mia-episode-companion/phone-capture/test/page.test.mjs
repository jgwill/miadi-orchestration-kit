// The page's recorder, run headlessly against a small DOM stub. The bugs these cover were
// live on Ada's iPhone: a double tap started two recorders and left a clock running
// after Stop, and a failed upload threw the recording away.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const HTML = readFileSync(fileURLToPath(new URL("../public/index.html", import.meta.url)), "utf8");
const SCRIPT = HTML.split("<script>")[1].split("</script>")[0];
const EPISODE = "2026-09-22-episode-900-page-fixture";

// The page and its stub live on a clock the test holds. On the host's own clock, a test that waited a few
// milliseconds for the page gave another answer when the host was busy. `settle(ms)` lets that much of the
// page's time go by: each timer runs in its order, and all it set off is done before the next one.
function makeClock() {
  const timers = new Map();
  let now = Date.now(), made = 0;
  const add = (fn, ms, every) => { made += 1; timers.set(made, { fn, at: now + Math.max(ms || 0, every ? 1 : 0), every }); return made; };
  const quiet = async () => { for (let i = 0; i < 3; i += 1) await new Promise((done) => setImmediate(done)); };
  const next = () => [...timers].reduce((first, one) => (!first || one[1].at < first[1].at ? one : first), null);
  const step = async () => {
    const [id, timer] = next();
    now = Math.max(now, timer.at);
    if (timer.every) timer.at = now + timer.every; else timers.delete(id);
    timer.fn();
    await quiet();
  };
  return {
    now: () => now,
    setTimeout: (fn, ms) => add(fn, ms, 0),
    setInterval: (fn, ms) => add(fn, ms, Math.max(ms, 1)),
    clear: (id) => { timers.delete(id); },
    Date: class extends Date { constructor(...given) { super(...(given.length ? given : [now])); } static now() { return now; } },
    async go(ms) {
      const until = now + ms;
      await quiet();
      while (next() && next()[1].at <= until) await step();
      now = Math.max(now, until);
    },
    // What a tap set off, as something to await: the clock goes on only while the test waits for it.
    during(work) {
      let over = false;
      const watched = work.finally(() => { over = true; });
      watched.catch(() => {});
      const wait = async () => {
        const limit = now + 60_000;
        await quiet();
        while (!over && next()) {
          if (now > limit) throw new Error("what the tap set off was not over after a minute of the page's time");
          await step();
        }
        return watched;
      };
      return { then: (done, fail) => wait().then(done, fail) };
    },
  };
}
let clock = makeClock(); // the one of the page under test: each harness starts its own

function element(id) {
  const handlers = {};
  return {
    id, value: "",
    set textContent(v) { this._text = v; if (v === "") { this.appended = []; this.value = ""; } },
    get children() { return this.appended; },
    get firstChild() { return this.appended[0] ?? null; },
    get nextSibling() { return this.within?.appended[this.within.appended.indexOf(this) + 1] ?? null; },
    insertBefore(child, next) { child.within?.removeChild(child); this.appended.splice(next ? this.appended.indexOf(next) : this.appended.length, 0, child); child.within = this; },
    removeChild(child) { this.appended = this.appended.filter((one) => one !== child); child.within = null; },
    closest() { return this.getAttribute("data-key") ? this : this.within?.closest() ?? null; }, // the page asks for a message only
    get textContent() { return this._text ?? ""; }, checked: false, disabled: false, hidden: false, innerHTML: "",
    options: [{ textContent: "Episode 900" }], selectedIndex: 0, attributes: {},
    classList: { toggle() {}, add() {}, remove() {} },
    style: {},
    appended: [],
    addEventListener(name, fn) { (handlers[name] ||= []).push(fn); },
    fire(name, event) { return clock.during(Promise.all((handlers[name] || []).map((fn) => fn(event)))); },
    // Like a real <select>: the selected option sets the value, else the first one does.
    appendChild(child) {
      this.appended.push(child);
      child.within = this;
      if (child.selected || this.appended.length === 1) this.value = child.value;
    },
    focus() {}, blur() {},
    removeAttribute(name) { delete this.attributes[name]; },
    setAttribute(name, value) { this.attributes[name] = value; },
    getAttribute(name) { return this.attributes[name] ?? null; },
    set src(value) { this.attributes.src = value; }, get src() { return this.attributes.src; },
    play() { this.played = (this.played || 0) + 1; return Promise.resolve(); },
    pause() { this.pauses = (this.pauses || 0) + 1; },
  };
}

function harness({ search = "?episode=" + EPISODE, micDelay = 0, replyAfterTake = false, replyDelay = 0, replyAnytime = 0, extraReplies = () => [], pollEvery = 0, thread = () => [], takeAnswer = { success: true, take: "260922090000", english: "Heard.", listening: true }, takeStatus = 200, neverStop = false, presence = () => ({ state: "listening" }), links = { success: true, loom: "", room: "" },
  parts = null, streaming = false, partTimeout = 0, transcribe = () => ({ success: true, english: "Heard." }),
  takeFailures = 0, pace = 0, episodesFailures = 0, reload = 0, cut = () => false } = {}) {
  let takesLeft = takeFailures, episodesLeft = episodesFailures;
  clock = makeClock();
  const docHandlers = {}, winHandlers = {};
  const started = clock.now();
  const recorderPosts = [];
  const ids = ["safe", "choices", "find", "filter", "matches", "elsewhere", "elsewhereSays", "elsewhereList", "listening", "record", "timer", "status", "result", "resultHead", "transcript",
    "replyControls", "replyNotice", "thread", "replyAudio", "hearReply", "copyReply", "replyStatus", "autoplay", "ask", "links",
    "startHere", "startSeatRow", "startSeat", "startSeatWords", "instead", "link", "pause", "extras", "talkRow", "talk", "talkNew", "talkPerson", "talkWith", "talkStart", "talkCancel", "newer",
    "menu", "title", "menuState", "menuNote", "noteText", "whereOpen", "whereWords", "where", "ways", "episodeLabel", "talkHead", "says", "recordings", "brief",
    "page", "words", "talksHere", "talksHereList", "talksHereHead", "shown", "shownName", "shownOut", "shownClose", "stage", "agreement", "pins", "pinsBar", "pinsList", "tell", "tellRow", "tellSays", "earlier", "earlierSays"];
  const elements = Object.fromEntries(ids.map((id) => [id, element(id)]));
  elements.startSeat.checked = /<input id="startSeat"[^>]* checked>/.test(HTML);
  const made = [];
  const stoppedTracks = { count: 0 };
  const store = new Map();
  const calls = [];
  const diagnostics = [];

  class FakeRecorder {
    constructor(stream, options) {
      this.stream = stream; this.mimeType = options.mimeType; this.state = "inactive";
      made.push(this);
    }
    start() {
      this.state = "recording";
      clock.setTimeout(() => this.ondataavailable?.({ data: { size: 1024 } }), 1);
      // A recorder that keeps capturing, so there is always more to send.
      if (streaming) { this.feed = clock.setInterval(() => this.ondataavailable?.({ data: { size: 1024 } }), 10); }
    }
    stop() {
      clock.clear(this.feed);
      this.state = "inactive";
      if (!neverStop) clock.setTimeout(() => this.onstop?.(), 1);
    }
  }

  const episodeList = [{ path: EPISODE, number: 900 }, { path: "2026-06-10-episode-044-teaching-academic-foundations-of-miaco", number: 44 }];
  const fetchStub = async (url, options) => {
    calls.push({ url, options, at: clock.now() });
    if (cut() === "silent") return new Promise((_, fail) => options?.signal?.addEventListener("abort", () => fail(new Error("aborted")))); // it goes nowhere, and nothing says so until the page gives it up
    if (cut()) throw new Error("Load failed");
    if (url.startsWith("api/episodes")) {
      if (episodesLeft-- > 0) throw new Error("Load failed");
      return { json: async () => ({ success: true, defaultEpisode: EPISODE, episodes: episodeList }) };
    }
    if (url.startsWith("api/replies")) {
      const sent = calls.find((c) => c.url.startsWith("api/takes?"));
      const ready = replyAfterTake && sent && clock.now() - sent.at >= replyDelay;
      const found = ready ? [{ id: "r1", take: "260922090000", text: "Heard you.", at: new Date().toISOString(), audio: null }] : [];
      if (!found.length && replyAnytime && clock.now() - started >= replyAnytime) found.push({ id: "r0", take: null, text: "Unasked news.", at: new Date().toISOString(), audio: null });
      if (!found.length) found.push(...extraReplies(clock.now() - started));
      return { json: async () => ({ success: true, listening: true, presence: presence(), replies: found }) };
    }
    if (url.startsWith("api/conversations")) {
      return { json: async () => ({ success: true, episode: EPISODE, companions: [{ id: "mia", name: "Mia" }], conversations: [{ path: EPISODE, people: [], companion: { id: "mia", name: "Mia" } }] }) };
    }
    if (url.startsWith("api/agreement")) return { ok: true, json: async () => ({ success: true, ceremony: null }) }; // held in no ceremony
    if (url.startsWith("api/links")) {
      return { json: async () => links };
    }
    if (url.startsWith("api/thread")) {
      return { json: async () => ({ success: true, items: thread() }) };
    }
    if (url.startsWith("api/recorder")) {
      recorderPosts.push(JSON.parse(options.body).recording);
      return { json: async () => ({ success: true }) };
    }
    if (/^api\/replies\/[^/]+\/feedback$/.test(url)) {
      return { json: async () => ({ success: true, value: JSON.parse(options.body).value }) };
    }
    if (url.startsWith("api/takes/diagnostic")) {
      diagnostics.push(JSON.parse(options.body));
      return { json: async () => ({ success: true }) };
    }
    if (url.startsWith("api/takes/part") && parts) return parts(url, options);
    if (/^api\/takes\/\d{12}\/transcribe$/.test(url)) {
      const answer = transcribe(JSON.parse(options.body));
      return { status: answer.success ? 200 : 502, json: async () => answer };
    }
    if (url.startsWith("api/takes/part")) {
      const offset = Number(new URL(url, "http://page").searchParams.get("offset"));
      return { json: async () => ({ success: true, bytes: offset + (options.body?.size ?? 0) }) };
    }
    if (url.startsWith("api/takes")) {
      if (takesLeft-- > 0) throw new Error("Load failed");
      if (takeStatus !== 200) throw new Error("network down");
      return { status: takeStatus, json: async () => takeAnswer };
    }
    throw new Error(`unexpected fetch ${url}`);
  };

  const context = {
    document: {
      getElementById: (id) => elements[id],
      addEventListener(name, fn) { (docHandlers[name] ||= []).push(fn); },
      visibilityState: "visible",
      body: { appendChild() {}, },
      createElement: () => element("created"),
      createTextNode: (text) => ({ text }),
      execCommand() {},
    },
    window: { addEventListener(name, fn) { (winHandlers[name] ||= []).push(fn); }, innerHeight: 800, scrollBy() {} },
    navigator: {
      mediaDevices: { getUserMedia: () => new Promise((done) => clock.setTimeout(() => done({ getTracks: () => [{ stop() { stoppedTracks.count += 1; } }] }), micDelay)) },
      clipboard: { writeText: async () => {} },
    },
    fetch: fetchStub,
    MediaRecorder: Object.assign(FakeRecorder, { isTypeSupported: () => true }),
    localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) },
    history: { replaceState() {} },
    Date: clock.Date,
    setInterval: (fn, ms) => clock.setInterval(fn, ms === 10000 && pollEvery ? pollEvery : ms),
    clearInterval: clock.clear,
    clearTimeout: clock.clear,
    setTimeout: (fn, ms) => {
      const wait = ms === 3000 && pace ? pace : ms === 10000 && reload ? reload : ms === 15000 && partTimeout ? partTimeout : ms;
      return clock.setTimeout(fn, wait);
    },
    location: { search },
  };
  const run = new Function(...Object.keys(context), SCRIPT);
  run(...Object.values(context));
  const fire = (handlers) => (name) => clock.during(Promise.all((handlers[name] || []).map((fn) => fn({}))));
  return { elements, made, stoppedTracks, calls, diagnostics, recorderPosts, tap: () => elements.record.fire("click"),
    document: context.document, fireDocument: fire(docHandlers), fireWindow: fire(winHandlers) };
}

const settle = (ms = 30) => clock.go(ms);

test("two taps during the microphone prompt start one recorder, and Stop ends the clock", async () => {
  const h = harness({ micDelay: 40 });
  await settle(10);
  h.tap();
  h.tap();
  h.tap();
  await settle(120);
  assert.equal(h.made.length, 1, "one recorder, whatever the tapping");
  assert.equal(h.elements.record.textContent, "Stop & send");

  h.tap();
  await settle(120);
  const afterStop = h.elements.timer.textContent;
  await settle(700);
  assert.equal(h.elements.timer.textContent, afterStop, "no clock is left running after Stop");
  assert.equal(h.stoppedTracks.count, 1, "the microphone is released");
  assert.equal(h.elements.record.textContent, "Record");
  assert.equal(h.calls.filter((c) => c.url.startsWith("api/takes?")).length, 1, "one take is sent");
});

const safeSays = (h) => findAll(h.elements.safe, () => true).map((node) => node.textContent ?? "").filter(Boolean).join("\n");

test("a failed upload keeps the recording and sends it again by itself, and the person can record the next one", async () => {
  const h = harness({ takeStatus: 500, pace: 40 });
  await settle(10);
  h.tap();
  await settle(60);
  h.tap();
  await settle(120);
  assert.equal(h.elements.record.textContent, "Record");
  assert.match(safeSays(h), /^Your recording of .+\nKeep this page open: this phone could not store a copy, and closing the page loses what gaia does not have\./);

  const sent = h.calls.filter((c) => c.url.startsWith("api/takes?"));
  assert.ok(sent.length > 1, "the same recording is sent again");
  assert.equal(new Set(sent.map((c) => c.url)).size, 1);
  assert.equal(h.made.length, 1, "sending again does not open the microphone");
  h.elements.record.fire("click");
  await settle(60);
  assert.equal(h.made.length, 2, "and the next recording waits for nothing");
});

test("a recorder that never reports stopped does not hang the page", async () => {
  const h = harness({ neverStop: true });
  await settle(10);
  h.tap();
  await settle(60);
  h.tap();
  await settle(3400);
  assert.equal(h.elements.record.textContent, "Record", "the page came back on its own");
  assert.equal(h.calls.filter((c) => c.url.startsWith("api/takes?")).length, 1);
  assert.equal(h.stoppedTracks.count, 1);
});

test("the link decides the reading: ?play=0 turns auto-play off, ?play=1 turns it on", async () => {
  const off = harness({ search: "?episode=" + EPISODE + "&play=0" });
  await settle(30);
  assert.equal(off.elements.autoplay.checked, false);

  const on = harness({ search: "?episode=" + EPISODE + "&play=1" });
  await settle(30);
  assert.equal(on.elements.autoplay.checked, true);

  const plain = harness();
  await settle(30);
  assert.equal(plain.elements.autoplay.checked, true, "on by default when the link says nothing");
});

const found = (h) => h.elements.matches.appended.filter((one) => one.className === "match").map((one) => words(one.appended[0]));

test("typing 044 shows the episode, and a touch chooses it; what is typed alone chooses nothing", async () => {
  const h = harness({ search: "" });
  await settle(30);
  assert.equal(h.elements.title.textContent, "Speak to your companion");
  assert.equal(found(h).length, 2, "with nothing typed, the episodes stand there");
  h.elements.filter.value = "044";
  await h.elements.filter.fire("input");
  assert.deepEqual(found(h), ["Episode 44Teaching academic foundations of miaco"]);
  assert.equal(h.elements.matches.hidden, false);
  assert.equal(h.elements.record.disabled, true, "nothing is chosen yet");

  await h.elements.matches.appended[0].appended[0].fire("click");
  await settle(30);
  assert.equal(h.elements.title.textContent, "Episode 44");
  assert.equal(h.calls.filter((c) => c.url.startsWith("api/thread")).at(-1).url, "api/thread?episode=2026-06-10-episode-044-teaching-academic-foundations-of-miaco&include=marks&here=1");
  assert.equal(h.elements.filter.value, "", "the field clears once an episode is chosen");
  assert.equal(h.elements.matches.hidden, true);
  assert.equal(h.elements.record.disabled, false, "Record is ready");
});

test("with an episode chosen, typing another number leaves the page and its takes where they are", async () => {
  const h = harness({ pollEvery: 20 });
  await settle(30);
  h.elements.filter.value = "44";
  await h.elements.filter.fire("input");
  assert.deepEqual(found(h), ["Episode 44Teaching academic foundations of miaco"]);
  await settle(60);
  assert.equal(h.elements.title.textContent, "Episode 900");
  assert.deepEqual([...new Set(h.calls.filter((c) => c.url.startsWith("api/thread")).map((c) => c.url))], ["api/thread?episode=" + EPISODE + "&include=marks&here=1"]);
});

test("a link with no episode chooses none: Ada picks before anything records", async () => {
  const h = harness({ search: "" });
  await settle(30);
  assert.equal(h.elements.title.textContent, "Speak to your companion", "nothing is preselected");
  assert.equal(h.elements.record.disabled, true, "Record waits for a choice");
  assert.match(h.elements.status.textContent, /Choose the episode/);
  h.tap();
  await settle(60);
  assert.equal(h.made.length, 0, "a tap without an episode records nothing");
});

test("silence holds the audio open from Stop, so her reply plays without a tap", async () => {
  const h = harness({ replyAfterTake: true, replyDelay: 400 });
  await settle(30);
  h.tap();
  await settle(60);
  assert.equal(h.elements.autoplay.checked, true);

  h.tap(); // Stop: the hold starts inside this tap
  await settle(40);
  assert.match(String(h.elements.replyAudio.src), /^data:audio\/wav/, "silence is playing while the reply is made");
  assert.equal(h.elements.replyAudio.loop, true);

  await settle(4600); // the page polls for a reply every 4 seconds
  assert.match(String(h.elements.replyAudio.src), /api\/replies\/r1\/audio/, "the source swaps to her voice");
  assert.equal(h.elements.replyAudio.loop, false);
  assert.ok(h.elements.replyAudio.played >= 1, "it was playing already, so no tap was needed");
});

test("a take sent while nobody listens says so, still waits, and her reply plays when a session answers", async () => {
  // Ada, 2026-09-29: he recorded, then started the session. The page had stopped
  // waiting, so her reply arrived without a tap and iOS refused to play it.
  let state = "away";
  const h = harness({
    replyAfterTake: true, replyDelay: 4500,
    presence: () => ({ state, takes: state === "answering" ? ["260923030846"] : [] }),
    takeAnswer: { success: true, take: "260923030846", english: "Heard.", listening: false, presence: { state: "away" } },
  });
  await settle(30);
  h.tap();
  await settle(60);
  h.tap();
  await settle(150);
  assert.match(h.elements.resultHead.appended.map((c) => c.text || c.textContent).join(" "), /No session is listening yet/);
  assert.match(String(h.elements.replyAudio.src), /^data:audio\/wav/, "silence holds the audio open for when a session answers");
  assert.match(h.elements.replyStatus.textContent, /Waiting for a session to hear it/);

  state = "answering"; // the session started and woke on the take
  await settle(4100);
  assert.equal(h.elements.listening.textContent, "Mia is answering take 260923030846.", "never 'nobody is listening' while she answers");
  assert.match(h.elements.replyStatus.textContent, /Mia is answering…/);

  await settle(4100);
  assert.match(String(h.elements.replyAudio.src), /api\/replies\/r1\/audio/, "her reply plays without a tap");
  assert.ok(h.elements.replyAudio.played >= 2);
});

// Episode 339, 2026-10-08: a reply posted while Ada was recording started playing,
// iOS gave the audio session to it, and his take was cut.
const OLD = { id: "r-old", take: null, text: "Earlier.", at: "2026-10-08T11:00:00.000Z", audio: null };
const NEW = { id: "r-new", take: null, text: "Arrived mid-take.", at: "2026-10-08T11:20:00.000Z", audio: null };

test("a reply that arrives while Ada records stays silent, says it is waiting, and the take goes on", async () => {
  const h = harness({ pollEvery: 20, extraReplies: (ms) => (ms < 60 ? [OLD] : [NEW, OLD]) });
  await settle(15);
  const playedBefore = h.elements.replyAudio.played || 0;
  h.tap();
  await settle(140);
  assert.equal(h.made[0].state, "recording", "the recorder is still recording");
  assert.equal(h.elements.record.textContent, "Stop & send");
  assert.equal(h.elements.replyAudio.played || 0, playedBefore, "nothing played under the take");
  assert.match(h.elements.replyNotice.textContent, /Mia replied at .*Read it in the conversation\. Her voice waits until you have sent your take/);
  assert.deepEqual(h.recorderPosts.slice(0, 1), [true], "gaia was told the microphone is open");
});

test("pressing Record pauses a reply that is playing", async () => {
  const h = harness({ extraReplies: () => [OLD] });
  await settle(15);
  await h.elements.hearReply.fire("click");
  const pausesBefore = h.elements.replyAudio.pauses || 0;
  h.tap();
  await settle(20);
  assert.ok((h.elements.replyAudio.pauses || 0) > pausesBefore, "her voice stops before the microphone opens");
});

test("after the take is sent with ?play=0, the reply that waited is offered, not played, and the conversation keeps every turn", async () => {
  const items = [
    { kind: "take", take: "260922085900", at: "2026-10-08T10:59:00.000Z", text: "First take." },
    { kind: "reply", ...OLD },
    { kind: "reply", ...NEW },
  ];
  const h = harness({ search: "?episode=" + EPISODE + "&play=0", pollEvery: 20, extraReplies: (ms) => (ms < 60 ? [OLD] : [NEW, OLD]), thread: () => items });
  await settle(15);
  h.tap();
  await settle(140);
  await h.tap();
  await settle(60);
  assert.equal(h.recorderPosts.at(-1), false, "gaia was told the microphone closed");
  assert.equal(h.elements.replyNotice.textContent, "1 message you have not heard. Tap Hear Mia to hear it.");
  assert.doesNotMatch(String(h.elements.replyAudio.src || ""), /api\/replies\/r-new/, "the waiting reply is offered, not played");
  assert.equal(h.elements.thread.hidden, false, "the conversation is on the page after the take is sent");
  assert.equal(h.elements.thread.appended.length, 3, "every take and reply is in it");
  const first = h.elements.thread.appended[0].appended[0];
  assert.equal(first.appended[0].appended[0].textContent, "Mia", "newest first: the reply that waited sits right under the controls");
  assert.equal(h.elements.thread.appended[0].appended[1].textContent, "Arrived mid-take.");
  assert.equal(h.elements.transcript.textContent, "", "the take's words are in the conversation, not printed again above it");
});

// Guillaume, Episode 44, 2026-11-16: "as soon as I press send for your message to get
// transcribed and sent to you, it's going to start playing if I received a message while I
// was recording." It did not: he had to scroll down and press play.
test("after the take is sent, the replies that arrived while he recorded play by themselves, oldest first", async () => {
  const early = { id: "r-a", take: null, text: "First while recording.", at: "2026-11-16T19:50:00.000Z", audio: null };
  const late = { id: "r-b", take: null, text: "Second while recording.", at: "2026-11-16T19:51:00.000Z", audio: null };
  const h = harness({ pollEvery: 20, extraReplies: (ms) => (ms < 60 ? [] : ms < 110 ? [early] : [late, early]) });
  h.elements.autoplay.checked = true;
  await settle(15);
  h.tap();
  await settle(180);
  assert.equal(h.made[0].state, "recording", "nothing interrupted the take");
  await h.tap();
  await settle(60);
  assert.equal(h.elements.replyAudio.getAttribute("src"), "api/replies/r-a/audio", "the oldest waiting reply plays without a tap");
  assert.match(h.elements.replyNotice.textContent, /^Mia's message of .* waits\. It plays when this one ends\.$/);
  h.elements.replyAudio.paused = true;
  h.elements.replyAudio.ended = true;
  await h.elements.replyAudio.fire("ended");
  await settle(10);
  assert.equal(h.elements.replyAudio.getAttribute("src"), "api/replies/r-b/audio", "then the next one");
});

// Safari refuses a sound on a page just opened. Their tap on Record earns it, so what waited plays after Send.
test("what Safari refused when the page opened plays by itself once a take is sent", async () => {
  const waits = { id: "r-waits", take: null, text: "Said while they were away.", at: new Date(Date.now() + 3600_000).toISOString(), audio: null };
  const h = harness({ pollEvery: 20, extraReplies: () => [waits] });
  let touched = false;
  h.elements.replyAudio.play = () => (touched ? Promise.resolve() : Promise.reject(Object.assign(new Error("a touch is needed"), { name: "NotAllowedError" })));
  await settle(60);
  assert.equal(h.elements.replyNotice.textContent, "1 message you have not heard. Tap Hear Mia to hear it.");
  touched = true;
  h.tap();
  await settle(40);
  await h.tap();
  await settle(60);
  assert.equal(h.elements.replyAudio.getAttribute("src"), "api/replies/r-waits/audio");
  assert.equal(h.elements.replyAudio.loop, false, "her voice plays, not the silence");
});

// The message that came mid-take is shown, and the player still holds the one before it.
test("the player's own ▶ counts for the message it holds, not for the newer one shown", async () => {
  const h = harness({ search: "?episode=" + EPISODE + "&play=0", pollEvery: 20, extraReplies: (ms) => (ms < 60 ? [OLD] : [NEW, OLD]) });
  await settle(15);
  await h.elements.hearReply.fire("click");
  h.tap();
  await settle(140);
  await h.tap();
  await settle(60);
  assert.equal(h.elements.replyAudio.getAttribute("src"), "api/replies/r-old/audio");
  await h.elements.replyAudio.fire("play");
  await h.elements.replyAudio.fire("ended");
  await settle(20);
  assert.equal(h.elements.replyNotice.textContent, "1 message you have not heard. Tap Hear Mia to hear it.");
});

// Guillaume, Episode 44, 2026-11-16: "the message was playing. And then your new message came
// in. And it interrupted my playback." Her voice renders on demand, and the element can read
// paused until it arrives.
test("a reply that arrives while another is still loading waits for it too", async () => {
  const at = new Date().toISOString();
  const h = harness({ pollEvery: 20, extraReplies: (ms) => [ms > 150
    ? { id: "r2", take: null, text: "Second.", at, audio: null }
    : { id: "r1", take: null, text: "First.", at, audio: null }] });
  h.elements.autoplay.checked = true;
  await settle(80);
  h.elements.hearReply.fire("click");
  await settle(10);
  assert.equal(h.elements.replyAudio.getAttribute("src"), "api/replies/r1/audio");
  h.elements.replyAudio.paused = true;
  h.elements.replyAudio.readyState = 0;
  const pausesBefore = h.elements.replyAudio.pauses || 0;
  await settle(200);
  assert.equal(h.elements.replyAudio.getAttribute("src"), "api/replies/r1/audio", "the first reply is not replaced while it loads");
  assert.equal(h.elements.replyAudio.pauses || 0, pausesBefore, "nothing paused it");
  assert.match(h.elements.replyNotice.textContent, /It plays when this one ends/);
});

// Ada, Episode 120, 2026-10-12: a few minutes in, the recorder failed at Stop and the
// page said nothing was sent. What it captured stays, and gaia is told what happened.
test("a recorder error keeps what it captured, says why, sends it, and tells gaia", async () => {
  const h = harness({ takeFailures: 1, pace: 40 });
  await settle(10);
  h.tap();
  await settle(60);
  await h.made[0].onerror({ error: { name: "UnknownError", message: "The operation failed" } });
  await settle(20);
  assert.equal(h.elements.record.textContent, "Record");
  assert.match(h.elements.status.textContent, /The recorder stopped with an error after 0:00 \(UnknownError: The operation failed\)\. What it captured is kept, and this page sends it\./);
  const told = h.diagnostics.find((d) => d.kind === "recorder-error");
  assert.ok(told, "gaia is told what the page saw");
  assert.equal(told.name, "UnknownError");
  h.elements.filter.value = "44";
  await h.elements.filter.fire("input");
  await h.elements.matches.appended[0].appended[0].fire("click");
  assert.equal(h.elements.title.textContent, "Episode 44", "the page may go elsewhere while it waits");
  await settle(80);
  const sent = h.calls.filter((c) => c.url.startsWith("api/takes?"));
  assert.equal(sent.length, 2, "the captured audio is sent, and again when its answer did not come");
  assert.equal(sent[0].url, sent[1].url);
  assert.match(safeSays(h), /in Episode \d+\nArrived whole on gaia as take \d+/, "and it says where it went");
  assert.ok(sent[0].url.startsWith("api/takes?episode=" + EPISODE + "&"), "to the episode it was recorded in");
  assert.match(sent[0].url, new RegExp("&rec=" + told.rec + "$"), "under the same recording id, so gaia never stores it twice");
});

test("while recording, what was captured goes to gaia in parts, each at the offset gaia holds", async () => {
  const h = harness({ pollEvery: 25 });
  await settle(10);
  h.tap();
  await settle(120);
  const parts = h.calls.filter((c) => c.url.startsWith("api/takes/part"));
  assert.ok(parts.length >= 1, "a part was sent while recording");
  assert.match(parts[0].url, /&offset=0$/);
  assert.ok(parts.every((c, i) => i === 0 || !/&offset=0$/.test(c.url)), "later parts start where gaia's count ends");
  h.tap();
  await settle(60);
  assert.equal(h.calls.filter((c) => c.url.startsWith("api/takes?")).length, 1, "Stop still sends the whole take");
});

// Ada, 2026-10-12: "if I'm listening to a previous message of you and you send another
// one, it cuts me off". The new one waits and plays after.
test("a reply that arrives while another plays waits for it to end, then plays", async () => {
  const at = new Date().toISOString();
  const h = harness({ pollEvery: 20, extraReplies: (ms) => [ms > 150
    ? { id: "r2", take: null, text: "Second.", at, audio: null }
    : { id: "r1", take: null, text: "First.", at, audio: null }] });
  h.elements.autoplay.checked = true;
  await settle(80);
  h.elements.hearReply.fire("click");
  await settle(10);
  assert.equal(h.elements.replyAudio.getAttribute("src"), "api/replies/r1/audio");
  h.elements.replyAudio.paused = false;
  const pausesBefore = h.elements.replyAudio.pauses || 0;
  await settle(200);
  assert.equal(h.elements.replyAudio.getAttribute("src"), "api/replies/r1/audio", "the first reply keeps playing");
  assert.equal(h.elements.replyAudio.pauses || 0, pausesBefore, "nothing paused it");
  assert.match(h.elements.replyNotice.textContent, /It plays when this one ends/);
  h.elements.replyAudio.paused = true;
  h.elements.replyAudio.ended = true;
  await h.elements.replyAudio.fire("ended");
  await settle(10);
  assert.equal(h.elements.replyAudio.getAttribute("src"), "api/replies/r2/audio", "the waiting reply plays next");
});


test("a thumb under her reply posts his judgment of it", async () => {
  const at = new Date().toISOString();
  const h = harness({ thread: () => [{ kind: "reply", id: "r1", take: null, text: "Heard.", at, audio: null }] });
  await settle(80);
  const buttons = [];
  const walk = (node) => { (node.appended || []).forEach((child) => { if (child.className && /thumb/.test(child.className)) buttons.push(child); walk(child); }); };
  walk(h.elements.thread);
  // Drawn, not typed: the thumbs are found by what they say to a screen reader.
  const up = buttons.find((b) => b.attributes?.["aria-label"] === "This reply worked");
  assert.ok(up, "a thumb up is shown under her reply");
  await up.fire("click");
  await settle(20);
  const sent = h.calls.find((c) => c.url === "api/replies/r1/feedback");
  assert.ok(sent, "the thumb is posted");
  assert.deepEqual(JSON.parse(sent.options.body), { value: "up" });
});

test("a reply that walks the diagram reads as its steps, numbered, with their titles", async () => {
  const at = new Date().toISOString();
  const h = harness({ thread: () => [{ kind: "reply", id: "r1", take: null, text: "Here.\n\nThere.", at, audio: null,
    steps: [{ say: "Here.", title: "Start", audio: "api/replies/r1/steps/0/audio" }, { say: "There.", audio: "api/replies/r1/steps/1/audio" }] }] });
  await settle(80);
  const lists = [];
  const walk = (node) => { (node.appended || []).forEach((child) => { if (child.className === "steps") lists.push(child); walk(child); }); };
  walk(h.elements.thread);
  assert.equal(lists.length, 1, "one list of steps under her reply");
  assert.equal(lists[0].appended.length, 2);
  assert.equal(lists[0].attributes["data-reply"], "r1");
});

test("a reply's cards open what it names", async () => {
  const at = new Date().toISOString();
  const h = harness({ thread: () => [{ kind: "reply", id: "r1", take: null, text: "See the diagram.", at, audio: null,
    related: [{ label: "Plot threads", href: "https://miadi.example/chronicle/ep?file=d.svg", kind: "diagram" }] }] });
  await settle(80);
  const links = [];
  const walk = (node) => { (node.appended || []).forEach((child) => { if (child.attributes?.href) links.push(child); walk(child); }); };
  walk(h.elements.thread);
  assert.equal(links.length, 1);
  assert.equal(links[0].attributes.href, "https://miadi.example/chronicle/ep?file=d.svg");
  assert.equal(links[0].attributes.target, "_blank");
  assert.match(links[0].textContent, /Plot threads/);
});

// Episode 587: Orpheus renders a piece, and the person hears it under the reply, one sound at a time.
test("a sound a reply names plays under it, and the voice of the reply gives way to it", async () => {
  const at = new Date().toISOString();
  const related = [
    { label: "Answer, two bars", href: "https://miadi.example/chronicle/ep?file=a.mp3", kind: "sound", open: "api/replies/r1/files/0" },
    { label: "The score", href: "https://miadi.example/chronicle/ep?file=a.abc", kind: "file", open: "api/replies/r1/files/1" },
  ];
  const h = harness({ thread: () => [{ kind: "reply", id: "r1", take: null, text: "Here is an answer.", at, audio: null, related }] });
  await settle(80);
  const found = [];
  const walk = (node) => { (node.appended || []).forEach((child) => { if (child.attributes?.src || child.attributes?.href) found.push(child); walk(child); }); };
  walk(h.elements.thread);
  assert.deepEqual(found.map((child) => child.attributes.src ?? child.attributes.href), ["api/replies/r1/files/0", "api/replies/r1/files/1"]);
  const before = h.elements.replyAudio.pauses || 0;
  await found[0].fire("play");
  assert.equal(h.elements.replyAudio.pauses, before + 1);
  h.elements.record.fire("click");
  await settle(20);
  assert.ok(found[0].pauses >= 1, "a recording starts in silence");
});

// Ada, 2026-10-12, take 261012193110: after the sequence, an older reply he taps plays
// alone; the latest one, already seen, does not play again after it.
test("a reply he taps himself plays alone, and a reply already seen never plays again by itself", async () => {
  const at = new Date().toISOString();
  const r1 = { kind: "reply", id: "r1", take: null, text: "Older.", at, audio: null };
  const r2 = { kind: "reply", id: "r2", take: null, text: "Latest.", at, audio: null };
  const h = harness({ pollEvery: 20, thread: () => [r1, r2], extraReplies: () => [{ ...r2 }] });
  h.elements.autoplay.checked = true;
  await settle(80);
  const plays = [];
  const walk = (node) => { (node.appended || []).forEach((child) => { if (child.textContent === "▶" || child.textContent === "▶ New") plays.push(child); walk(child); }); };
  walk(h.elements.thread);
  assert.equal(plays.length, 2, "both replies offer ▶");
  await plays[1].fire("click"); // newest first, so the second ▶ is the older reply
  await settle(10);
  assert.equal(h.elements.replyAudio.getAttribute("src"), "api/replies/r1/audio");
  h.elements.replyAudio.paused = false;
  await settle(120);
  assert.doesNotMatch(h.elements.replyNotice.textContent, /It plays when this one ends/, "the latest reply, already seen, is not queued");
  h.elements.replyAudio.paused = true;
  h.elements.replyAudio.ended = true;
  const before = h.elements.replyAudio.played || 0;
  await h.elements.replyAudio.fire("ended");
  await settle(120);
  assert.equal(h.elements.replyAudio.played || 0, before, "nothing plays after it by itself");
});


// Lane U, 2026-10-20 (U1, U14): after a seven-mark conversation on Episode 550's drawings, this
// page showed an empty thread. Marks are part of the conversation, and the page leads out to
// the drawing on the loom and to the episode's room.
const LINKS = { success: true, loom: "https://loom.example", room: "https://miadi.example" };
const DOC = "/srv/chronicle/" + EPISODE + "/diagrams/screenwalk.smdf.json";
const MARK = {
  kind: "mark", id: "m-0mvg4iw5pd4sg", doc: DOC, drawing: "screenwalk.smdf.json", title: "Screenwalk",
  elements: ["state:Witnessing"], text: "Wouldn't that be one more state machine in between?",
  author: { name: "Ada", role: "person" }, at: "2026-10-20T03:28:41.292Z", lastAt: "2026-10-20T03:33:32.210Z", status: "answered",
  replies: [{ author: { name: "Mia", role: "agent" }, text: "Yes: WitnessedSession has no machine yet.", at: "2026-10-20T03:33:32.210Z" }],
};

function nodes(root) {
  const out = [];
  const walk = (node) => { (node.appended || []).forEach((child) => { out.push(child); walk(child); }); };
  walk(root);
  return out;
}
const words = (node) => [node.textContent, ...nodes(node).map((n) => n.text ?? n.textContent ?? "")].join("");

test("a mark on the drawings reads as his words, with Mia's thread under it and the ways to open the drawing", async () => {
  const waiting = { ...MARK, id: "m-0mvg4lxitg39r", elements: ["event:NameSessions"], status: "open", replies: [], at: "2026-10-20T03:31:03.029Z" };
  const h = harness({ links: LINKS, thread: () => [MARK, waiting] });
  await settle(80);
  const [newest, older] = h.elements.thread.appended;
  assert.equal(newest.attributes["data-mark"], "m-0mvg4lxitg39r", "newest first, like the rest of the conversation");
  assert.match(words(older), /You marked Witnessing on Screenwalk/);
  assert.match(words(older), /Wouldn't that be one more state machine in between\?/);
  const reply = nodes(older).find((n) => n.className === "agent");
  assert.ok(reply, "Mia's reply in the mark's thread is under it");
  assert.match(words(reply), /^Mia · .*Yes: WitnessedSession has no machine yet\./);
  assert.ok(nodes(older).some((n) => n.className === "mark-state" && n.textContent === "answered"));
  assert.ok(nodes(newest).some((n) => n.className === "mark-state waits" && n.textContent === "waits for Mia"));
  const hrefs = nodes(older).map((n) => n.attributes?.href).filter(Boolean);
  assert.deepEqual(hrefs, [
    "https://loom.example/?doc=" + encodeURIComponent(DOC),
    "https://miadi.example/chronicle/" + EPISODE + "#diagrams",
  ]);
  const thread = h.calls.find((c) => c.url.startsWith("api/thread"));
  assert.match(thread.url, /&include=marks&here=1$/, "the page asks for the marks");
});

test("without link bases a mark is still shown, with no link", async () => {
  const h = harness({ thread: () => [MARK] });
  await settle(80);
  const [entry] = h.elements.thread.appended;
  assert.match(words(entry), /You marked Witnessing on Screenwalk/);
  assert.equal(nodes(entry).filter((n) => n.attributes?.href).length, 0);
  assert.equal(h.elements.links.hidden, true, "no row of links");
});

test("her reply to a mark says which mark it answers", async () => {
  const answer = { kind: "reply", id: "r1", take: null, text: "Yes.", at: "2026-10-20T03:34:00.000Z", audio: null, mark: { id: MARK.id, doc: DOC } };
  const loose = { ...answer, id: "r2", mark: { id: "m-elsewhere", doc: "/srv/x/diagrams/plot.erdf.json" } };
  const h = harness({ thread: () => [MARK, answer, loose] });
  await settle(80);
  const [second, first] = h.elements.thread.appended;
  const said = (entry) => nodes(entry).find((n) => n.className === "answers");
  assert.match(words(said(first)), /answers your mark on Witnessing on Screenwalk/);
  assert.match(words(said(second)), /answers your mark on plot$/, "a mark not in the thread is named by its drawing");
});

test("one reply to several takes names each of them; a reply to one take says nothing", async () => {
  const take = (id, at) => ({ kind: "take", take: id, text: "Said.", at });
  const reply = { kind: "reply", id: "r1", take: "261020033100", also: ["261020033000"], text: "Both.", at: "2026-10-20T03:34:00.000Z", audio: null };
  const h = harness({ thread: () => [take("261020033000", "2026-10-20T03:30:00.000Z"), take("261020033100", "2026-10-20T03:31:00.000Z"), reply, { ...reply, id: "r2", also: undefined, at: "2026-10-20T03:35:00.000Z" }] });
  await settle(80);
  const [one, both] = h.elements.thread.appended;
  const said = (entry) => nodes(entry).find((n) => n.className === "answers");
  assert.equal(said(both).textContent, "answers takes 261020033000 and 261020033100");
  assert.equal(said(one), undefined);
});

test("the line at the top names the episode and who listens, the menu holds its room and its drawings; when nobody listens, the page says so and how to ask Mia", async () => {
  let state = "listening";
  const h = harness({ links: LINKS, pollEvery: 20, presence: () => ({ state }) });
  await settle(80);
  assert.equal(h.elements.links.hidden, false);
  const row = h.elements.links.appended;
  assert.deepEqual(row.map((a) => [a.attributes.href, words(a)]), [
    ["https://miadi.example/chronicle/" + EPISODE, "Open the room"],
    ["https://miadi.example/chronicle/" + EPISODE + "#diagrams", "Open the drawings"],
  ]);
  const head = () => [h.elements.title.textContent, h.elements.menuState.textContent, h.elements.menu.attributes.signal];
  assert.deepEqual(head(), ["Episode 900", "Mia is listening", "on"]);
  assert.equal(h.elements.listening.textContent, "A session is listening on this episode.");
  assert.equal("pinned" in h.elements.menu.attributes, false);
  assert.equal(h.elements.ask.hidden, true, "a seat is listening: nothing to ask");
  state = "away";
  await settle(80);
  assert.match(h.elements.listening.textContent, /No session is listening/);
  assert.deepEqual(head(), ["Episode 900", "Nobody is listening", "off"]);
  assert.equal(h.elements.ask.hidden, false);
  assert.equal(h.elements.ask.attributes.href, "https://miadi.example/chronicle/" + EPISODE + "#diagrams");
});

test("a mark on an entity and its attributes is named by the entity", async () => {
  const erd = { ...MARK, id: "m-erd", doc: "/srv/x/diagrams/screenwalk.erdf.json", drawing: "screenwalk.erdf.json", title: "ScreenwalkRecords",
    elements: ["entity:Screenwalk", "attribute:Screenwalk.state", "entity:Review", "attribute:Review.review_id", "attribute:Other.x"] };
  const h = harness({ thread: () => [erd] });
  await settle(80);
  assert.match(words(h.elements.thread.appended[0]), /You marked Screenwalk, Review and Other\.x on ScreenwalkRecords/);
});

test("where no seat runs, a take starts Mia's seat, and the box beside the notice is ticked (jgwill/miadi-orchestration-kit#193)", async () => {
  const h = harness({
    presence: () => ({ state: "away", seat: false, start: null }),
    takeAnswer: { success: true, take: "261206230000", english: "Heard.", listening: false, presence: { state: "away", seat: false },
      companion: { state: "starting", takes: ["261206230000"] } },
  });
  await settle(30);
  assert.equal(h.elements.startSeatRow.hidden, false, "the box shows beside the notice");
  assert.equal(h.elements.startSeat.checked, true, "ticked");
  assert.match(h.elements.listening.textContent, /No session is listening on this episode\. A take you record starts Mia's companion seat\./);
  h.tap();
  await settle(60);
  h.tap();
  await settle(150);
  const sent = h.calls.filter((c) => c.url.startsWith("api/takes?"));
  assert.equal(sent.length, 1);
  assert.doesNotMatch(sent[0].url, /start=/, "the service starts her by itself");
  assert.match(h.elements.resultHead.appended.map((c) => c.text || c.textContent).join(" "), /Mia's seat is starting in this episode/);
  assert.doesNotMatch(h.elements.resultHead.appended.map((c) => c.text || c.textContent).join(" "), /No session is listening yet/);
});

test("the box unticked keeps the take waiting, and the notice says so", async () => {
  const h = harness({
    presence: () => ({ state: "away", seat: false, start: null }),
    takeAnswer: { success: true, take: "261206230000", english: "Heard.", listening: false, presence: { state: "away", seat: false } },
  });
  await settle(30);
  h.elements.startSeat.checked = false;
  h.elements.startSeat.fire("change");
  assert.match(h.elements.listening.textContent, /A take you record waits here until one starts\./);
  h.tap();
  await settle(60);
  h.tap();
  await settle(150);
  assert.match(h.calls.find((c) => c.url.startsWith("api/takes?")).url, /&start=0$/);
  assert.match(h.elements.resultHead.appended.map((c) => c.text || c.textContent).join(" "), /No session is listening yet\. It waits here/);
});

test("where a seat runs or someone listens, the box is hidden and a take carries no start", async () => {
  const h = harness({ presence: () => ({ state: "away", seat: true, start: null }) });
  await settle(30);
  assert.equal(h.elements.startSeatRow.hidden, true);
  h.tap();
  await settle(60);
  h.tap();
  await settle(150);
  assert.doesNotMatch(h.calls.find((c) => c.url.startsWith("api/takes?")).url, /start=/);
});

test("where the episode's companion seat runs with no listener, the page says a take wakes it and drops Ask Mia to listen", async () => {
  const h = harness({
    presence: () => ({ state: "away", seat: true, companion: { session: "episode-901-mia-companion", wakes: true }, start: null }),
    takeAnswer: { success: true, take: "261207120501", english: "Heard.", listening: false,
      presence: { state: "away", seat: true, companion: { session: "episode-901-mia-companion", wakes: true } } },
  });
  await settle(60);
  assert.match(h.elements.listening.textContent, /companion seat \(episode-901-mia-companion\) is here with no listener running\. A take you record wakes it/);
  assert.equal(h.elements.ask.hidden, true, "no Ask Mia to listen in the room");
  assert.equal(h.elements.startSeatRow.hidden, true, "a seat runs, so nothing is started");
  h.tap();
  await settle(60);
  h.tap();
  await settle(150);
  assert.match(h.elements.resultHead.appended.map((c) => c.text || c.textContent).join(" "), /companion seat is woken for it/);
});

// Episode 587, take 261214144354: while Mia answered a take, the page said the companion seat ran with no
// listener. A seat answering a take reads as answering, even where the capture service would wake it.
test("while the companion seat answers a take, the page says so, not that no listener runs", async () => {
  const h = harness({
    presence: () => ({ state: "answering", takes: ["261214143721"], marks: [], seat: true, companion: { session: "episode-901-mia-companion", wakes: true }, start: null }),
  });
  await settle(60);
  assert.equal(h.elements.listening.textContent, "Mia is answering take 261214143721.");
  assert.doesNotMatch(h.elements.listening.textContent, /no listener running/);
  assert.equal(h.elements.ask.hidden, true, "no Ask Mia to listen while she answers");
});

// Her seat may run in another account of gaia (jgwill/miadi-orchestration-kit#291).
test("where Mia answers from another account, the page says which, and offers no second seat", async () => {
  const said = async (seen) => {
    const h = harness({ links: LINKS, presence: () => ({ account: "jgi", seat: true, companion: null, start: null, ...seen }) });
    await settle(60);
    assert.equal(h.elements.startSeatRow.hidden, true);
    assert.equal(h.elements.ask.hidden, true);
    return h.elements.listening.textContent;
  };
  assert.equal(await said({ state: "listening" }), "Mia is listening on this episode. She is in the jgi account.");
  assert.equal(await said({ state: "answering", takes: ["261224093323"] }), "Mia is answering take 261224093323. She is in the jgi account.");
  assert.equal(await said({ state: "away" }), "Mia answers in this episode from the jgi account, and is not listening right now. A take you record waits for her.");
});

test("Mia seats that leave no companion to wake keep the page's away notice and its Ask link", async () => {
  const h = harness({ presence: () => ({ state: "away", seat: true, companion: { session: "", wakes: false, why: "2 Mia seats …" }, start: null }) });
  await settle(60);
  assert.match(h.elements.listening.textContent, /No session is listening on this episode/);
});

test("a wake tide holds reads as waiting for the seat, with why, not as Mia answering", async () => {
  const h = harness({ presence: () => ({ state: "waking", takes: ["261207124555"], marks: [], session: "episode-901-mia-companion", why: "composing", seat: true, start: null }) });
  await settle(60);
  assert.equal(h.elements.listening.textContent,
    "Mia's companion seat (episode-901-mia-companion) has not read take 261207124555 yet. It is typed to her when the seat is free: now text is waiting unsent in the seat's input box.");
  assert.doesNotMatch(h.elements.listening.textContent, /answering/);
});

test("a wake tide could not hand over says so", async () => {
  const h = harness({ presence: () => ({ state: "waking", takes: ["261207130423"], marks: [], session: "episode-901-mia-companion", why: "unbound", seat: true, start: null }) });
  await settle(60);
  assert.match(h.elements.listening.textContent, /has not read take 261207130423 yet\. .*tide sees no live session bound to the seat's pane/);
});


// ---------- gaia stops receiving, and a take without its words (Episode 587, 2026-12-10) ----------
// gaia's network dropped at 02:50:20Z while Guillaume kept talking. Every part failed without a word on
// the page, and the take gaia recovered lost its end. Then it had no transcript, and nothing said why.

const offsetOf = (url) => Number(new URL(url, "http://page").searchParams.get("offset"));
const heldAnswer = (url, options) => ({ json: async () => ({ success: true, bytes: offsetOf(url) + (options.body?.size ?? 0) }) });
const findAll = (root, test) => {
  const found = [];
  const walk = (node) => { (node.appended || []).forEach((child) => { if (test(child)) found.push(child); walk(child); }); };
  walk(root);
  return found;
};

test("when gaia stops receiving, the page says so at once, resends from what gaia holds, and says when gaia receives again", async () => {
  let down = false;
  const tries = [];
  const h = harness({
    pollEvery: 25, streaming: true,
    parts: async (url, options) => {
      tries.push({ offset: offsetOf(url), down });
      if (down) throw new Error("Load failed");
      return heldAnswer(url, options);
    },
  });
  await settle(10);
  h.tap();
  await settle(120);
  assert.equal(h.elements.link.hidden, true, "nothing to say while gaia receives");

  down = true;
  await settle(100);
  assert.equal(h.elements.link.hidden, false, "the page says it at once, on screen");
  assert.equal(h.elements.link.className, "link");
  assert.match(h.elements.link.textContent, /^gaia has received nothing since 0:00 \(\d+ s, Load failed\)\. Keep talking: this phone keeps the whole recording and sends what gaia missed as soon as gaia answers\. Keep this page open: this phone could not store a copy\.$/, "this phone has no storage");
  assert.equal(h.diagnostics.filter((d) => d.kind === "parts-stalled").length, 1, "gaia is told once per silence");
  const missed = tries.filter((t) => t.down);
  assert.ok(missed.length >= 2, "the page keeps trying");
  assert.ok(missed.every((t) => t.offset === missed[0].offset), "each try starts where gaia's copy ends");

  down = false;
  await settle(100);
  assert.equal(tries.find((t, i) => i > tries.indexOf(missed.at(-1)) && !t.down).offset, missed[0].offset, "what gaia missed goes first");
  assert.equal(h.elements.link.className, "link ok");
  assert.match(h.elements.link.textContent, /^gaia is receiving again: it holds .+ of this recording\.$/);
  assert.ok(h.diagnostics.some((d) => d.kind === "parts-resumed" && d.quietSeconds >= 0));

  h.tap();
  await settle(80);
  assert.equal(h.elements.link.hidden, true, "a stored take clears it");
});

test("a part that gets no answer is given up after its time, says so, and the parts after it still go", async () => {
  let hang = false;
  const tries = [];
  const h = harness({
    pollEvery: 25, streaming: true, partTimeout: 40,
    parts: (url, options) => {
      tries.push(offsetOf(url));
      if (!hang) return Promise.resolve(heldAnswer(url, options));
      // Like a request lost with the network: it waits until the page gives it up.
      return new Promise((_, fail) => options.signal.addEventListener("abort", () => fail(Object.assign(new Error("aborted"), { name: "AbortError" }))));
    },
  });
  await settle(10);
  h.tap();
  await settle(100);
  hang = true;
  const before = tries.length;
  await settle(250);
  assert.match(h.elements.link.textContent, /^gaia has received nothing since .+ \(\d+ s, no answer in 15 s\)/);
  assert.ok(tries.length - before >= 2, "a hung part no longer holds back every part after it");
  h.tap();
  await settle(60);
});

test("when gaia stored the start of a recording that goes on, the page sends it again from its start and says why", async () => {
  const tries = [];
  const h = harness({
    pollEvery: 25, streaming: true,
    parts: async (url, options) => {
      tries.push(offsetOf(url));
      if (tries.length === 2) return { status: 409, json: async () => ({ success: false, conflict: true, reopened: true, rec: "x", bytes: 0, recovered: "261210215324" }) };
      return heldAnswer(url, options);
    },
  });
  await settle(10);
  h.tap();
  await settle(150);
  assert.ok(tries[1] > 0);
  assert.equal(tries[2], 0, "the next part starts at the recording's start");
  assert.match(h.elements.link.textContent, /stored the start of this recording as take 261210215324\. This phone is sending the whole recording again, so the take gaia keeps has its end\./);
  h.tap();
  await settle(60);
});

test("a take without its words shows why and when gaia tries again, and Retry transcription brings them", async () => {
  const at = new Date().toISOString();
  let words = "";
  let asked = 0;
  const h = harness({
    thread: () => [{ kind: "take", take: "261210215324", at, text: words,
      ...(words ? {} : { transcriptError: { error: "Groq answered 503", attempts: 1 + asked, at, nextAt: new Date(Date.now() + 60_000).toISOString() } }) }],
    transcribe: () => {
      asked += 1;
      if (asked === 1) return { success: false, error: "Groq answered 503" };
      words = "The end of what I said.";
      return { success: true, take: "261210215324", english: words };
    },
  });
  await settle(80);
  const rows = () => findAll(h.elements.thread, (node) => node.className === "retry");
  assert.equal(rows().length, 1, "the take offers Retry transcription");
  let [why, again] = rows()[0].appended;
  assert.match(why.textContent, /^Transcription failed: Groq answered 503 · gaia tries again at /);
  assert.equal(again.textContent, "Retry transcription");

  await again.fire("click");
  await settle(40);
  const sent = h.calls.filter((c) => c.url === "api/takes/261210215324/transcribe");
  assert.equal(sent.length, 1);
  assert.deepEqual(JSON.parse(sent[0].options.body), { episode: EPISODE });
  assert.equal(why.textContent, "Transcription failed again: Groq answered 503");
  assert.equal(again.disabled, false, "it can be tried again");

  await again.fire("click");
  await settle(80);
  assert.equal(rows().length, 0, "the words replace the retry");
  const texts = findAll(h.elements.thread, (node) => node.className === "text").map((node) => node.textContent);
  assert.deepEqual(texts, ["The end of what I said."]);
});

test("while the service that writes the words does not answer, the page says that gaia asks again by itself, and no hour goes by unkept", async () => {
  const at = new Date().toISOString();
  const waits = /^Its words come by themselves when the service that writes them answers\.$/;
  const h = harness({
    thread: () => [{ kind: "take", take: "260922090000", at, text: "", transcriptError: { error: "fetch failed", attempts: 1, at, nextAt: at, unreached: true } }],
    takeAnswer: { success: true, take: "260922090000", english: "", listening: true, transcriptError: "fetch failed", transcriptRetryAt: at, transcriptUnreached: true },
  });
  await settle(30);
  await h.tap();
  await settle(60);
  await h.tap();
  await settle(60);
  const [why, again] = findAll(h.elements.thread, (node) => node.className === "retry")[0].appended;
  assert.match(why.textContent, waits);
  assert.equal(again.textContent, "Retry transcription", "the button stays");
  const head = findAll(h.elements.resultHead, () => true).map((node) => node.text ?? node.textContent ?? "").join("");
  assert.doesNotMatch(head, /fetch failed|tries again at/);
  assert.match(safeSays(h), /\nArrived whole on gaia as take \d+\. Its words are not written yet: the service that writes them does not answer gaia\. Next try at .+\.\nYou can close this page\.$/);
});

test("a take gaia recovered says its end may be missing, and which take holds the whole recording", async () => {
  const at = new Date().toISOString();
  const h = harness({ thread: () => [
    { kind: "take", take: "261210215324", at, text: "The start.", recovered: { lastPartAt: at, bytes: 9813531, supersededBy: "261210220649", supersedes: null } },
    { kind: "take", take: "261210220649", at, text: "The start, and the end.", recovered: { lastPartAt: "", bytes: 0, supersededBy: null, supersedes: "261210215324" } },
  ] });
  await settle(80);
  const notes = findAll(h.elements.thread, (node) => node.className === "note").map((node) => node.textContent);
  assert.equal(notes.length, 2);
  assert.ok(notes.some((note) => /^gaia stored this take from the parts it had received\. Nothing reached it after .*, so its end may be missing\. The whole recording is take 261210220649\.$/.test(note)));
  assert.ok(notes.includes("This is the whole recording; take 261210215324 held only its start."));
});


// Episode 587, take 261210220958: Guillaume came back to the page, pressed Stop & send, the page could
// not reach gaia, and nothing tried to reach it again.
test("a send that could not reach gaia goes again by itself, and at once when the phone is back online", async () => {
  const h = harness({ takeFailures: 2, pace: 40 });
  const sends = () => h.calls.filter((c) => c.url.startsWith("api/takes?")).length;
  await settle();
  await h.tap();
  await settle();
  await h.tap();
  await settle();
  assert.equal(sends(), 1);
  assert.equal(h.elements.record.textContent, "Record");
  assert.match(safeSays(h), /Keep this page open: this phone could not store a copy, and closing the page loses what gaia does not have\. gaia does not answer, and may already have it\.\nIt goes by itself when gaia answers\. You can record again\./);
  await settle(45);
  assert.equal(sends(), 2, "it goes again by itself");
  await h.fireWindow("online");
  await settle();
  assert.equal(sends(), 3, "back online, it goes at once");
  assert.equal(h.elements.record.textContent, "Record");
  await settle(60);
  assert.equal(sends(), 3, "a stored take is not sent again");
});

test("back on the page while recording, it says the recording goes on and what gaia holds of it", async () => {
  const h = harness({ streaming: true });
  await settle();
  await h.tap();
  await settle(60);
  h.document.visibilityState = "hidden";
  await h.fireDocument("visibilitychange");
  await settle(20);
  h.document.visibilityState = "visible";
  await h.fireDocument("visibilitychange");
  await settle(40);
  assert.match(h.elements.link.textContent, /^Back on the page after \d+ s: still recording \(0:0\d\)\. gaia holds .+ of the .+ this phone has kept\.$/);
  assert.equal(h.elements.link.className, "link ok");
  assert.equal(h.elements.link.hidden, false);
  assert.deepEqual(h.diagnostics.map((d) => d.kind).filter((kind) => kind.startsWith("page-")), ["page-hidden", "page-visible"]);
});

test("back on the page after iOS stopped the recorder, it says so, and Stop & send sends what was captured", async () => {
  const h = harness({ streaming: true });
  await settle();
  await h.tap();
  await settle(60);
  h.document.visibilityState = "hidden";
  await h.fireDocument("visibilitychange");
  clock.clear(h.made[0].feed);
  h.made[0].state = "inactive";
  h.document.visibilityState = "visible";
  await h.fireDocument("visibilitychange");
  await settle(40);
  assert.match(h.elements.link.textContent, /the recorder stopped while the page was away\. What it captured is kept on this phone: tap Stop & send\./);
  assert.equal(h.elements.link.className, "link", "said in red");
  assert.ok(h.diagnostics.some((d) => d.kind === "back-recorder-stopped"));
  await h.tap();
  await settle(60);
  assert.equal(h.calls.filter((c) => c.url.startsWith("api/takes?")).length, 1);
  assert.equal(h.elements.record.textContent, "Record");
});

test("a page that cannot reach gaia when it opens says so and tries again by itself", async () => {
  const h = harness({ episodesFailures: 1, reload: 30 });
  await settle(10);
  assert.match(h.elements.status.textContent, /^Could not reach gaia: Load failed Trying again in 10 s\.$/);
  await settle(80);
  assert.equal(h.calls.filter((c) => c.url.startsWith("api/episodes")).length, 2);
  assert.equal(h.elements.record.textContent, "Record");
  assert.equal(h.elements.record.disabled, false);
});

// The whole walk of jgwill/Miadi#1197: a phone off its network kept saying that Mia was listening.
for (const how of ["refused", "silent"]) {
  test(`off its network (each request ${how}), the page says it has no connection, and says who listens once it is back`, async () => {
    let cut = "";
    const h = harness({ cut: () => cut, presence: () => ({ state: "listening", takes: [] }) });
    await settle(30);
    assert.match(h.elements.listening.textContent, /is listening/);
    cut = how;
    await settle(14_000);
    if (how === "refused") assert.equal(h.elements.menuState.textContent, "No connection");
    await settle(35_000);
    assert.equal(h.elements.menuState.textContent, "No connection");
    assert.match(h.elements.listening.textContent, /gaia does not answer now\. What you record is kept on this phone/);
    cut = "";
    await settle(11_000);
    assert.match(h.elements.menuState.textContent, /is listening/);
    assert.match(h.elements.listening.textContent, /is listening/);
  });
}

test("one request that fails says nothing: it is asked again 3 s later", async () => {
  let cut = "";
  const h = harness({ cut: () => cut, presence: () => ({ state: "listening", takes: [] }) });
  await settle(30);
  cut = "refused";
  await settle(10_500);
  cut = "";
  assert.match(h.elements.menuState.textContent, /is listening/);
  const asked = h.calls.filter((call) => call.url.startsWith("api/thread")).length;
  await settle(3_000);
  assert.equal(h.calls.filter((call) => call.url.startsWith("api/thread")).length, asked + 1);
  assert.match(h.elements.menuState.textContent, /is listening/);
});

// The whole walk of jgwill/Miadi#1197: a take left for a companion that had crashed, in an account where tide starts nobody.
test("a companion that did not start is said, with the reason, where the page promised that a take starts her", async () => {
  const h = harness({ presence: () => ({ state: "away", seat: false, takeStarts: true, start: { state: "failed", takes: ["260922090000"], detail: "tide is in observer mode." } }) });
  await settle(30);
  assert.match(h.elements.listening.textContent, /Mia's seat did not start: tide is in observer mode\. Your take is kept/);
  assert.doesNotMatch(h.elements.listening.textContent, /A take you record starts/);
});

test("a take from somebody who may not start the companion is promised no start", async () => {
  const h = harness({ presence: () => ({ state: "away", seat: false, takeStarts: false, start: null }) });
  await settle(30);
  assert.match(h.elements.listening.textContent, /A take you record waits here until one starts\.$/);
  assert.equal(h.elements.startSeatRow.hidden, true);
  assert.equal(h.elements.record.disabled, false);
});
