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

function element(id) {
  const handlers = {};
  return {
    id, value: "",
    set textContent(v) { this._text = v; if (v === "") { this.appended = []; this.value = ""; } },
    get textContent() { return this._text ?? ""; }, checked: false, disabled: false, hidden: false, innerHTML: "",
    options: [{ textContent: "Episode 900" }], selectedIndex: 0, attributes: {},
    classList: { toggle() {}, add() {}, remove() {} },
    style: {},
    appended: [],
    addEventListener(name, fn) { (handlers[name] ||= []).push(fn); },
    fire(name, event) { return Promise.all((handlers[name] || []).map((fn) => fn(event))); },
    // Like a real <select>: the selected option sets the value, else the first one does.
    appendChild(child) {
      this.appended.push(child);
      if (child.selected || this.appended.length === 1) this.value = child.value;
    },
    removeAttribute(name) { delete this.attributes[name]; },
    setAttribute(name, value) { this.attributes[name] = value; },
    getAttribute(name) { return this.attributes[name] ?? null; },
    set src(value) { this.attributes.src = value; }, get src() { return this.attributes.src; },
    play() { this.played = (this.played || 0) + 1; return Promise.resolve(); },
    pause() { this.pauses = (this.pauses || 0) + 1; },
  };
}

function harness({ search = "?episode=" + EPISODE, micDelay = 0, replyAfterTake = false, replyDelay = 0, replyAnytime = 0, extraReplies = () => [], pollEvery = 0, thread = () => [], takeAnswer = { success: true, take: "260922090000", english: "Heard.", listening: true }, takeStatus = 200, neverStop = false, presence = () => ({ state: "listening" }), links = { success: true, loom: "", room: "" } } = {}) {
  const started = Date.now();
  const recorderPosts = [];
  const ids = ["episode", "filter", "matches", "listening", "record", "timer", "status", "result", "resultHead", "transcript",
    "replyControls", "replyNotice", "thread", "replyAudio", "hearReply", "copyReply", "replyStatus", "autoplay", "ask", "links",
    "startSeatRow", "startSeat"];
  const elements = Object.fromEntries(ids.map((id) => [id, element(id)]));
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
      setTimeout(() => this.ondataavailable?.({ data: { size: 1024 } }), 1);
    }
    stop() {
      this.state = "inactive";
      if (!neverStop) setTimeout(() => this.onstop?.(), 1);
    }
  }

  const episodeList = [{ path: EPISODE, number: 900 }, { path: "2026-06-10-episode-044-teaching-academic-foundations-of-miaco", number: 44 }];
  const fetchStub = async (url, options) => {
    calls.push({ url, options, at: Date.now() });
    if (url.startsWith("api/episodes")) {
      return { json: async () => ({ success: true, defaultEpisode: EPISODE, episodes: episodeList }) };
    }
    if (url.startsWith("api/replies")) {
      const sent = calls.find((c) => c.url.startsWith("api/takes?"));
      const ready = replyAfterTake && sent && Date.now() - sent.at >= replyDelay;
      const found = ready ? [{ id: "r1", take: "260922090000", text: "Heard you.", at: new Date().toISOString(), audio: null }] : [];
      if (!found.length && replyAnytime && Date.now() - started >= replyAnytime) found.push({ id: "r0", take: null, text: "Unasked news.", at: new Date().toISOString(), audio: null });
      if (!found.length) found.push(...extraReplies(Date.now() - started));
      return { json: async () => ({ success: true, listening: true, presence: presence(), replies: found }) };
    }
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
    if (url.startsWith("api/takes/part")) {
      const offset = Number(new URL(url, "http://page").searchParams.get("offset"));
      return { json: async () => ({ success: true, bytes: offset + (options.body?.size ?? 0) }) };
    }
    if (url.startsWith("api/takes")) {
      if (takeStatus !== 200) throw new Error("network down");
      return { status: takeStatus, json: async () => takeAnswer };
    }
    throw new Error(`unexpected fetch ${url}`);
  };

  const context = {
    document: {
      getElementById: (id) => elements[id],
      addEventListener() {},
      visibilityState: "visible",
      body: { appendChild() {}, },
      createElement: () => element("created"),
      createTextNode: (text) => ({ text }),
      execCommand() {},
    },
    window: { addEventListener() {}, innerHeight: 800, scrollBy() {} },
    navigator: {
      mediaDevices: { getUserMedia: () => new Promise((done) => setTimeout(() => done({ getTracks: () => [{ stop() { stoppedTracks.count += 1; } }] }), micDelay)) },
      clipboard: { writeText: async () => {} },
    },
    fetch: fetchStub,
    MediaRecorder: Object.assign(FakeRecorder, { isTypeSupported: () => true }),
    localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) },
    history: { replaceState() {} },
    // Unreferenced, so the page's own 10s reply poll cannot hold the test process open.
    setInterval: (fn, ms) => { const handle = setInterval(fn, ms === 10000 && pollEvery ? pollEvery : ms); handle.unref?.(); return handle; },
    clearInterval: (handle) => clearInterval(handle),
    setTimeout: (fn, ms) => { const handle = setTimeout(fn, ms); handle.unref?.(); return handle; },
    location: { search },
  };
  const run = new Function(...Object.keys(context), SCRIPT);
  run(...Object.values(context));
  return { elements, made, stoppedTracks, calls, diagnostics, recorderPosts, tap: () => elements.record.fire("click") };
}

const settle = (ms = 30) => new Promise((done) => setTimeout(done, ms));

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

test("a failed upload keeps the recording and offers to send it again", async () => {
  const h = harness({ takeStatus: 500 });
  await settle(10);
  h.tap();
  await settle(60);
  h.tap();
  await settle(120);
  assert.equal(h.elements.record.textContent, "Send again");
  assert.match(h.elements.status.textContent, /Your recording is kept/);

  h.calls.length = 0;
  h.elements.record.fire("click");
  await settle(120);
  assert.equal(h.calls.filter((c) => c.url.startsWith("api/takes?")).length, 1, "the same recording is sent again");
  assert.equal(h.made.length, 1, "retrying does not open the microphone again");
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

test("typing 044 lists the episode as a tappable row, and tapping it selects it", async () => {
  const h = harness({ search: "" });
  await settle(30);
  assert.equal(h.elements.episode.value, "");
  h.elements.filter.value = "044";
  await h.elements.filter.fire("input");
  const rows = h.elements.matches.appended;
  assert.equal(rows.length, 1, "the match is shown under the field");
  assert.match(rows[0].textContent, /Episode 44 · teaching/);
  assert.equal(h.elements.matches.hidden, false);

  await rows[0].fire("click");
  await settle(30);
  assert.equal(h.elements.episode.value, "2026-06-10-episode-044-teaching-academic-foundations-of-miaco");
  assert.equal(h.elements.filter.value, "", "the filter clears once an episode is picked");
  assert.equal(h.elements.record.disabled, false, "Record is ready");
});

test("every episode is listed, and the filter finds an old one by number", async () => {
  const h = harness();
  await settle(30);
  assert.equal(h.elements.episode.appended.length, 2, "both episodes are offered, not a capped slice");
  h.elements.filter.value = "44";
  await h.elements.filter.fire("input");
  assert.deepEqual(h.elements.episode.appended.map((o) => o.value), ["2026-06-10-episode-044-teaching-academic-foundations-of-miaco"]);
});

test("a link with no episode chooses none: Ada picks before anything records", async () => {
  const h = harness({ search: "" });
  await settle(30);
  assert.equal(h.elements.episode.value, "", "nothing is preselected");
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
  assert.match(h.elements.replyNotice.textContent, /Mia replied at .*Read it just below\. Her voice waits until you have sent your take/);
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
  assert.match(h.elements.replyNotice.textContent, /Mia replied while you were recording/);
  assert.doesNotMatch(String(h.elements.replyAudio.src || ""), /api\/replies\/r-new/, "the waiting reply is offered, not played");
  assert.equal(h.elements.thread.hidden, false, "the conversation is on the page after the take is sent");
  assert.equal(h.elements.thread.appended.length, 3, "every take and reply is in it");
  const first = h.elements.thread.appended[0].appended[0];
  assert.equal(first.appended[0].textContent, "Mia", "newest first: the reply that waited sits right under the controls");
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
  assert.match(h.elements.replyNotice.textContent, /1 more of her replies wait after this one/);
  h.elements.replyAudio.paused = true;
  h.elements.replyAudio.ended = true;
  await h.elements.replyAudio.fire("ended");
  await settle(10);
  assert.equal(h.elements.replyAudio.getAttribute("src"), "api/replies/r-b/audio", "then the next one");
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
test("a recorder error keeps what it captured, says why, offers Send, and tells gaia", async () => {
  const h = harness();
  await settle(10);
  h.tap();
  await settle(60);
  await h.made[0].onerror({ error: { name: "UnknownError", message: "The operation failed" } });
  await settle(20);
  assert.equal(h.elements.record.textContent, "Send again");
  assert.match(h.elements.status.textContent, /The recorder stopped with an error after 0:00 \(UnknownError: The operation failed\)\. What it captured is kept: tap Send\./);
  const told = h.diagnostics.find((d) => d.kind === "recorder-error");
  assert.ok(told, "gaia is told what the page saw");
  assert.equal(told.name, "UnknownError");
  h.calls.length = 0;
  h.elements.record.fire("click");
  await settle(60);
  const sent = h.calls.filter((c) => c.url.startsWith("api/takes?"));
  assert.equal(sent.length, 1, "the captured audio is sent");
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
  assert.match(thread.url, /&include=marks$/, "the page asks for the marks");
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

test("under the presence line: the episode, its room and its drawings; when nobody listens, the way to ask Mia", async () => {
  let state = "listening";
  const h = harness({ links: LINKS, pollEvery: 20, presence: () => ({ state }) });
  await settle(80);
  assert.equal(h.elements.links.hidden, false);
  const row = h.elements.links.appended;
  assert.equal(row[0].textContent, "Episode 900");
  assert.deepEqual(row.slice(1).map((a) => [a.attributes.href, words(a)]), [
    ["https://miadi.example/chronicle/" + EPISODE, "open the room"],
    ["https://miadi.example/chronicle/" + EPISODE + "#diagrams", "open the drawings"],
  ]);
  assert.equal(h.elements.ask.hidden, true, "a seat is listening: nothing to ask");
  state = "away";
  await settle(80);
  assert.match(h.elements.listening.textContent, /No session is listening/);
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

test("where no seat runs, an unchecked box starts Mia's seat when the take is sent (jgwill/miadi-orchestration-kit#193)", async () => {
  const h = harness({
    presence: () => ({ state: "away", seat: false, start: null }),
    takeAnswer: { success: true, take: "261206230000", english: "Heard.", listening: false, presence: { state: "away", seat: false },
      companion: { state: "starting", takes: ["261206230000"] } },
  });
  await settle(30);
  assert.equal(h.elements.startSeatRow.hidden, false, "the box shows beside the notice");
  assert.equal(h.elements.startSeat.checked, false, "unchecked");
  h.elements.startSeat.checked = true;
  h.tap();
  await settle(60);
  h.tap();
  await settle(150);
  const sent = h.calls.filter((c) => c.url.startsWith("api/takes?"));
  assert.equal(sent.length, 1);
  assert.match(sent[0].url, /&start=1$/);
  assert.match(h.elements.resultHead.appended.map((c) => c.text || c.textContent).join(" "), /Mia's seat is starting in this episode/);
  assert.equal(h.elements.startSeat.checked, false, "the box is unchecked once used");
});

test("where a seat runs or someone listens, the box is hidden and a take carries no start", async () => {
  const h = harness({ presence: () => ({ state: "away", seat: true, start: null }) });
  await settle(30);
  assert.equal(h.elements.startSeatRow.hidden, true);
  h.tap();
  await settle(60);
  h.tap();
  await settle(150);
  assert.doesNotMatch(h.calls.find((c) => c.url.startsWith("api/takes?")).url, /start=1/);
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
