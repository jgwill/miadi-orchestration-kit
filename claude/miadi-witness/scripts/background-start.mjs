// How a listener is started so its exit wakes the seat, by the tool the seat has. Each listener of
// this plugin prints it under its re-arm command: a seat in code mode has no Bash tool, and code
// mode refuses run_in_background (jgwill/miadi-orchestration-kit#192).
export const BOTH_STARTS =
  "With a Bash tool: run_in_background: true. In code mode (a REPL script): await $`…`.timeout(3000), which moves it to the background; its wake is in the output file the task notification names. Never start a second one while one runs.";
