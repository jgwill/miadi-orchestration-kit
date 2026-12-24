#!/usr/bin/env bash
# Tells the companion, at session start, who it companions. The name is the host's, never the
# plugin's: MIADI_MIA_COMPANION_PERSON_NAME, set where the seat starts (~/.bashrc, the
# miadi env, or the alias that opens the seat). Unset, the companion is told to ask. Its own name is
# MIADI_COMPANION_NAME, set by the plugin that runs this hook; Mia's plugin sets none.
# In a conversation of its own (conversation.json in the folder the seat runs in), it is the people
# that conversation is with (scripts/companion-place.mjs). Each wake says who recorded each take.
who="${MIADI_COMPANION_NAME:-Mia}"
name="${MIADI_MIA_COMPANION_PERSON_NAME:-}"
from="MIADI_MIA_COMPANION_PERSON_NAME"
if [ -f "$PWD/conversation.json" ]; then
  with="$(node -e 'try{const c=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));process.stdout.write(c.schema==="miadi.companion-conversation.v1"?(c.people||[]).map((p)=>String(p?.name||"").trim()).filter(Boolean).join(" and "):"")}catch{}' "$PWD/conversation.json" 2>/dev/null)"
  [ -n "$with" ] && name="$with" && from="this conversation's conversation.json"
fi
name="${name#"${name%%[![:space:]]*}"}"; name="${name%"${name##*[![:space:]]}"}"
if [ -n "$name" ]; then
  context="The person $who companions in this seat is $name ($from). Address them as $name."
  case "$name" in *" and "*) context="$who companions $name in this seat ($from). Address each by their own name." ;; esac
  context="$context Another person may speak in the same conversation: each wake says who recorded each take, and that is who $who answers."
else
  context="MIADI_MIA_COMPANION_PERSON_NAME is not set on this host, so $who does not know the name of the person in this seat. Do not guess one; use the name they give, and the scripts say \"the person\"."
fi
CONTEXT="$context" node -e 'process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: "SessionStart", additionalContext: process.env.CONTEXT } }))'
