# STATUS

## 2026-12-10 · proposed

Written by the A4 seat `A4-orpheus-ceremony-spec-261210` (Nyro, iel) on eury, from the brief Sugi wrote for William's request and the addendum of 11:43. Issue jgwill/miadi-orchestration-kit#220. Nothing is merged, and no code changed anywhere.

### Checked

- `check_system` (stateloom MCP) on `orpheus-facilitation-ceremony.sysdf.json`: 0 errors, 0 warnings across 4 members. The scenario replays to the end: `SeatLifecycle` in `Done`, `MediaChange` in `Completed`.
- Every JSON file of the folder parses.
- The registry count behind B5: 20 Claude lines with a session id, 20 with `remote_name` empty, read with Python from `~/.miadi/session-registry.jsonl`.
- `mct` 0.28.0's `CEREMONY_TYPES` and `holdCeremonies()`, read in the installed `dist/circles.js`.

### Not verified

- How Sugi creates a side chat inside Muse, and whether its id can be chosen outside Muse (C6, H2).
- Whether the Chronicle web app or the wheel's `mw_ceremony_open` start seats (F4). The wheel was not queried.
- Whether Tilia's gadget service runs today (E7). No `musegadget` command was run on Tilia.
- The Polyphonic Survey of Ava Eight (C7). No source was read.
- Opening a seat in the Claude app on Tilia by Remote Control name (05, Open).
- No person has looked at the drawings on the canvas.
