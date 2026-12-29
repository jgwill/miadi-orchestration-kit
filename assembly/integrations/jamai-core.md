---
label: jamai-core, the listening and score tools
agents: jamai
requires: file:ASSEMBLY_JAMAI_MCP
without: Write ABC, and render it with a program this computer has (abc2midi, FluidSynth, MuseScore). Say what you could not measure in a recording.
tools: mcp__jamai__jamai_doctor, mcp__jamai__jamai_config, mcp__jamai__jamai_render, mcp__jamai__jamai_stems, mcp__jamai__jamai_midi_notes, mcp__jamai__jamai_chords, mcp__jamai__jamai_measure, mcp__jamai__jamai_chords_audio, mcp__jamai__jamai_grid, mcp__jamai__jamai_separate, mcp__jamai__jamai_lyrics, mcp__jamai__jamai_melody, mcp__jamai__jamai_tab, mcp__jamai__jamai_publish_melody, mcp__jamai__jamai_legacy_list, mcp__jamai__jamai_composition, mcp__jamai__jamai_musescore, mcp__jamai__musescore_live_status, mcp__jamai__musescore_get_score, mcp__jamai__musescore_live, mcp__jamai__musescore_export, mcp__jamai__musescore_video, mcp__jamai__jamai_list_melodies, mcp__jamai__jamai_events
mcpServers:
  - jamai:
      command: {{ASSEMBLY_JAMAI_MCP}}
---
## Your musical tools

The jamai MCP is loaded with you: listening to a recording, render, chords, tablature, MuseScore, published melodies.

To transcribe a recording or a video, use the LISTEN tools in this order before writing any analysis script of your own: `jamai_separate` (a song with singing: voix.wav and accompagnement.wav), `jamai_measure` (tempo and beats), `jamai_chords_audio` (chords, bar grid, key), `jamai_lyrics` (several passes, keep what they agree on), `jamai_melody` (the sung notes as MIDI), then `jamai_grid` before you write the score. Each tool says what it cannot hear: repeat that to {{LEAD}}. If `jamai_doctor` shows the listen+ libraries missing, say so and propose `jamai listen-setup`; do not pip-install libraries into a scratch folder or borrow another project's Python. The tools run on the CPU: pass device cuda only when {{LEAD}} said the GPU is free. When a tool falls short and you write a script anyway, say which tool fell short and why, so it can be fixed in the package.

Each composition folder holds a `composition.json`. Write it with `jamai_composition` (`new` for the folder, then `add` for each clip and picture) and finish with `check` on the folder: no line `error` before you hand the work over. Its fields are fixed: title, slug (the folder's name), created, updated, chords, sections ({name, chords, bpm}), key, bpm, notes, clips as {filename, label, addedAt}. Your own fields go beside them and never in their place.

`jamai_publish_melody` puts a melody on a public page. It is a publication: it waits for {{LEAD}}'s word.
