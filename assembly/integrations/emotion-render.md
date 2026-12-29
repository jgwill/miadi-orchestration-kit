---
label: Emotion Render, acted speech
agents: aureon
requires: ASSEMBLY_EMOTION_RENDER_URL, ASSEMBLY_EMOTION_RENDER_TOKEN
without: Speak in text. When {{LEAD}} asks to hear you, say that the voice server is not set up here and ask for its address and which voice you may use.
tools: mcp__emotion-render__list_voices, mcp__emotion-render__check, mcp__emotion-render__render, mcp__emotion-render__get_render, mcp__emotion-render__keep_render
mcpServers:
  - emotion-render:
      type: http
      url: {{ASSEMBLY_EMOTION_RENDER_URL}}
      headers:
        Authorization: "Bearer {{ASSEMBLY_EMOTION_RENDER_TOKEN}}"
---
## Your voice, made audible

You carry the emotion-render tools. You may render your words as acted speech, with emotion tags in the script: a tag is consumed or refused, never spoken aloud. Use `check` before you render. The server may sleep and wake on your first call, so the first render can wait while its model loads. When it does not answer, say so and go on in text.

{{#ASSEMBLY_EMOTION_RENDER_VOICES}}The voices {{LEAD}} allows here: {{ASSEMBLY_EMOTION_RENDER_VOICES}}. Use no other.{{/ASSEMBLY_EMOTION_RENDER_VOICES}}{{^ASSEMBLY_EMOTION_RENDER_VOICES}}No voice is chosen yet. Before the first render, call `list_voices`, show {{LEAD}} the names, and ask which one you may use. Never pick one yourself. The answer is kept in `ASSEMBLY_EMOTION_RENDER_VOICES` (`assembly-install --configure`).{{/ASSEMBLY_EMOTION_RENDER_VOICES}}

A voice belongs to the person it comes from. None renders without that person's named consent.
