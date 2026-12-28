// The drawing of this film, scene by scene. t is in seconds of the scene. The helpers are in the skill's stage/base.js:
// el, svg, show, ease, mix, canvas, write, glyph, disc, heading, fact, and the colours.
// Red is what failed, green is said, kept or repaired, gold is a question or a doubt, grey is written or waiting.
// It is watched on a phone: no text under 32.
scene("S1", (node, s) => {
  const title = el(node, "h1", { css: "left:120px;top:96px;font-size:150px;font-weight:660", html: s.title });
  const question = el(node, "p", { css: "left:126px;top:462px;width:1700px;font-size:68px;line-height:1.2;font-weight:600", html: "The question" });
  return (t) => { show(title, ease(t, .1, .8)); show(question, ease(t, 4)); };
});

scene("S2", (node, s) => {
  const head = heading(node, s), map = canvas(node), one = disc(map, 960, 430, "circle-help");
  return (t) => { show(head, ease(t, .1)); one.g.style.opacity = ease(t, .6); };
});
