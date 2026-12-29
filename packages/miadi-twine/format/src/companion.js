/* Miadi Companion: our part. It runs while the page is read, before Chapbook's module starts. */
(() => {
  "use strict";
  const WORDS = __WORDS__;
  __DECISION__
  const storyData = document.querySelector("tw-storydata");
  if (!storyData) return;

  // A browser drops the fade between two pages when it is late, or when another page is asked for meanwhile. The next page
  // is there, so that is no error. A fault in the page itself still refuses the fade's other promises, and is shown.
  const fade = Document.prototype.startViewTransition;
  if (fade) Document.prototype.startViewTransition = function (...a) { const one = fade.apply(this, a); one.ready.catch(() => {}); return one; };

  // Chapbook evaluates the story's own script even when it is empty, which the policy of a companion's frame refuses.
  for (const own of storyData.querySelectorAll('[role="script"], [role="stylesheet"]')) if (!own.textContent.trim()) own.remove();

  // The engine keeps the reader's place at each page, and covers the page with an error when the browser refuses the write,
  // as it does when its storage is full. The book goes on, and the place kept stays the last one that could be written.
  const write = Storage.prototype.setItem;
  Storage.prototype.setItem = function (key, value) { try { write.call(this, key, value); } catch (e) { if (!String(key).startsWith("chapbook-")) throw e; } };

  // A newer book at the same address may have no page of the name where the reader stopped, and the engine stops there. The
  // book then opens on its first page, and the pages that are still there stay read. A place that cannot be read is dropped.
  const pages = [...storyData.querySelectorAll("tw-passagedata")], named = (attribute, value) => pages.find((p) => p.getAttribute(attribute) === value);
  const place = `chapbook-${storyData.getAttribute("name")}-${storyData.getAttribute("ifid")}`;
  try {
    const state = JSON.parse(localStorage.getItem(place)), trail = state?.trail;
    if (trail && !trail.every((name) => named("name", name))) {
      const still = trail.filter((name) => named("name", name));
      if (!named("name", trail[trail.length - 1])) still.push(named("pid", storyData.getAttribute("startnode")).getAttribute("name"));
      localStorage.removeItem(place);
      localStorage.setItem(place, JSON.stringify({ ...state, trail: still }));
    }
  } catch { try { localStorage.removeItem(place); } catch { /* the storage is closed: nothing was kept */ } }

  let data = null;
  for (const passage of pages) {
    if (passage.getAttribute("name") !== "companion-data") continue;
    try { data = JSON.parse(passage.textContent); } catch { console.warn("companion-data is not JSON, so the inserts draw nothing."); }
  }
  const by = (list) => new Map((list || []).map((item) => [item.id, item]));
  const passages = by(data?.passages), concepts = by(data?.concepts), phrases = by(data?.phrases), sources = by(data?.sources);
  const windows = data?.windows || [];
  const words = (WORDS[(data?.language || "en").slice(0, 2)] || WORDS.en).book;
  if (data?.language) document.documentElement.lang = data.language;

  // Every character that HTML, Chapbook or Markdown could read as code is written as a reference.
  const safe = (text) => String(text).replace(/[^\p{L}\p{N} ,.;:!?%()/'’“”«»…–—-]/gu, (c) => `&#${c.codePointAt(0)};`);
  const say = (key, values = {}) => words[key].replace(/\{(\w+)\}/g, (_, name) => values[name]);
  const clock = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
  const icon = (paths) => `<svg class="miadi-i" viewBox="0 0 24 24" aria-hidden="true">${paths}</svg>`;
  const ICONS = {
    film: icon('<path d="M6 4l14 8-14 8z"/>'),
    out: icon('<path d="M7 17L17 7M8 7h9v9"/>'),
    ask: icon('<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.4 2.3c-.6.3-.9.8-.9 1.7M12 17h.01"/>'),
    list: icon('<path d="M4 6h16M4 12h16M4 18h10"/>'),
    done: icon('<path d="M5 12l5 5L20 7"/>'),
    keep: icon('<path d="M6 4h12v16l-6-4-6 4z"/>'),
    back: icon('<path d="M9 7l-5 5 5 5M4 12h11a5 5 0 0 1 0 10"/>'),
    again: icon('<path d="M4 12a8 8 0 1 0 3-6.2M4 4v5h5"/>'),
  };

  /** The last scene goes on to the film's end, which may come a little after its own. */
  const windowAt = (seconds) => windows.find((w, i) => w.start_s <= seconds && (seconds < w.end_s || i === windows.length - 1));
  /** The film's page takes whole seconds. The one chosen lies in the scene and not after its first word. */
  const wholeSecond = (from, said) => (Math.floor(said) >= from ? Math.floor(said) : Math.ceil(from) <= said ? Math.ceil(from) : Math.floor(said));
  const firstPhrase = (passage) =>
    (concepts.get(passage?.concept)?.cues || []).map((id) => phrases.get(id)).filter(Boolean).sort((a, b) => a.start_s - b.start_s)[0];
  const secondOfPassage = (passage) => {
    const phrase = firstPhrase(passage);
    return phrase && wholeSecond(windowAt(phrase.start_s)?.start_s ?? 0, phrase.start_s);
  };
  const secondOfWindow = (w) => {
    const said = (data.phrases || []).filter((p) => p.start_s >= w.start_s && p.start_s < w.end_s).map((p) => p.start_s);
    return Math.ceil(w.start_s) <= Math.min(...said, w.end_s) ? Math.ceil(w.start_s) : Math.floor(w.start_s);
  };
  const filmAddress = /^https:\/\//.test(data?.film?.media_ref || "") ? data.film.media_ref.replace(/#.*$/, "") : null;
  const filmLink = (second, passageId, className, text) =>
    `<a class="${className}" data-miadi-film="${second}" data-miadi-from="${safe(passageId)}" href="${safe(`${filmAddress}#t=${second}`)}" target="_blank" rel="noopener">${ICONS.film}<span>${text}</span></a>`;
  const label = (passage) => safe(concepts.get(passage.concept)?.label ?? passage.id);
  const passageLink = (id) => `<passage-link class="link" to="${safe(id)}">${label(passages.get(id))}</passage-link>`;
  const trail = () => window.engine.state.get("trail") || [];
  const current = () => trail()[trail().length - 1];

  // A decision table on a page. What the reader chose is kept while the book is open, and nothing is sent.
  const choices = new Map();
  let rulesOpen = false;
  const chosen = (id) => choices.get(id) ?? passages.get(id).decision.facts.map((fact) => fact.on_the_day);
  const outcome = (decision, name) => decision.outcomes.find((one) => one.name === name)?.label ?? name;
  /** Draws the table again, and leaves the reader on the choice or the button they touched. */
  const redraw = (box, focus) => {
    const id = box.dataset.miadiDecision, page = document.createElement("template");
    rulesOpen = box.querySelector("details").open;
    page.innerHTML = draw.decision(id);
    const fresh = page.content.firstElementChild;
    box.replaceWith(fresh);
    fresh.querySelector(focus)?.focus({ preventScroll: true });
  };
  document.addEventListener("change", ({ target }) => {
    const box = target.closest?.("[data-miadi-decision]");
    if (!box || !target.dataset.miadiFact) return;
    const now = [...chosen(box.dataset.miadiDecision)];
    now[Number(target.dataset.miadiFact)] = Number(target.value);
    choices.set(box.dataset.miadiDecision, now);
    redraw(box, `[data-miadi-fact="${target.dataset.miadiFact}"][value="${target.value}"]`);
  });

  const draw = {
    label() {
      const passage = passages.get(current());
      return `<h1 class="miadi-label">${passage ? label(passage) : safe(current() ?? "")}</h1>`;
    },
    film(id) {
      const passage = passages.get(id), second = secondOfPassage(passage);
      if (second === undefined) return "";
      if (!filmAddress) return `<p class="miadi-alone miadi-quiet">${say("no_film", { time: clock(second) })}</p>`;
      const opened = window.engine.state.get("miadi.film");
      const back = opened?.passage === id ? say("back", { time: clock(opened.second) }) : "";
      return `<div class="miadi-alone miadi-open">${filmLink(second, id, "miadi-film", say("open_film", { time: clock(second) }))}<small>${say("another_tab")}</small><p class="miadi-back" role="status">${back}</p></div>`;
    },
    reading(id) {
      const passage = passages.get(id), claim = passage?.claim, lines = [];
      const reading = (name, r) =>
        `<li class="miadi-r-${r.status}"><b>${say(name)}</b> <span>${say(r.status)}</span> <small>${safe(sources.get(r.source)?.title ?? "")}, ${say("read_on", { date: safe(r.read_at) })}</small></li>`;
      if (claim) lines.push(reading("said", claim.said), claim.now ? reading("now", claim.now) : `<li class="miadi-r-none"><b>${say("now")}</b> <span>${say("nobody")}</span></li>`);
      const question = passage?.next_inquiry ? `<p class="miadi-question">${ICONS.ask}<span><b>${say("question")}</b> ${safe(passage.next_inquiry)}</span></p>` : "";
      return (lines.length ? `<ul class="miadi-readings">${lines.join("")}</ul>` : "") + question;
    },
    decision(id) {
      const decision = passages.get(id)?.decision;
      if (!decision) return "";
      const now = chosen(id), day = decision.facts.map((fact) => fact.on_the_day), answer = decide(decision, now);
      const fact = (one, i) => `<fieldset><legend>${safe(one.label)}</legend>${one.choices.map((choice, n) => `<label><input type="radio" name="${safe(`${id}-${one.name}`)}" data-miadi-fact="${i}" value="${n}"${now[i] === n ? " checked" : ""}><span>${safe(choice.label)}</span></label>`).join("")}${one.said ? `<small>${safe(one.said)}</small>` : ""}</fieldset>`;
      const rule = (one, i) => {
        const state = i < answer.rule ? "passed" : i === answer.rule ? "answers" : "later";
        return `<li class="miadi-rule-${state}"><span>${safe(one.when)}</span> <b>${safe(outcome(decision, one.then))}</b><small>${say(`rule_${state}`)}</small></li>`;
      };
      const same = now.every((choice, i) => choice === day[i]);
      return `<div class="miadi-decision" data-miadi-decision="${safe(id)}"><p class="miadi-asks">${safe(decision.asks)}</p>` +
        `<p class="miadi-answer" role="status"><small>${same ? say("on_the_day", { day: safe(decision.day) }) : say("with_facts")}</small><b>${safe(outcome(decision, answer.then))}</b><span>${say("rule_said", { number: answer.rule + 1, when: safe(decision.rules[answer.rule].when) })}</span></p>` +
        `<div class="miadi-facts">${decision.facts.map(fact).join("")}</div>` +
        `<button type="button" class="miadi-day" data-miadi-day${same ? " disabled" : ""}>${ICONS.again}<span>${say("day_again", { day: safe(decision.day) })}</span></button>` +
        `<details class="miadi-rules"${rulesOpen ? " open" : ""}><summary>${ICONS.list}<span>${say("rules", { count: decision.rules.length })}</span></summary><ol>${decision.rules.map(rule).join("")}</ol><small>${say("model", { name: safe(decision.name), version: safe(decision.version) })}</small></details></div>`;
    },
    sources(id) {
      const passage = passages.get(id), listed = [...(passage?.sources || []), ...(passage?.further || [])].map((s) => sources.get(s)).filter(Boolean);
      if (!listed.length) return "";
      const one = (source) => {
        const at = source.kind === "film" && /^t=(\d+(?:\.\d+)?)/.exec(source.selector?.value || "");
        const title = `<span>${safe(source.title)}${source.words ? `<small>“${safe(source.words)}”</small>` : ""}</span>`;
        const address = /^https:\/\//.test(source.address) ? source.address + (at && !source.address.includes("#") ? `#t=${Math.floor(at[1])}` : "") : null;
        return `<li>${address ? `<a data-miadi-source="${safe(source.id)}" href="${safe(address)}" target="_blank" rel="noopener">${title}${ICONS.out}</a>` : title}</li>`;
      };
      return `<details class="miadi-sources"><summary>${say("sources")}</summary><ul>${listed.map(one).join("")}</ul></details>`;
    },
    flag: (id) => `<button type="button" class="miadi-beside" data-miadi-flag="${safe(id)}" aria-pressed="${kept.has(id)}">${ICONS.keep}<span>${say(kept.has(id) ? "kept" : "keep")}</span></button>`,
    return: () => `<button type="button" class="miadi-beside" data-miadi-return>${ICONS.back}<span>${say("return")}</span></button>`,
    scenes() {
      if (!windows.length) return "";
      const read = new Set(trail()), here = current();
      const scene = (w) => {
        const inside = (data.concepts || []).filter((c) => c.cues.some((id) => windowAt(phrases.get(id)?.start_s) === w));
        const pages = inside.map((c) => `<li>${passageLink(c.passage)}${c.passage === here ? ` <small>${say("here")}</small>` : read.has(c.passage) ? ` <small class="miadi-read">${ICONS.done}${say("read")}</small>` : ""}</li>`);
        const second = secondOfWindow(w);
        return `<li><h2>${safe(w.title)}</h2>${filmAddress ? filmLink(second, here ?? "", "miadi-alone miadi-scene", clock(second)) : `<small class="miadi-alone">${clock(second)}</small>`}<ul>${pages.join("")}</ul></li>`;
      };
      return `<details class="miadi-scenes"><summary>${ICONS.list}<span>${say("scenes")}</span></summary><ol>${windows.map(scene).join("")}</ol><restart-link class="link miadi-alone">${ICONS.again}${say("again")}</restart-link></details>`;
    },
  };

  // Beside a companion's page, the page holds the film, the flags and the way back. It says so with its first message.
  const kept = new Set();
  let beside = false;
  const tell = (type, more = {}) => { if (beside) window.parent.postMessage({ version: 1, type, ...more }, "*"); };
  window.addEventListener("message", ({ source, data: message }) => {
    if (window.parent === window || source !== window.parent || message?.version !== 1 || message.type !== "companion.state") return;
    beside = true;
    document.documentElement.classList.add("miadi-with-page");
    kept.clear();
    for (const id of message.kept || []) if (passages.has(id)) kept.add(id);
    for (const button of document.querySelectorAll("[data-miadi-flag]")) button.outerHTML = draw.flag(button.dataset.miadiFlag);
    if (passages.has(message.passage) && window.engine && message.passage !== current()) window.go(message.passage);
  });

  document.addEventListener("click", (event) => {
    const on = (selector) => event.target.closest?.(selector);
    const film = on("[data-miadi-film]"), source = on("[data-miadi-source]"), flag = on("[data-miadi-flag]");
    if (film) window.engine.state.set("miadi.film", { passage: film.dataset.miadiFrom, second: Number(film.dataset.miadiFilm) });
    if (source && beside) { event.preventDefault(); tell("source.asked", { source: source.dataset.miadiSource }); }
    if (flag) tell("flag.asked", { passage: flag.dataset.miadiFlag });
    if (on("[data-miadi-return]")) tell("return.asked");
    if (on("[data-miadi-day]")) { const box = on("[data-miadi-decision]"); choices.delete(box.dataset.miadiDecision); redraw(box, "[data-miadi-fact]:checked"); }
  });

  // Coming back from the film: the page says so once, beside the button that opened it.
  const back = () => {
    if (document.visibilityState !== "visible" || !window.engine) return;
    const opened = window.engine.state.get("miadi.film"), line = document.querySelector(".miadi-back");
    if (opened && line && opened.passage === current()) line.textContent = say("back", { time: clock(opened.second) });
  };
  document.addEventListener("visibilitychange", back);

  // The link a reader follows goes away with its page, and a browser takes the next Tab from where that link was: after a page
  // opened from the list at the foot, the next Tab left the book. The keyboard now goes to the name of the new page. A page
  // opened by the companion's page moves nothing, because the reader is there and not in the book.
  let followed = false;
  document.addEventListener("passage-navigate", () => { followed = true; });
  document.addEventListener("body-content-change", () => {
    if (!followed) return;
    followed = false;
    // Chapbook writes the head of a page right after its text.
    queueMicrotask(() => {
      const start = document.querySelector("#page .miadi-label") || document.querySelector("#page article");
      start.tabIndex = -1;
      start.focus({ preventScroll: true });
    });
  });

  // Chapbook escapes a link's words, so a character written as a reference would show its number. Read once per link.
  const linksRead = new WeakSet();
  new MutationObserver(() => {
    for (const link of document.querySelectorAll("#page article .link")) {
      if (linksRead.has(link)) continue;
      linksRead.add(link);
      if (/&#\d+;/.test(link.textContent)) link.textContent = link.textContent.replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(code));
    }
  }).observe(document.getElementById("page"), { childList: true, subtree: true });

  // Chapbook announces the first passage, or the restored ones, before it draws. Until then the trail is empty and the
  // reader's place is not restored yet. Our options are defaults: a set value would be saved over that place.
  let started = false;
  window.addEventListener("state-change", ({ detail }) => {
    if (detail.name !== "trail" || !window.engine || !trail().length) return;
    if (!started) {
      started = true;
      const { state, template, extend } = window.engine;
      const set = (name, value) => state.setDefault(name, value);
      try { window.localStorage.getItem("miadi"); } catch { set("config.state.autosave", false); }
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) set("config.body.transition.name", "none");
      set("config.header.left", "{miadi label}");
      set("config.footer.left", "{miadi scenes}");
      set("config.footer.right", "");
      extend("2.3.0", () => {
        for (const name of Object.keys(draw)) {
          const match = new RegExp(`^miadi\\s+${name}(\\s+[a-z0-9-]+)?$`, "i");
          template.inserts.add({ match, render: (_, __, whole) => draw[name](match.exec(whole.trim())?.[1]?.trim()) });
        }
      });
    }
    const opened = window.engine.state.get("miadi.film");
    if (opened && opened.passage !== current()) window.engine.state.set("miadi.film", false); // never null: Chapbook cannot reset a state that holds one
    tell("passage.opened", { passage: current() });
  });
})();
