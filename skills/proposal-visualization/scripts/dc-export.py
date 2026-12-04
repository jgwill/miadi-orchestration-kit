#!/usr/bin/env python3
"""dc-export.py: one self-contained, interactive HTML file from a design-canvas screen (.dc.html).

usage: dc-export.py <screen.dc.html> <out.html> --title "<title>" [--note "<one paragraph shown above the screen>"]

The canvas needs its type's runtime, which is not ours to copy into a repository. This file
carries its own small runtime instead: it renders the screen's template ({{ }}, sc-for, sc-if)
from the screen's own component class, wires onClick and onChange, and renders again on every
setState. The first state is also written into the page as plain HTML, so a viewer that runs no
script (a GitHub issue artifact, a mail client) shows the screen as a still.

RISE 2.5.0, Phase 4: the interface designed with a specification is exported this way, beside
the specification, by any kind of agent. Needs Python's playwright with Chromium, only to write
the still. No network at open time except the fonts the screen names.
"""
import argparse, asyncio, html, pathlib, re

RUNTIME = r"""
(() => {
  let comp = null, scheduled = false;
  class DCLogic {
    constructor(p) { this.props = p || {}; this.state = {}; }
    setState(o) {
      const n = typeof o === 'function' ? o(this.state) : o;
      this.state = Object.assign({}, this.state, n);
      if (!scheduled) { scheduled = true; queueMicrotask(() => { scheduled = false; paint(); }); }
    }
  }
  window.DCLogic = DCLogic;
  const ev = (e, s) => { try { return new Function('s', 'with(s){return (' + e + ')}')(s); } catch (x) { return ''; } };
  const sub = (t, s) => t.replace(/\{\{([\s\S]+?)\}\}/g, (_, e) => { const v = ev(e, s); return v == null || v === false ? '' : String(v); });
  const one = (t) => { const m = (t || '').match(/^\s*\{\{([\s\S]+?)\}\}\s*$/); return m ? m[1] : null; };
  let key = 0;
  function render(node, s) {
    if (node.nodeType === 3) return document.createTextNode(sub(node.textContent, s));
    if (node.nodeType !== 1) return null;
    const tag = node.tagName.toLowerCase(), frag = () => document.createDocumentFragment();
    if (tag === 'sc-for') {
      const f = frag(), list = ev(one(node.getAttribute('list')), s) || [], as = node.getAttribute('as');
      list.forEach((it, i) => { const s2 = Object.create(s); s2[as] = it; s2.index = i; node.childNodes.forEach(c => { const r = render(c, s2); if (r) f.appendChild(r); }); });
      return f;
    }
    if (tag === 'sc-if') {
      const f = frag(); if (ev(one(node.getAttribute('value')), s)) node.childNodes.forEach(c => { const r = render(c, s); if (r) f.appendChild(r); }); return f;
    }
    const el = document.createElement(tag);
    for (const a of node.attributes) {
      if (a.name.startsWith('hint-')) continue;
      const ex = one(a.value);
      if (/^on[a-z]+$/i.test(a.name)) { const fn = ex && ev(ex, s); if (typeof fn === 'function') el.addEventListener(a.name.slice(2).toLowerCase(), fn); continue; }
      if (a.name === 'checked') { if (ex ? ev(ex, s) : true) { el.setAttribute('checked', ''); el.checked = true; } continue; }
      el.setAttribute(a.name, sub(a.value, s));
      if (a.name === 'value') el.value = sub(a.value, s);
    }
    el.setAttribute('data-k', String(key++));
    node.childNodes.forEach(c => { const r = render(c, s); if (r) el.appendChild(r); });
    return el;
  }
  function paint() {
    const root = document.getElementById('dc-root'), tpl = document.getElementById('dc-template').content;
    const act = document.activeElement, k = act && act.getAttribute && act.getAttribute('data-k');
    const sel = act && 'selectionStart' in act ? [act.selectionStart, act.selectionEnd] : null;
    const vals = comp.renderVals(); key = 0;
    const f = document.createDocumentFragment(); tpl.childNodes.forEach(c => { const r = render(c, vals); if (r) f.appendChild(r); });
    root.replaceChildren(f);
    if (k) { const n = root.querySelector('[data-k="' + k + '"]'); if (n) { n.focus(); if (sel && 'setSelectionRange' in n) try { n.setSelectionRange(sel[0], sel[1]); } catch (x) {} } }
  }
  window.__dcBoot = (Component) => { comp = new Component({}); paint(); };
})();
"""

def parts(src):
    xdc = re.search(r'<x-dc>([\s\S]*?)</x-dc>', src).group(1)
    helmet = re.search(r'<helmet>([\s\S]*?)</helmet>', xdc)
    head = helmet.group(1) if helmet else ''
    body = xdc.replace(helmet.group(0), '') if helmet else xdc
    script = re.search(r'<script type="text/x-dc"[^>]*>([\s\S]*?)</script>', src).group(1)
    return head, body, script

def page(title, note, head, tpl, script, still):
    note_html = f'<p class="dc-note">{html.escape(note)}</p>' if note else ''
    return f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{html.escape(title)}</title>
{head}
<style>body{{margin:0;background:#F6F6F3}}.dc-scroll{{overflow-x:auto}}.dc-note{{font:13px Inter,system-ui,sans-serif;color:#45443F;padding:12px 16px;max-width:720px;margin:0}}</style>
</head><body>
{note_html}
<div class="dc-scroll"><div id="dc-root">{still}</div></div>
<template id="dc-template">{tpl}</template>
<script>{RUNTIME}</script>
<script>{script}
;window.__dcBoot(Component);</script>
</body></html>
"""

async def still_of(path):
    from playwright.async_api import async_playwright
    async with async_playwright() as p:
        b = await p.chromium.launch(headless=True); pg = await b.new_page()
        await pg.goto(path.resolve().as_uri()); await pg.wait_for_timeout(300)
        inner = await pg.evaluate("document.getElementById('dc-root').innerHTML")
        errs = await pg.evaluate("document.getElementById('dc-root').childElementCount")
        await b.close()
    return inner, errs

def main():
    ap = argparse.ArgumentParser(); ap.add_argument('src'); ap.add_argument('out')
    ap.add_argument('--title', required=True); ap.add_argument('--note', default='')
    a = ap.parse_args()
    head, tpl, script = parts(pathlib.Path(a.src).read_text())
    out = pathlib.Path(a.out)
    out.write_text(page(a.title, a.note, head, tpl, script, ''))
    still, n = asyncio.run(still_of(out))
    if not n: raise SystemExit('dc-export: the screen rendered nothing; check its template and component')
    still = re.sub(r' data-k="\d+"', '', still)
    out.write_text(page(a.title, a.note, head, tpl, script, still))
    print(out, out.stat().st_size, 'bytes')

if __name__ == '__main__':
    main()
