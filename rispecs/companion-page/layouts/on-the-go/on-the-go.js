// The On-the-go mode of a companion's page, played on an invented conversation: its states, what each touch does, and what
// is said aloud. Nothing is recorded and nothing is sent. Each page says in window.ANSWER which places it has and what
// each holds in a state. The rules named here (G1 to G14) are in ../../on-the-go.spec.md.
// The address takes ?state=<one of STATES below>, ?typed=1 (words and a picture wait), ?mute=1 and ?still=1 (the clock stands).
(function () {
  "use strict";
  var D = window.INVENTED, talk = D.conversations[0], NAME = talk.companion, asked = new URLSearchParams(location.search);
  var SETTLE = 1000;   // G4: how long a place that changed takes no touch, in milliseconds
  var WAIT = 5;        // the seconds before a recording leaves, where a page asks for them
  var REMIND = 30;     // G6: a pause is said again after this many seconds
  var BACK = 10;       // how far "Back" goes in an answer
  var still = asked.has("still"), page = document.getElementById("page");

  var icon = function (d, w) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' + (w || 1.9) + '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + "</svg>"; };
  var MIC = '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.500 11.500a6.500 6.500 0 0 0 13 0M12 18v3"/>';
  var SIGN = {
    mic: icon(MIC), stop: icon('<rect x="5.500" y="5.500" width="13" height="13" rx="2" fill="currentColor"/>'), hold: icon('<path d="M8 5v14M16 5v14"/>', 3.6), play: icon('<path d="M7 4.500v15L19.500 12z" fill="currentColor"/>'),
    send: icon('<path d="M12 20V5M5 12l7-7 7 7"/>', 2.6), back: icon('<path d="M4 5v5h5"/><path d="M4.600 10A8 8 0 1 1 4 14"/>', 2.2), start: icon('<path d="M6 5v14" /><path d="M19 5v14L9 12z" fill="currentColor"/>', 2.4),
    nomic: icon(MIC + '<path d="M4 3l16 18"/>', 2.1), whole: icon('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>', 2.1), here: icon('<path d="M5 12.500l4.500 4.500L19 7.500"/>', 2.6), dot: icon('<circle cx="12" cy="12" r="7" fill="currentColor"/>'),
    phone: icon('<rect x="7" y="3" width="10" height="18" rx="2.500"/><path d="M11 18h2"/>'), voice: icon('<path d="M4 10v4M8 7v10M12 4v16M16 7v10M20 10v4"/>', 2.4),
  };
  var mmss = function (s) { return Math.floor(s / 60) + ":" + String(Math.floor(s) % 60).padStart(2, "0"); };
  function h(tag, attrs, inner) { var el = document.createElement(tag); Object.keys(attrs || {}).forEach(function (k) { el.setAttribute(k, attrs[k]); }); if (inner) el.innerHTML = inner; return el; }

  // ---------- what the page knows ----------
  // at: rest | recording | paused | leaving | sending | kept | sent | waiting | arrived | playing | held | nosound
  var S = { at: "rest", why: "", secs: 0, left: 0, network: true, unheard: 0, drawing: false, typed: asked.has("typed"), voice: { at: 0, total: 160 }, first: true };
  var log = window.SAID = [];        // everything said aloud, with the state it was said in, for the test
  var timers = {};
  function later(name, ms, act) { clearTimeout(timers[name]); if (!still) timers[name] = setTimeout(act, ms); }
  function go(at, why) { S.at = at; S.why = why || ""; S.remind = 0; draw(); }

  // ---------- what is said aloud, and by which voice ----------
  // The real page plays sentences made beforehand, in the page's own voice, which is not the companion's (G8). Here the
  // device speaks, in two of its voices when it has two.
  var speech = window.speechSynthesis, voices = [];
  function loadVoices() { voices = speech ? speech.getVoices().filter(function (v) { return /^en/i.test(v.lang); }) : []; }
  if (speech) { loadVoices(); if (speech.addEventListener) speech.addEventListener("voiceschanged", loadVoices); }
  function speak(words, who) {
    if (!speech || still || asked.has("mute")) return;
    var u = new SpeechSynthesisUtterance(words);
    var voice = voices[who === "companion" && voices.length > 1 ? 1 : 0];
    if (voice) u.voice = voice;
    speech.speak(u);
  }
  function quiet() { if (speech) speech.cancel(); }
  function aloud(words) {
    log.push({ words: words, at: S.at });
    if (S.at === "recording") return;                    // G7. The log keeps it, so the test sees the fault.
    quiet();
    speak(words, "page");
  }
  // A short tone, before the recorder starts and after it stopped.
  var sound = null;
  function tone(up) {
    log.push({ tone: up ? "up" : "down", at: S.at });
    var Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio || still || asked.has("mute")) return;
    try {
      sound = sound || new Audio(); if (sound.resume) sound.resume();
      (up ? [440, 660] : [660, 440]).forEach(function (hz, n) { var o = sound.createOscillator(), g = sound.createGain(), t = sound.currentTime + n * .1; o.frequency.value = hz; g.gain.setValueAtTime(.18, t); g.gain.exponentialRampToValueAtTime(.001, t + .1); o.connect(g).connect(sound.destination); o.start(t); o.stop(t + .11); });
    } catch (_) {}
  }

  // ---------- what a touch does ----------
  var answers = D.conversations[0].items[0].steps.map(function (s) { return s.title + ". " + s.say; }).concat(D.next.text.match(/[^.]+\.\s*/g), D.conversations[0].items[3].text.match(/[^.]+\.\s*/g));
  function voiceFrom(at) { S.voice.at = Math.max(0, at); quiet(); answers.slice(Math.floor(S.voice.at / S.voice.total * answers.length)).forEach(function (words) { speak(words, "companion"); }); }
  var ACT = {
    record: function () { quiet(); clearTimeout(timers.play); tone(true); if (S.at === "playing") S.unheard = Math.max(S.unheard, 1); S.secs = 0; go("recording"); },
    hold: function () { go("paused"); tone(false); aloud("Paused."); },
    goOn: function () { quiet(); tone(true); go("recording"); },
    // Where the page waits before it sends, the recording is held and can go on. Nothing is closed until it leaves (G5).
    stop: function () { S.left = WAIT; go("leaving"); tone(false); aloud(S.first ? "Sending. Press the big button to go on instead." : "Sending."); },
    takeBack: function () { ACT.goOn(); },
    send: function () {
      S.first = false;
      if (!S.network) { go("kept"); aloud("No network. Your recording is safe on this phone. It leaves by itself."); later("net", 7000, function () { S.network = true; if (S.at === "kept") ACT.send(); }); return; }
      go("sending"); later("sent", 1400, sent);
    },
    wordsAlone: function () { S.typed = false; go("sending"); later("sent", 900, sent); },
    hear: function () { clearTimeout(timers.play); S.unheard = 0; go("playing"); voiceFrom(S.voice.at); },
    holdVoice: function () { quiet(); go("held"); },
    goOnVoice: function () { go("playing"); voiceFrom(S.voice.at); },
    back: function () { voiceFrom(S.voice.at - BACK); draw(); },
    again: function () { go("playing"); voiceFrom(0); },
  };
  function sent() { S.typed = false; go("sent"); aloud("Sent."); later("waiting", 2600, function () { if (S.at === "sent") { if (S.unheard) tell(); else go("waiting"); } }); later("answer", 9000, arrive); }
  function tell() { go("arrived"); aloud(NAME + " answered" + (S.drawing ? ", with a drawing." : ".")); later("play", 2400, function () { if (S.at === "arrived") ACT.hear(); }); }
  // An answer never speaks over the person: while they hold a recording it waits, and nothing is said (G7). It is told once
  // theirs is sent.
  function arrive() {
    S.unheard = 1; S.drawing = true; S.voice.at = 0;
    if (["rest", "sent", "waiting"].indexOf(S.at) === -1) { draw(); return; }
    tell();
  }

  // ---------- what the strip says, the same on the three pages ----------
  var mic = function () { return S.why === "call" ? "Perhaps a call took it. What you said is kept." : "No voice reaches this phone. What you said is kept."; };
  function now() {
    var waits = S.drawing ? "A drawing waits in the whole page." : "", long = mmss(S.voice.total) + " long. ";
    return {
      rest: { title: "Ready", line: "You speak with " + NAME + ".", sign: "mic" },
      recording: { title: "Recording", time: S.secs, line: S.network ? "" : "No network. Kept on this phone.", tone: "live", sign: "dot" },
      paused: S.why ? { title: S.why === "call" ? "Mic is taken" : "No sound", time: S.secs, line: mic(), tone: "trouble", sign: "nomic" } : { title: "Paused", time: S.secs, line: "Nothing is recorded now.", tone: "gold", sign: "hold" },
      leaving: { title: "Sending in " + Math.ceil(S.left), time: S.secs, line: "You can still go on.", tone: "gold", sign: "send" },
      sending: { title: "Sending", time: S.secs, line: "", tone: "mint", sign: "send" },
      kept: { title: "Kept on this phone", line: "No network. It leaves by itself.", tone: "trouble", sign: "phone" },
      sent: { title: "Sent", line: "It arrived whole.", tone: "mint", sign: "here" },
      waiting: { title: "Sent", line: NAME + " is answering.", tone: "mint", sign: "here" },
      arrived: { title: NAME + " answered", line: waits, tone: "mint", sign: "voice" },
      playing: { title: NAME + " speaks", time: S.voice.at, line: long + waits, tone: "mint", sign: "voice" },
      held: { title: "Voice paused", time: S.voice.at, line: long + waits, tone: "mint", sign: "hold" },
      nosound: { title: "No sound", line: S.typed ? "Your words and 1 picture wait. Send them alone?" : "Nothing was recorded.", tone: "trouble", sign: "nomic" },
    }[S.at];
  }

  // ---------- the page ----------
  var head = h("header", { "class": "head" }, "<div><h1>" + NAME + "</h1><small>Episode " + D.episode.number + "</small></div>");
  var whole = h("button", { type: "button", "class": "whole" }, SIGN.whole.replace("<svg", '<svg width="22" height="22"') + "Whole page");
  head.appendChild(whole);
  var strip = h("div", { "class": "strip", role: "status" });
  var standIn = h("section", { "class": "stand-in", "aria-label": "The whole page" }, "<h2>The whole page</h2><p class=\"goes\"></p><p>Here the person has their page again, with its layout for this screen. It stands at the last answer, and the drawing that came with it is one touch away.</p><p>Whatever was running goes on. This is a stand-in: the page itself is not drawn here.</p><button type=\"button\">On the go</button>");
  page.append(head, strip, standIn);
  whole.addEventListener("click", function () { standIn.classList.add("open"); draw(); });
  standIn.querySelector("button").addEventListener("click", function () { standIn.classList.remove("open"); });

  var places = {}, shown = "";
  function place(k) {
    var el = h("button", { type: "button", "class": "place", "data-place": k }, '<i class="wait"></i><span class="sign"></span><b></b><small></small>');
    el.hidden = true; el.changed = -SETTLE;
    page.insertBefore(el, standIn);
    return places[k] = el;
  }
  // A place that appears, or that now does something else, takes no touch for a second (G4).
  var begun = false;
  function draw() {
    var see = now(), view = window.ANSWER.places(S, NAME, see, mmss);
    page.dataset.at = S.at;
    var words = strip.dataset.words, next = see.title + "|" + see.line;
    strip.className = "strip " + (see.tone || "") + (see.time === undefined ? " short" : "");
    if (words !== next) { strip.dataset.words = next; strip.innerHTML = '<span class="sign">' + SIGN[see.sign].replace("<svg", '<svg width="38" height="38"') + '</span><b></b><time></time><p></p>'; strip.querySelector("b").textContent = see.title; strip.querySelector("p").textContent = see.line; }
    strip.querySelector("p").hidden = !see.line;
    var time = strip.querySelector("time"); time.hidden = see.time === undefined; time.textContent = see.time === undefined ? "" : mmss(see.time);
    strip.hidden = view.strip === false;
    page.dataset.parts = view.places.map(function (p) { return p.k; }).join(" ");
    Object.keys(places).forEach(function (k) { if (!view.places.some(function (p) { return p.k === k; })) places[k].hidden = true; });
    view.places.forEach(function (p) {
      var el = places[p.k] || place(p.k), act = p.act || "";
      if (begun && (el.hidden || el.act !== act)) { el.changed = performance.now(); if (act) settle(el); }
      el.hidden = false; el.act = act;
      el.className = "place " + (p.tone || "") + (act || p.tone ? "" : " off") + (p.small ? "" : " one") + (el.classList.contains("settling") ? " settling" : "") + (el.classList.contains("touched") ? " touched" : "");
      el.setAttribute("aria-disabled", act ? "false" : "true");
      var sign = el.querySelector(".sign"); if (sign.dataset.sign !== p.sign) { sign.dataset.sign = p.sign; sign.innerHTML = SIGN[p.sign]; }
      el.querySelector("b").textContent = p.words; el.querySelector("small").textContent = p.small || ""; el.querySelector("small").hidden = !p.small;
      el.querySelector(".wait").style.width = (p.done || 0) * 100 + "%";
    });
    begun = true;
    standIn.querySelector(".goes").textContent = S.at === "recording" ? "The recording goes on, " + mmss(S.secs) + "." : "";
  }
  function settle(el) { if (still) return; el.classList.add("settling"); setTimeout(function () { el.classList.remove("settling"); }, SETTLE); }

  // ---------- touch ----------
  // One finger, down and up on the same place, however long it stays and however far it slips inside (G3). A place that
  // changed while the finger was on it, or less than a second ago, takes nothing (G4).
  var fingers = 0, down = null, handled = -SETTLE;
  function at(e) { var el = document.elementFromPoint(e.clientX, e.clientY); return el && el.closest ? el.closest(".place") : null; }
  function lift() { if (down) down.el.classList.remove("touched"); down = null; }
  function press(el) { if (!el.act || performance.now() - el.changed < SETTLE) return; ACT[el.act](); }
  page.addEventListener("pointerdown", function (e) {
    fingers += 1;
    if (fingers > 1) { lift(); return; }
    var el = at(e);
    if (el && el.act) { down = { el: el, act: el.act, id: e.pointerId }; el.classList.add("touched"); }
  });
  addEventListener("pointerup", function (e) {
    fingers = Math.max(0, fingers - 1);
    if (!down || down.id !== e.pointerId) return;
    var was = down; lift(); handled = performance.now();
    if (at(e) === was.el && was.el.act === was.act) press(was.el);
  });
  addEventListener("pointercancel", function () { fingers = Math.max(0, fingers - 1); lift(); });
  // A keyboard and a screen reader give a click with no finger before it.
  page.addEventListener("click", function (e) { var el = e.target.closest(".place"); if (el && performance.now() - handled > 700) press(el); });
  page.addEventListener("contextmenu", function (e) { e.preventDefault(); });

  // ---------- the clock ----------
  var last = performance.now();
  setInterval(function () {
    var t = performance.now(), passed = (t - last) / 1000; last = t;
    if (still) return;
    if (S.at === "recording") S.secs += passed;
    if (S.at === "paused") { S.remind = (S.remind || 0) + passed; if (S.remind > REMIND) { S.remind = 0; aloud(S.why ? "The microphone gives no sound." : "Still paused."); } }
    if (S.at === "leaving") { S.left -= passed; if (S.left <= 0) { ACT.send(); return; } }
    if (S.at === "playing") { S.voice.at += passed; if (S.voice.at >= S.voice.total) { S.voice.at = 0; S.drawing = false; go("rest"); return; } }
    if (["recording", "leaving", "playing"].indexOf(S.at) !== -1) draw();
  }, 250);
  // The person put the phone away during the wait: it leaves at once, because a hidden page may not run.
  document.addEventListener("visibilitychange", function () { if (document.visibilityState === "hidden" && S.at === "leaving") ACT.send(); });

  // ---------- a state to begin in ----------
  var STATES = {
    rest: function () {}, recording: function () { S.secs = 42; S.at = "recording"; }, paused: function () { S.secs = 42; S.at = "paused"; }, leaving: function () { S.secs = 42; S.left = 4; S.at = "leaving"; },
    sending: function () { S.secs = 42; S.at = "sending"; }, waiting: function () { S.at = "waiting"; later("answer", 7000, arrive); }, arrived: function () { S.at = "arrived"; S.unheard = 1; S.drawing = true; },
    playing: function () { S.at = "playing"; S.voice.at = 35; S.drawing = true; }, held: function () { S.at = "held"; S.voice.at = 35; S.drawing = true; },
    nosound: function () { S.at = "nosound"; }, words: function () { S.at = "nosound"; S.typed = true; }, silence: function () { S.secs = 42; S.at = "paused"; S.why = "silence"; }, call: function () { S.secs = 42; S.at = "paused"; S.why = "call"; },
    nonetwork: function () { S.secs = 42; S.at = "recording"; S.network = false; }, kept: function () { S.at = "kept"; S.network = false; later("net", 7000, function () { S.network = true; ACT.send(); }); },
  };
  (STATES[asked.get("state")] || STATES.rest)();
  draw();
  window.OTG = S;
  document.documentElement.dataset.ready = "yes";
})();
