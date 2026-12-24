// The parts of a companion's page, the same in the three layouts: the head, the controls, the words, the drawing and the
// list. A layout only places them (see its own style). Nothing is recorded and nothing is sent: the answers are written
// in conversation.js. The address takes ?open=drawing|list|none, ?state=recording|playing|reading|typing and ?talk=<id>.
(function () {
  "use strict";
  var D = window.INVENTED, layout = document.body.dataset.layout, asked = new URLSearchParams(location.search);
  var icon = function (d, size, w) { return '<svg width="' + (size || 20) + '" height="' + (size || 20) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' + (w || 2) + '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + "</svg>"; };
  var I = {
    menu: icon('<path d="M4 7h16M4 12h16M4 17h16"/>', 24), cross: icon('<path d="M6 6l12 12M18 6 6 18"/>', 22), back: icon('<path d="M15 5l-7 7 7 7"/>', 24, 2.4),
    play: icon('<path d="M7 4.5v15L19.5 12z" fill="currentColor"/>', 20), hold: icon('<path d="M8 5v14M16 5v14"/>', 20, 3.4), copy: icon('<rect x="9" y="9" width="11" height="11" rx="2.5"/><path d="M5 15V6.500A1.500 1.500 0 0 1 6.500 5H15"/>', 20),
    plus: icon('<path d="M12 5v14M5 12h14"/>', 22), mic: icon('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.500 11.500a6.500 6.500 0 0 0 13 0M12 18v3"/>', 24), stop: icon('<rect x="6.500" y="6.500" width="11" height="11" rx="1.500" fill="currentColor"/>', 22),
    pin: icon('<path d="M12 21s-6.500-5.800-6.500-11.200a6.500 6.500 0 0 1 13 0C18.500 15.200 12 21 12 21z"/><circle cx="12" cy="9.800" r="2.300"/>', 16), draw: icon('<rect x="3.500" y="4" width="7" height="5" rx="1.200"/><rect x="13.500" y="15" width="7" height="5" rx="1.200"/><path d="M7 9v5.500a3 3 0 0 0 3 3h3.500"/>', 18),
    out: icon('<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>', 18), thumb: icon('<path d="M7.500 10.500v9h-3v-9zM7.500 10.500 11 4a2 2 0 0 1 2.500 2.200l-.6 3.300h5.400a2 2 0 0 1 2 2.400L19 18.100a2 2 0 0 1-2 1.400H7.500"/>', 18, 1.8), here: icon('<path d="M5 12.500l4.500 4.500L19 7.500"/>', 18, 2.2),
    less: icon('<path d="M5 12h14"/>', 20), fit: icon('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>', 18), circle: icon('<circle cx="12" cy="12" r="8"/>', 18),
  };
  function h(tag, attrs, kids) {
    var el = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === "on") el.addEventListener("click", attrs.on); else if (k === "html") el.innerHTML = attrs.html; else if (attrs[k] !== null && attrs[k] !== undefined && attrs[k] !== false) el.setAttribute(k, attrs[k] === true ? "" : attrs[k]);
    });
    [].concat(kids || []).forEach(function (kid) { if (kid) el.appendChild(typeof kid === "string" ? document.createTextNode(kid) : kid); });
    return el;
  }
  var sign = function (name) { return h("i", { "class": "ic", html: I[name] }); };
  var btn = function (cls, label, name, on, words) { return h("button", { type: "button", "class": cls, "aria-label": label, title: label, on: on }, [sign(name), words ? h("span", {}, words) : null]); };
  var mmss = function (s) { return Math.floor(s / 60) + ":" + String(Math.floor(s) % 60).padStart(2, "0"); };

  var talk = D.conversations.filter(function (c) { return c.id === asked.get("talk"); })[0] || D.conversations[0];
  var S = { mode: "idle", secs: 0, playing: null, drawing: "", point: "", shown: "", zoom: 1, menu: false, newer: false, tab: "words" };
  var words, controls, drawing, list, head, page = document.getElementById("page");

  // ---------- the words ----------
  function reply(item) { return item && item.kind === "reply" ? item : null; }
  function newest() { return talk.items.filter(reply)[0]; }
  function lasts(item) { return item.steps ? item.steps.length * 7 : Math.max(8, Math.round(item.text.length / 15)); }
  function card(c) { return h("button", { type: "button", "class": "card", on: function () { openDrawing(c.drawing); } }, [sign("draw"), h("span", {}, c.label)]); }
  function entry(item) {
    var mine = item.kind !== "reply";
    var el = h("article", { "class": "entry " + item.kind, "data-id": item.id });
    if (item.kind === "mark") {
      el.appendChild(h("header", {}, [h("span", { "class": "who" }, [sign("pin"), h("strong", {}, "You"), " marked " + item.on + " on " + D.drawings[item.drawing].title]), h("time", {}, item.at)]));
      el.appendChild(h("p", {}, item.text));
      el.appendChild(h("blockquote", {}, [h("strong", {}, talk.companion), " " + item.answer]));
      el.appendChild(h("footer", {}, [h("button", { type: "button", "class": "card", on: function () { openDrawing(item.drawing); point(item.on); } }, [sign("draw"), h("span", {}, "See it on the drawing")]), h("span", { "class": "quiet" }, item.state)]));
      return el;
    }
    el.appendChild(h("header", {}, [h("span", { "class": "who" }, [h("strong", {}, mine ? "You" : talk.companion), " " + item.at]),
      mine ? null : btn("small thumb", "This reply worked", "thumb", function (e) { e.currentTarget.classList.toggle("on"); }),
      mine ? null : btn("small thumb down", "This reply missed", "thumb", function (e) { e.currentTarget.classList.toggle("on"); }),
      mine ? null : btn("small hear", "Hear this reply", "play", function () { play(item); })]));
    if (item.steps) el.appendChild(h("ol", { "class": "steps" }, item.steps.map(function (step, n) {
      return h("li", { on: function () { if (S.drawing || layout === "drawing") { openDrawing(item.card.drawing, true); point(step.on); } } }, [h("b", {}, String(n + 1)), h("div", {}, [h("strong", {}, step.title), h("p", {}, step.say)])]);
    })));
    else item.text.split("\n\n").forEach(function (p) { el.appendChild(h("p", {}, p)); });
    if (item.typed) el.appendChild(h("p", { "class": "typed" }, [h("small", {}, "Typed with it"), item.typed]));
    if (item.pictures) el.appendChild(h("div", { "class": "pictures" }, item.pictures.map(function (src, n) { return h("img", { src: src, alt: "Picture " + (n + 1) }); })));
    if (item.card) el.appendChild(h("footer", {}, [card(item.card)]));
    return el;
  }
  function drawWords() {
    var inner = words.querySelector(".column");
    inner.textContent = "";
    talk.items.forEach(function (item) { inner.appendChild(entry(item)); });
    markHeard();
  }
  function markHeard() {
    var p = S.playing;
    page.querySelectorAll(".entry.reply").forEach(function (el) { el.classList.toggle("heard", !!p && el.dataset.id === p.item.id); });
    page.querySelectorAll(".steps li").forEach(function (li) {
      var on = !!p && !!p.item.steps && li.closest(".entry").dataset.id === p.item.id && Array.prototype.indexOf.call(li.parentNode.children, li) === p.step;
      li.classList.toggle("here", on);
    });
  }

  // ---------- her voice ----------
  function play(item) {
    if (S.mode === "recording" || S.mode === "paused") { say("Send your take first. Then you hear " + talk.companion + "."); return; }
    if (S.playing && S.playing.item === item) { S.playing.held = !S.playing.held; drawControls(); return; }
    S.playing = { item: item, at: 0, step: -1, held: false };
    say("");
    stepOn();
  }
  function stepOn() {
    var p = S.playing;
    if (!p) return;
    if (p.item.steps) {
      var n = Math.min(p.item.steps.length - 1, Math.floor(p.at / 7));
      if (n !== p.step) {
        p.step = n;
        if (S.drawing === (p.item.card || {}).drawing) { S.shown = p.item.steps[n].on; drawDrawing(); }
      }
    }
    markHeard();
    drawControls();
  }

  // ---------- the controls ----------
  function say(text, urgent) { S.says = text; S.urgent = !!urgent; drawControls(); }
  function standing() {
    if (S.says) return S.says;
    if (S.mode === "paused") return "Paused. Nothing is recorded until you resume.";
    if (S.point && S.drawing && S.mode !== "idle") return "Recording for Episode 905. It goes with " + S.point + ", where you point.";
    if (S.mode === "recording") return "Recording for Episode 905, " + talk.companion + ".";
    if (S.mode === "sending") return "Sending, then transcribing on gaia…";
    if (S.mode === "waiting") return talk.companion + " is answering… " + mmss(S.waited || 0);
    if (S.point && S.drawing) return "Your next take goes with " + S.point + ", on this drawing.";
    return talk.there === "on" ? talk.companion + " is listening in this conversation." : talk.there === "busy" ? talk.now + "." : "Nobody is listening here. A take you record starts " + talk.companion + "'s companion seat.";
  }
  function record() {
    if (S.mode === "idle" || S.mode === "waiting") { S.playing = null; S.mode = "recording"; S.secs = 0; say(""); markHeard(); return; }
    if (S.mode === "recording" || S.mode === "paused") {
      S.mode = "sending"; say("");
      setTimeout(function () {
        talk.items.unshift({ kind: "take", id: "take" + Date.now(), at: "10:11", text: "So if the thaw is only a door, nobody lives in it. But I stood in it this morning, and I would like to know what grows there." });
        S.mode = "waiting"; S.waited = 0; say(""); arrived();
        setTimeout(function () {
          if (S.mode !== "waiting") return;
          S.mode = "idle";
          var next = Object.assign({ id: "n" + Date.now() }, D.next);
          talk.items.unshift(next); arrived(); play(next);
        }, 5000);
      }, 1200);
    }
  }
  // What arrives never moves the words being read: they stay, and a button says that something is there.
  function arrived() {
    var reading = words.scrollTop > 40, before = words.scrollHeight;
    drawWords();
    if (reading) { words.scrollTop += words.scrollHeight - before; S.newer = true; }
    newer();
  }
  function newer() { page.querySelector(".newer").hidden = !S.newer; }
  function drawControls() {
    if (!controls) return;
    var live = S.mode === "recording" || S.mode === "paused", p = S.playing, last = p ? p.item : newest();
    controls.classList.toggle("live", live);
    controls.classList.toggle("adding", !!S.adding);
    var rec = controls.querySelector(".record");
    rec.className = "record" + (live ? " live" : "");
    rec.disabled = S.mode === "sending";
    rec.innerHTML = live ? I.stop + "<span>Stop &amp; send</span><time>" + mmss(S.secs) + "</time>" : I.mic + "<span>" + (S.mode === "sending" ? "Sending…" : "Record") + "</span>";
    var said = controls.querySelector(".says");
    said.textContent = standing();
    said.classList.toggle("urgent", !!S.urgent);
    controls.querySelector(".pause").hidden = !live;
    controls.querySelector(".pause").innerHTML = '<i class="ic">' + (S.mode === "paused" ? I.play : I.hold) + "</i>";
    controls.querySelector(".pause").setAttribute("aria-label", S.mode === "paused" ? "Resume" : "Pause");
    var voice = controls.querySelector(".voice");
    voice.hidden = !last;
    if (!last) return;
    var total = lasts(last), at = p ? p.at : 0, playing = !!p && !p.held;
    voice.querySelector(".hear").innerHTML = '<i class="ic">' + (playing ? I.hold : I.play) + "</i>";
    voice.querySelector(".hear").setAttribute("aria-label", (playing ? "Stop " : "Hear ") + talk.companion);
    voice.querySelector(".hear").disabled = live;
    voice.querySelector("b").textContent = playing ? talk.companion + (last.steps ? ", " + last.steps[Math.max(0, p.step)].title : "") : "Hear " + talk.companion;
    voice.querySelector("small").textContent = p ? mmss(at) + " of " + mmss(total) : last.at + " · " + mmss(total);
    voice.querySelector(".bar i").style.width = Math.round(at / total * 100) + "%";
  }

  // ---------- the drawing ----------
  function openDrawing(id, quiet) {
    if (S.drawing !== id) S.point = S.shown = "";
    S.drawing = id; S.zoom = 1; S.tab = "drawing";
    page.dataset.drawing = id ? "open" : "";
    page.dataset.tab = S.tab;
    drawDrawing(); drawTabs(); drawControls();
    if (!quiet) openMenu(false);
  }
  function closeDrawing() { S.drawing = ""; S.point = S.shown = ""; S.tab = "words"; page.dataset.drawing = ""; page.dataset.tab = "words"; drawDrawing(); drawTabs(); drawControls(); }
  function point(name) { S.point = S.point === name ? "" : name; drawDrawing(); drawControls(); }
  // What her voice is on, and what the person points at: the first is lit while she speaks, the second goes with the take.
  function lit() { return (S.playing && S.shown) || S.point || S.shown; }
  function drawTabs() {
    var tabs = page.querySelector(".tabs");
    tabs.textContent = "";
    function to(tab, words, act) { return h("button", { type: "button", "aria-pressed": S.tab === tab || (S.tab === "drawing" && S.drawing === tab) ? "true" : "false", on: act }, words); }
    tabs.appendChild(to("words", "Words", function () { S.tab = page.dataset.tab = "words"; drawTabs(); }));
    Object.keys(D.drawings).forEach(function (id) { tabs.appendChild(to(id, D.drawings[id].title, function () { openDrawing(id); })); });
    tabs.appendChild(btn("small close", "Close the drawing", "cross", closeDrawing));
  }
  function drawDrawing() {
    drawing.textContent = "";
    var d = D.drawings[S.drawing];
    if (!d) return;
    var marks = {};
    D.conversations.forEach(function (c) { c.items.forEach(function (i) { if (i.kind === "mark" && i.drawing === S.drawing) marks[i.on] = i; }); });
    drawing.appendChild(h("header", {}, [
      btn("small back", "Back to the words", "back", closeDrawing),
      h("div", { "class": "pick" }, Object.keys(D.drawings).map(function (id) { return h("button", { type: "button", "aria-pressed": id === S.drawing ? "true" : "false", on: function () { openDrawing(id); } }, D.drawings[id].title); })),
      btn("small", "Open on the loom, in a new tab", "out", function () { say("On the real page this opens the drawing on the loom."); }),
      btn("small close", "Close the drawing", "cross", closeDrawing)]));
    var svg = '<svg viewBox="0 0 ' + d.w + " " + d.h + '" style="width:' + S.zoom * 100 + "%;height:" + S.zoom * 100 + '%" role="group" aria-label="' + d.title + '"><defs><marker id="tip" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto"><path d="M1 1l8 4-8 4" fill="none" stroke="#7d9c8e" stroke-width="1.600"/></marker></defs>'
      + d.ways.map(function (w) { return '<path class="way" d="' + w[0] + '" marker-end="url(#tip)"/><text class="said" x="' + w[2] + '" y="' + w[3] + '" text-anchor="' + (w[4] || "middle") + '">' + w[1] + "</text>"; }).join("")
      + d.boxes.map(function (b) {
        var rows = b[3] || [], tall = rows.length ? 48 + rows.length * 28 : 64, on = lit() === b[0];
        return '<g class="box' + (on ? " on" : "") + '" data-name="' + b[0] + '" tabindex="0" role="button" aria-pressed="' + on + '" aria-label="' + b[0] + (marks[b[0]] ? ", marked" : "") + '"><rect x="' + b[1] + '" y="' + b[2] + '" width="150" height="' + tall + '" rx="14"/><text class="name" x="' + (b[1] + 75) + '" y="' + (b[2] + (rows.length ? 31 : 39)) + '">' + b[0] + "</text>"
          + rows.map(function (r, n) { return '<text class="row" x="' + (b[1] + 16) + '" y="' + (b[2] + 62 + n * 28) + '">' + r + "</text>"; }).join("")
          + (marks[b[0]] ? '<g class="pin"><circle cx="' + (b[1] + 146) + '" cy="' + (b[2] + 5) + '" r="12"/><text x="' + (b[1] + 146) + '" y="' + (b[2] + 10) + '">1</text></g>' : "") + "</g>";
      }).join("") + "</svg>";
    var board = h("div", { "class": "board", html: svg });
    board.addEventListener("click", function (e) { var g = e.target.closest(".box"); if (g) point(g.dataset.name); });
    board.addEventListener("keydown", function (e) { var g = e.target.closest(".box"); if (g && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); point(g.dataset.name); } });
    drawing.appendChild(board);
    var at = lit(), m = marks[at];
    drawing.appendChild(h("footer", {}, [
      h("div", { "class": "about" }, at ? [h("strong", {}, at), " " + d.says[at], m ? h("p", {}, [sign("pin"), "You: " + m.text + " ", h("em", {}, talk.companion + ": " + m.answer)]) : null] : ["Touch a box to point at it. What you say next goes with it."]),
      h("div", { "class": "zoom" }, [btn("small", "Smaller", "less", function () { zoom(-.4); }), btn("small", "See it whole", "fit", function () { S.zoom = 1; drawDrawing(); }), btn("small", "Larger", "plus", function () { zoom(.4); })])]));
    var on = board.querySelector(".box.on");
    if (on && S.zoom > 1) on.scrollIntoView({ block: "center", inline: "center" });
  }
  function zoom(by) { S.zoom = Math.min(3, Math.max(1, S.zoom + by)); drawDrawing(); }

  // ---------- the list of conversations ----------
  function openMenu(open) { S.menu = open; page.dataset.menu = open ? "open" : ""; head.querySelector(".menu").innerHTML = '<i class="ic">' + (open ? I.cross : I.menu) + "</i>"; head.querySelector(".menu").setAttribute("aria-expanded", String(open)); }
  function enter(id) {
    if (S.mode === "recording" || S.mode === "paused" || S.mode === "sending") { say("This recording stays in its conversation. Send it first."); return; }
    talk = D.conversations.filter(function (c) { return c.id === id; })[0];
    S.playing = null; S.newer = false; S.says = ""; S.mode = "idle";
    page.dataset.screen = "talk";
    page.dataset.companion = talk.companion.toLowerCase();
    if (layout === "drawing" && talk.drawing && wide()) openDrawing(talk.drawing, true); else closeDrawing();
    openMenu(false); drawHead(); drawList(); drawWords(); drawControls(); newer();
    words.scrollTop = 0;
  }
  function wide() { return page.getBoundingClientRect().width >= 700; }
  function row(there, title, under, act, on) { return h("button", { type: "button", "class": "row" + (on ? " on" : ""), "aria-current": on ? "true" : null, on: act }, [there ? h("i", { "class": "there " + there }) : null, h("span", {}, [h("b", {}, title), h("small", {}, under)]), on ? sign("here") : null]); }
  function drawList() {
    list.textContent = "";
    var field = h("input", { type: "search", placeholder: "Number or name", "aria-label": "Find an episode or a composition", autocomplete: "off" });
    var found = h("div", { "class": "found" });
    function fill() {
      var typed = field.value.trim().toLowerCase();
      found.textContent = "";
      if (!typed) {
        found.appendChild(h("h2", {}, "Episode " + D.episode.number + ", " + D.episode.name));
        D.conversations.forEach(function (c) { found.appendChild(row(c.there, c.title, [c.now, c.circle, c.since].filter(Boolean).join(" · "), function () { enter(c.id); }, c === talk)); });
        found.appendChild(h("div", { "class": "ways" }, [btn("way", "Open the talking circle", "circle", function () { say("On the real page this opens the circle on Miadi."); openMenu(false); }, "Circle"), btn("way", "Open the room", "out", function () { say("On the real page this opens the room on Miadi."); openMenu(false); }, "Room"), btn("way", "Open the drawings", "draw", function () { openDrawing(talk.drawing || "rests"); }, "Drawings")]));
        found.appendChild(h("h2", {}, "Other episodes"));
      }
      D.elsewhere.filter(function (e) { return !typed || String(e.number).indexOf(typed) === 0 || e.name.toLowerCase().indexOf(typed) !== -1; }).forEach(function (e) {
        found.appendChild(row("", "Episode " + e.number, e.name, function () { say("Only Episode 905 is written in this drawing of the page."); openMenu(false); page.dataset.screen = "talk"; }));
        if (e.talk) { var one = row(e.talk.there, e.talk.title, e.talk.now, function () { say("Only Episode 905 is written in this drawing of the page."); openMenu(false); page.dataset.screen = "talk"; }); one.classList.add("inside"); found.appendChild(one); }
      });
      if (!found.firstChild) found.appendChild(h("p", { "class": "quiet" }, "No episode matches " + field.value.trim() + "."));
    }
    field.addEventListener("input", fill);
    list.appendChild(h("div", { "class": "find" }, [field]));
    list.appendChild(found);
    fill();
  }
  function drawHead() {
    head.querySelector("h1").textContent = "Episode " + D.episode.number;
    head.querySelector(".note").textContent = (talk.circle ? talk.circle + " · " : "") + talk.title;
    head.querySelector(".state").textContent = talk.now;
    head.querySelector(".there").className = "there " + talk.there;
  }

  // ---------- the page ----------
  head = h("header", { "class": "head" }, [
    btn("small back", "All conversations", "back", function () { page.dataset.screen = "list"; }),
    btn("small menu", "Episode and conversations", "menu", function () { openMenu(!S.menu); }),
    h("div", { "class": "where" }, [h("div", {}, [h("h1", {}, ""), h("span", { "class": "now" }, [h("i", { "class": "there" }), h("span", { "class": "state" })])]), h("div", { "class": "note" })])]);
  controls = h("section", { "class": "controls", "aria-label": "Record and listen" }, [
    h("button", { type: "button", "class": "record", on: record }),
    h("div", { "class": "beside" }, [btn("small add", "Add words or pictures", "plus", function () { S.adding = !S.adding; drawControls(); if (S.adding) controls.querySelector("textarea").focus(); }), h("p", { "class": "says", role: "status" }), btn("small pause", "Pause", "hold", function () { S.mode = S.mode === "paused" ? "recording" : "paused"; drawControls(); })]),
    h("div", { "class": "adding-box" }, [h("textarea", { rows: "2", placeholder: "Words that go with your take", "aria-label": "Words that go with your take" })]),
    h("div", { "class": "voice" }, [btn("hear", "Hear her", "play", function () { play(S.playing ? S.playing.item : newest()); }), h("div", { "class": "what" }, [h("b", {}, ""), h("small", {}, ""), h("span", { "class": "bar" }, [h("i", {})])]),
      btn("small copy", "Copy these words", "copy", function (e) { var b = e.currentTarget; b.classList.add("on"); setTimeout(function () { b.classList.remove("on"); }, 1200); })])]);
  words = h("section", { "class": "words", "aria-label": "Conversation", tabindex: "-1" }, [h("div", { "class": "column" })]);
  words.addEventListener("scroll", function () { if (words.scrollTop < 40 && S.newer) { S.newer = false; newer(); } }, { passive: true });
  drawing = h("section", { "class": "drawing", "aria-label": "Drawing" });
  list = h("nav", { "class": "list", "aria-label": "Conversations" });
  var tabs = h("div", { "class": "tabs", role: "group", "aria-label": "What stands under the controls" });
  [h("div", { "class": "shade", on: function () { openMenu(false); } }), head, list, controls, tabs, words, drawing,
    h("button", { type: "button", "class": "newer", hidden: true, on: function () { S.newer = false; newer(); words.scrollTo({ top: 0, behavior: "smooth" }); } }, "↑ New message")].forEach(function (part) { page.appendChild(part); });

  setInterval(function () {
    if (S.mode === "recording") { S.secs += .5; drawControls(); }
    if (S.mode === "waiting") { S.waited += .5; drawControls(); }
    if (S.playing && !S.playing.held) {
      S.playing.at += .5;
      if (S.playing.at >= lasts(S.playing.item)) { S.playing = null; markHeard(); drawControls(); } else stepOn();
    }
  }, 500);
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") openMenu(false); });

  enter(talk.id);
  // A state to look at, for the pictures.
  var open = asked.get("open"), state = asked.get("state");
  if (open === "drawing") openDrawing(talk.drawing || "rests");
  if (open === "none") closeDrawing();
  if (open === "list") { page.dataset.screen = "list"; openMenu(true); }
  if (state === "recording") { record(); S.secs = 42; if (S.drawing) point("Thaw"); drawControls(); }
  if (state === "playing") { play(newest()); S.playing.at = 8; stepOn(); }
  if (state === "reading") { words.scrollTop = 620; S.newer = true; newer(); }
  if (state === "typing") { S.adding = true; drawControls(); }
  document.documentElement.dataset.ready = "yes";
})();
