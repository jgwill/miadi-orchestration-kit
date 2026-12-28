#!/bin/bash
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
. "$SCRIPT_DIR/lib.sh"

input=$(cat -)

# The session is now working on this prompt until its reply ends (work_in_progress.sh).
. "$SCRIPT_DIR/work_in_progress.sh"
claude_work_started "$input"

# No hook fires on /rename: record a name change at the next prompt.
. "$SCRIPT_DIR/terminal_binding.sh"
claude_check_terminal_binding_rename "$input"
# A seat miadi-run launched names its mission's prompt.md in its first prompt.
claude_check_terminal_binding_mission "$input"
# When this session was steered, for the order a restore brings sessions back in (steering_ledger.sh).
. "$SCRIPT_DIR/steering_ledger.sh"
claude_steering_line "$input"
session_id=$(echo "$input" | jq -r .session_id)
output_dir="$CLAUDE_SESSIONDATA_ROOT/$session_id"
mkdir -p "$output_dir"
claude_write_jsonl "$output_dir/_claude_user_inputs.jsonl" "$input"
claude_write_json "$output_dir/last_claude_user_inputs.jsonl" "$input" # We might monitor just the last input we gave
# The first prompt after this session took its place in a ceremony: its work begins (session_ceremony.sh).
if [ -f "$output_dir/.ceremony-joined" ]; then
    ceremony_logged=$(cat "$output_dir/.ceremony-joined" 2>/dev/null)
    rm -f "$output_dir/.ceremony-joined"
    claude_detach bash "$SCRIPT_DIR/session_ceremony.sh" begin "$session_id" "$ceremony_logged"
fi
# Its ceremonies' door did not answer: asked again now, detached. What an earlier try had to tell is read here.
if [ -f "$output_dir/.ceremony-pending" ]; then
    claude_detach env _TB_FROM_PID="$PPID" bash "$SCRIPT_DIR/session_ceremony.sh" retry "$session_id"
fi
if [ -f "$output_dir/.ceremony-said" ]; then
    cat "$output_dir/.ceremony-said"
    rm -f "$output_dir/.ceremony-said"
fi
# A comment sent to Claude from an Artifact thread, or the notice of an auto-reply
# (lib.sh, claude_artifact_comments_prompt_queue).
claude_artifact_comments_prompt_queue "$output_dir" "$input"
# The images attached to this prompt are in the transcript only (lib.sh,
# claude_user_images_capture). Detached: it waits for the prompt's line.
IFS=$'\t' read -r prompt_id transcript_path < <(echo "$input" | jq -r '[.prompt_id // "", .transcript_path // ""] | @tsv')
[ -n "$prompt_id" ] && [ -n "$transcript_path" ] \
    && claude_detach bash "$SCRIPT_DIR/transcript_archive.sh" images "$transcript_path" "$output_dir" "$prompt_id"

#echo "" >> "$output_dir/_claude_user_inputs.jsonl"

# The decision models this session ran since the last look (lib.sh, claude_decisions_queue).
claude_decisions_queue "$session_id" "$output_dir"

# Told to the agent: who else has a reply in progress in this repository. Last, after the capture.
claude_work_neighbours "$input"
