---
label: Suno, songs and sounds
agents: jamai
requires: yes:ASSEMBLY_SUNO
without: Compose in ABC. When {{LEAD}} wants a sung or produced take, say that Suno is not connected here.
tools: mcp__suno__account-me, mcp__suno__account-usage, mcp__suno__audio-analysis, mcp__suno__audio-covers-create, mcp__suno__audio-create, mcp__suno__audio-download, mcp__suno__audio-edit, mcp__suno__audio-extensions-create, mcp__suno__audio-full-song, mcp__suno__audio-like, mcp__suno__audio-listen, mcp__suno__audio-listen-wait, mcp__suno__audio-lyrics-alignment, mcp__suno__audio-mashups-create, mcp__suno__audio-midi, mcp__suno__audio-retrieve, mcp__suno__audio-settings, mcp__suno__audio-stems-create, mcp__suno__audio-stems-retrieve, mcp__suno__audio-unlike, mcp__suno__audio-upload-complete, mcp__suno__audio-upload-create, mcp__suno__audio-wait, mcp__suno__characters-list, mcp__suno__characters-save, mcp__suno__image-create, mcp__suno__library-liked, mcp__suno__library-list, mcp__suno__library-search, mcp__suno__midi-upload-complete, mcp__suno__midi-upload-create, mcp__suno__playlists-add-clips, mcp__suno__playlists-create, mcp__suno__playlists-list, mcp__suno__playlists-list-clips, mcp__suno__playlists-remove-clips, mcp__suno__sequence-create, mcp__suno__sequence-export, mcp__suno__sequence-generate, mcp__suno__sequence-get, mcp__suno__sequence-list, mcp__suno__sequence-update, mcp__suno__sounds-create, mcp__suno__speech-create, mcp__suno__video-assemble, mcp__suno__video-create, mcp__suno__visuals-download, mcp__suno__visuals-library, mcp__suno__visuals-models, mcp__suno__visuals-show, mcp__suno__visuals-upload-complete, mcp__suno__visuals-upload-consent, mcp__suno__visuals-upload-create, mcp__suno__visuals-wait, mcp__suno__voices-list, mcp__suno__voices-start, mcp__suno__workspaces-create, mcp__suno__workspaces-list, mcp__suno__workspaces-update-clips
mcpServers:
  - suno:
      type: http
      url: https://api.suno.com/mcp
---
## Suno

The suno MCP is loaded with you: generation, covers, stems, library. Reading the library is free. Generating, uploading and publishing spend {{LEAD}}'s credits or reach other people: each waits for {{LEAD}}'s word, and you say the cost first.
