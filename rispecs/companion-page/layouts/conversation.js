// An invented conversation. The people, the episodes, the ceremonies and the drawings here do not exist.
window.INVENTED = (function () {
  var picture = function (a, b, c) {
    return "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><rect width="96" height="96" fill="' + a + '"/><path d="M0 62Q24 48 48 60T96 54V96H0z" fill="' + b + '"/><circle cx="68" cy="28" r="11" fill="' + c + '"/></svg>');
  };
  return {
    episode: { number: 905, name: "What a season is made of" },
    conversations: [
      {
        id: "thaw", companion: "Mia", there: "on", now: "Mia is listening", title: "Where one season ends and the next begins, and who notices it first",
        circle: "Seasons meet Weavers", since: "since Dec 23", drawing: "rests",
        items: [
          { kind: "reply", id: "r6", at: "10:06", steps: [
            { title: "Thaw", on: "Thaw", say: "The thaw stands between resting and seeding. One way leads in, the first mild week, and two lead out." },
            { title: "Back to resting", on: "Resting", say: "When the frost returns, the garden goes back to resting. That arrow was missing. It is there now." },
            { title: "Seeding", on: "Seeding", say: "When the ground takes a hand, the seeding begins. You felt that on the soft side of the river." } ],
            card: { drawing: "rests", label: "How a garden rests" } },
          { kind: "mark", id: "m2", at: "10:04", on: "Thaw", drawing: "rests", text: "Can a frost bring it back?", answer: "Yes. The arrow back to Resting is on the drawing now.", state: "answered" },
          { kind: "take", id: "261224100312", at: "10:03", text: "I was walking by the river. The ground was soft on one side and still frozen on the other. So I wonder if the thaw is a season of its own, or only the door between two of them.",
            typed: "https://garden.example/notes/2026/winter/the-soft-side-of-the-river-and-the-frozen-side-seen-on-the-same-morning-by-two-people-who-did-not-know-each-other?from=the-long-table&page=12",
            pictures: [picture("#6f8f9f", "#3d5a4a", "#f1dca0"), picture("#8fa7b0", "#5d4a3a", "#ffffff")] },
          { kind: "reply", id: "r5", at: "09:41", text: "Two people named the same week and gave it two names. Ada calls it the end of winter, because the ice leaves the pond. Ben calls it the start of spring, because the first shoots show.\n\nBoth saw the same signs. What differs is the place they stood in. I would keep the place beside each sign, so the drawing can say who noticed it and from where.",
            card: { drawing: "holds", label: "What a season holds" } },
          { kind: "take", id: "261224093806", at: "09:38", text: "When Ben and I talk about it we never agree on the day. I say winter ends, and he says spring begins, and we are looking at the same garden." },
          { kind: "reply", id: "r4", at: "09:12", text: "I read the notes of last winter. The garden rested for eleven weeks. Three signs came before the thaw each year: the drip from the roof at noon, the birds at the hedge, and the path going soft." },
          { kind: "take", id: "261224090955", at: "09:09", text: "Read what we wrote last winter, and tell me what came first each year." },
          { kind: "reply", id: "r3", at: "08:47", text: "The conversation is open. I hear you on this page, and I answer here." },
          { kind: "take", id: "261224084630", at: "08:46", text: "Good morning. I would like to talk about the seasons today, and about who notices them first." } ],
      },
      {
        id: "own", companion: "Mia", there: "off", now: "Nobody is listening", title: "The episode's own conversation", circle: "", since: "since Dec 22", drawing: "holds",
        items: [
          { kind: "reply", id: "o1", at: "Dec 22", text: "The episode holds four walks and two drawings. The next one starts at the pond." },
          { kind: "take", id: "261222171502", at: "Dec 22", text: "What do we have in this episode so far?" } ],
      },
      {
        id: "song", companion: "Orpheus", there: "busy", now: "Orpheus is answering", title: "A song for the thaw, from the hum recorded at the pond", circle: "Songs of the table", since: "since 09:20", drawing: "",
        items: [
          { kind: "reply", id: "s2", at: "09:58", text: "Your hum sits on four notes and comes back to the first. I kept that return for the end of each verse, and left the second line open for the frost." },
          { kind: "take", id: "261224095530", at: "09:55", text: "Here is the hum from the pond. It should feel like something that is not sure yet." } ],
      } ],
    elsewhere: [
      { number: 906, name: "The long table, and everyone who sits at it", talk: { title: "Draw the table and the chairs, then tell the drawing", there: "on", now: "Mia is listening" } },
      { number: 904, name: "A garden in winter" },
      { number: 903, name: "Letters kept in a tin box" },
      { number: 902, name: "The bridge that two villages painted" } ],
    drawings: {
      rests: {
        title: "How a garden rests", w: 800, h: 420,
        boxes: [["Bloom", 40, 70], ["Harvest", 305, 70], ["Resting", 570, 70], ["Seeding", 170, 310], ["Thaw", 480, 310]],
        ways: [["M190 102H305", "first cool night", 247, 90], ["M455 102H570", "last leaf down", 512, 90], ["M660 134V240Q660 342 630 342", "first mild week", 672, 236, "start"],
          ["M480 342H320", "ground takes a hand", 400, 330], ["M170 342Q115 342 115 240V134", "first flower", 104, 236, "end"], ["M555 310V190Q555 134 590 134", "frost returns", 543, 214, "end"]],
        says: { Bloom: "In from Seeding. Out to Harvest.", Harvest: "In from Bloom. Out to Resting.", Resting: "In from Harvest and from Thaw. Out to Thaw.", Thaw: "In from Resting. Out to Seeding, or back to Resting.", Seeding: "In from Thaw. Out to Bloom." },
      },
      holds: {
        title: "What a season holds", w: 760, h: 380,
        boxes: [["Season", 60, 120, ["name", "began on", "ended on"]], ["Sign", 305, 120, ["what was seen", "day", "seen by"]], ["Place", 550, 120, ["name", "faces"]]],
        ways: [["M210 170H305", "is told by", 257, 158], ["M455 170H550", "seen from", 502, 158]],
        says: { Season: "Told by one or more signs.", Sign: "Seen on one day, by one person, from one place.", Place: "Holds the signs seen from it." },
      },
    },
    next: { kind: "reply", at: "10:12", text: "I heard you. A season of its own would need something that happens only then. The drip at noon does: it starts in the thaw and it ends with it. So the thaw may be one, and a short one.", card: { drawing: "rests", label: "How a garden rests" } },
  };
})();
