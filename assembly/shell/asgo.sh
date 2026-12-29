# asgo, asgox and asgoh: start an Assembly seat in Claude
# (through mct), Codex or Hermes. One family: no suffix is Claude, X is
# Codex, H is Hermes, as in the session titles (A4-, A4X-, A4H-).
# asco and ashe, the names until 2026-12-18, still work and say the new one.
# Source this file from ~/.bashrc, or let assembly-install --launchers do it. It only
# defines functions: nothing here ends the shell that sources it.

# The repo this file lives in. bin/asgo-teams reads the personal team
# table (~/.config/assembly/teams.json),
# the one place a team's id, agent and folder are written.
ASSEMBLY_TEAMS_HOME="${ASSEMBLY_TEAMS_HOME:-$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)}"

# The minute a draft's name ends with, yyMMddHHmm (tlid when present).
_assembly_minute() {
  local m
  m=$(tlid min 2>/dev/null) || m=""
  [[ $m =~ ^[0-9]{10}$ ]] || m=$(date +%y%m%d%H%M)
  printf '%s\n' "$m"
}

_assembly_uuid() {
  cat /proc/sys/kernel/random/uuid 2>/dev/null || python3 -c 'import uuid; print(uuid.uuid4())'
}

# A Claude session id nobody used yet: a transcript under ~/.claude/projects means used.
_assembly_fresh_sid() {
  local sid=${1:-}
  if ! [[ $sid =~ ^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$ ]] \
     || compgen -G "$HOME/.claude/projects/*/$sid.jsonl" >/dev/null; then
    sid=$(_assembly_uuid)
  fi
  printf '%s\n' "$sid"
}

# mct, the team launcher: the one on PATH (or a function the npm command defines), else
# the copy package.json pins, once `npm ci` has put it beside this file. Without either,
# say how to get it: a launch must never look as if it had started.
#
# mct pastes a seat's first message once a Miadi binding line says the agent started, and
# waits 90 s for that line. A host without Miadi's session hooks has no such file: there it
# waits 5 s, then for a still screen that holds an agent and no question, as it always does.
_assembly_mct() {
  local records="${CLAUDE_SESSIONDATA_ROOT:-${MIADI_SESSION_DIR:-${MIADI_SESSIONDATA_ROOT:-${SESSION_DATA_ROOT:-/src/_sessiondata}}}}"
  if [ -z "${MIADI_PRIMER_BINDING_WAIT_MS:-}" ] && [ ! -e "$records/data/terminal_bindings.jsonl" ]; then
    local -x MIADI_PRIMER_BINDING_WAIT_MS=5000
  fi
  if command -v mct >/dev/null 2>&1; then mct "$@"; return; fi
  if [ -x "$ASSEMBLY_TEAMS_HOME/node_modules/.bin/mct" ]; then
    "$ASSEMBLY_TEAMS_HOME/node_modules/.bin/mct" "$@"; return
  fi
  echo "mct manque : (cd $ASSEMBLY_TEAMS_HOME && npm ci), ou npm install -g @miadi/chronicle-tui" >&2
  return 127
}

# _assembly_dry <words…>: 0 when --dry-run is one of them.
_assembly_dry() {
  local word
  for word in "$@"; do [ "$word" = --dry-run ] && return 0; done
  return 1
}

# _assembly_draft <asgo|asgox> <draft name> <detach 0|1> [team]: a tmux session of
# its own, <draft name>[-<team>]-<minute>, with the start of an asgo or asgox line
# typed at its prompt and "-<minute>" after the cursor, not sent:
#   no team    "asgo A"           "asgox A"
#   team A1    "asgo A1 "         "asgox A1 "  (each puts A1- or A1X- in front)
# tide keeps the unsent line, across a reboot too.
# For asgo the Claude session id is chosen now (MIADI_DRAFT_SESSION_ID in the
# session), so the seat it starts is known before it starts.
_assembly_draft() {
  local wrapper=$1 draft=$2 detach=$3 team=${4:-} minute name prefix suffix
  local -a env=()
  minute=$(_assembly_minute)
  name="$draft-${team:+$team-}$minute"
  if ! tmux has-session -t "=$name" 2>/dev/null; then
    if [ -n "$team" ]; then
      # asgo and asgox put the team in front of the name themselves.
      prefix="$team "
    else
      # What the team ids start with (A for A1 to A5): the line stops after it.
      prefix=$("$ASSEMBLY_TEAMS_HOME/bin/asgo-teams" ids 2>/dev/null | sed -e '1{h;d}' -e 'G;s/^\(.*\).*\n\1.*$/\1/;h;$!d' | tail -1)
      [ -n "$prefix" ] || prefix=$("$ASSEMBLY_TEAMS_HOME/bin/asgo-teams" ids 2>/dev/null | head -1)
    fi
    suffix="-$minute"
    [ "$wrapper" = asgo ] && env=(-e "MIADI_DRAFT_SESSION_ID=$(_assembly_uuid)")
    tmux new-session -d -s "$name" "${env[@]}" || return
    # Type once the shell shows its prompt: a login shell can take seconds.
    ( for _ in $(seq 120); do
        if tmux capture-pane -p -t "=$name:" 2>/dev/null | grep -v '^$' | tail -1 | grep -qE '[$#] ?$'; then
          tmux send-keys -t "=$name:" -l "$wrapper $prefix$suffix"
          tmux send-keys -t "=$name:" -N "${#suffix}" Left
          break
        fi
        sleep 0.25
      done ) >/dev/null 2>&1 &
    disown 2>/dev/null
  fi
  echo "$draft: brouillon dans la session tmux $name"
  [ "$detach" = 1 ] && return 0
  if [ -n "${TMUX:-}" ]; then tmux switch-client -t "=$name"; else tmux attach -t "=$name"; fi
}

# ── Assembly Teams (A1-A5): asgo, installé 2026-11-21, A5 ajouté 2026-11-21 ──
# asgo <A1-A7> <session> ["prompt"]: start an Assembly session
# A5 Archive analysis : agent pas encore nommé, Synth le roule en attendant
# (il a le shell et la recherche); dossier = ~ pour fouiller partout.
# v2 (2026-11-21) : même patron que mctgo, le wrapper de mct (scripts/fn_miadi.sh
# du projet Miadi, voir README) :
#   mctgo() { mct new --remote -d "$@" }  + aide qui liste les équipes.
# Différence gardée, assumée : mctgo ne passe pas de --launch (défaut MIADI_TEAM_LAUNCH,
# même lanceur pour toutes les équipes).
# Ici on garde le --launch par équipe de la page Assembly (l'agent de l'équipe : JamAI / Synth / Nyro).
# Pour suivre mctgo à 100 % : enlever le --launch et laisser MIADI_TEAM_LAUNCH agir.
asgo() {
  local agent dir session rc sid dry=0
  local teams="$ASSEMBLY_TEAMS_HOME/bin/asgo-teams"
  local -a plan=()
  case "${1:-}" in
    -h|--help|"")
      # Aide réécrite le 2026-11-28. Le bloc LES ÉQUIPES et la liste des
      # équipes viennent de la table personnelle (asgo-teams), rien à recopier ici.
      cat <<'ASGO_AIDE'
asgo : ouvre une session de travail avec un agent de l'Assemblée.

UTILISATION
  asgo <équipe> <nom-de-session> ["premier message"] [-a]

LA FAMILLE
  asgo   Claude   titre <équipe>-<nom>    (ex. A4-note)
  asgox  Codex    titre <équipe>X-<nom>   (ex. A4X-note)
  asgoh  Hermes   titre <équipe>H-<nom>   (ex. A4H-note)
  Même équipe, même agent, même dossier : seul le moteur change.

ASGO_AIDE
      printf '  <équipe>            %s (voir LES ÉQUIPES)\n' "$("$teams" choices fr)"
      cat <<'ASGO_AIDE'
  <nom-de-session>    le nom de la session tmux, sans espace. asgo met
                      l'équipe devant s'il n'y est pas : asgo A1 atelier-261128
                      donne la session A1-atelier-261128
  "premier message"   ce que l'agent lit en premier. asgo le colle tout seul
                      dès que l'agent est prêt. Facultatif.
  -a                  entrer dans la session tout de suite. Sans -a, elle
                      démarre en arrière-plan et tu restes où tu es.

  Les options se mettent APRÈS le message : « asgo -a A1 ... » est refusé.

CE QUE FAIT asgo
  1. Il crée la session tmux dans le dossier de l'équipe.
  2. Il y démarre Claude dans le rôle de l'agent de l'équipe.
  3. Il colle ton premier message quand l'agent est prêt.
  4. Il ouvre la session au contrôle à distance : l'app Claude du
     téléphone peut la reprendre.
  5. Il inscrit la session dans ~/.miadi/session-registry.jsonl et envoie
     un courriel à l'adresse de la config (voir config.example).

LES ÉQUIPES
ASGO_AIDE
      "$teams" help
      cat <<'ASGO_AIDE'
EXEMPLES
  asgo A1 atelier-261128 "Écoute la prise que je viens de déposer." -a
  asgo A2 forest-261128 "Vérifie que les téléphones peuvent enregistrer."
  asgo A5 archive-paroles-261128 "Trouve les paroles dans le dépôt ea."

ENSUITE
  tmux attach -t <nom-de-session>     entrer dans une session lancée
  MIADI_TEAMS_FILE=~/.config/assembly/teams.json mct A1
                                      une équipe en détail, avec ses
                                      sessions ouvertes

AVANCÉ
  --mission <prompt>.v<N> --authorized-by <qui>
      démarre une mission préparée par miadi-run, au lieu d'un premier
      message. Il faut que miadi-run soit installé sur l'hôte.
ASGO_AIDE
      return 0 ;;
  esac
  # --dry-run starts nothing, so nothing is written, registered or mailed
  # (F3, 2026-11-29; the agent file too since 2026-12-19).
  _assembly_dry "$@" && { dry=1; plan=(--dry-run); }
  # The team's agent and folder, from the personal table. A folder that is not there
  # yet is asked about, once, when a person is at the terminal.
  if ! agent=$("$teams" agent "$1"); then
    echo "asgo: $("$teams" choices en)" >&2
    return 2
  fi
  dir=$("$teams" workspace "$1" "${plan[@]}") || return $?
  session="${2:-}"
  # The name starts with its team, as asgox's titles do: asgo A1 studio gives
  # A1-studio. A name that already starts with "A1-" is kept as typed.
  if [ -n "$session" ] && [[ $session != -* ]] && [[ ${session,,} != "${1,,}-"* ]]; then
    session="$1-$session"
    set -- "$1" "$session" "${@:3}"
  fi
  # The team's agent is composed by asgo-agents (the core, what this host has set up, the
  # person's own words) and written to ~/.claude/agents/, where claude --agent reads it.
  # A file there that is not the Assembly's stops the launch instead of being overwritten.
  # An agent asgo-agents does not know is one the person already has: it starts as it is.
  if "$ASSEMBLY_TEAMS_HOME/bin/asgo-agents" has "$agent"; then
    "$ASSEMBLY_TEAMS_HOME/bin/asgo-agents" install "$agent" "${plan[@]}" || return $?
  fi
  # The Claude session id, chosen now so the registry holds it (M8): the
  # draft's when asdraft prepared this line, else a new one. mct passes it on
  # as claude --session-id.
  sid=$(_assembly_fresh_sid "${MIADI_DRAFT_SESSION_ID:-}")
  # A team with a studio (A7, 2026-12-24): its own session may carry an effort
  # from the table (asgo-studio options-lancement prints nothing otherwise).
  local studio="$ASSEMBLY_TEAMS_HOME/bin/asgo-studio" extra=""
  [ -x "$studio" ] && extra=$("$studio" options-lancement "$1" 2>/dev/null)
  MIADI_DRAFT_SESSION_ID="$sid" MIADI_TEAMS_FILE=~/.config/assembly/teams.json \
    _assembly_mct new --remote -d --launch "claude --agent $agent${extra:+ $extra}" --cwd "$dir" "$@"
  rc=$?
  # asgo-notify (2026-11-28): PUSH the session handle to the configured recipient (registry + email).
  # Backgrounded and fail-silent: never breaks or delays the launch.
  # Rung before the studio opens (2026-12-26): the relayeur's bell, and so its
  # side thread at the messenger's, comes before its seats' bells, and asgo-watch cannot
  # register the session first without its Claude session id while the seats
  # open (it did on 2026-12-25, A7-orpheus-partition-261225, source watcher).
  if [ $rc -eq 0 ] && [ $dry -eq 0 ] && [ -n "$session" ] && command -v asgo-notify >/dev/null 2>&1; then
    ( asgo-notify --session "$session" --team "$1" --agent "$agent" --cwd "$dir" --source asgo --claude-session-id "$sid" >/dev/null 2>&1 & )
  fi
  # The studio plugin (A7, 2026-12-24): a team whose table entry has a "studio"
  # list opens one session per responsibility beside its own, which is the
  # relayeur. A team without one (A1 to A6) never reaches this.
  if [ $rc -eq 0 ] && [ -n "$session" ] && [ -x "$studio" ] && "$studio" a-un-studio "$1"; then
    if [ $dry -eq 1 ]; then
      "$studio" ouvrir "$1" "$session" --dry-run
    else
      "$studio" ouvrir "$1" "$session"
    fi
  fi
  return $rc
}

# asgox <A1-A7> <short-name> ["prompt"]: start a Codex thread (ASGO's twin)
# Ajouté le 2026-11-28. Contrairement à asgo (Claude, tmux + mct), asgox crée
# un fil Codex dans le démon app-server local (contrôle à distance activé) :
# le fil apparaît dans l'app ChatGPT (cet hôte) et son titre est
# <équipe>X-<short-name> — le X collé à l'équipe marque Codex vs Claude.
# Le threadId est le « handle » : il est inscrit dans
# ~/.miadi/session-registry.jsonl et envoyé par courriel via asgo-notify
# (--tool codex), en arrière-plan, sans jamais bloquer le lancement.
asgox() {
  local dir title short out rc tid agent sandbox instr prompt="" attach="" word dry=0
  local teams="$ASSEMBLY_TEAMS_HOME/bin/asgo-teams"
  local launch="${ASCO_LAUNCH:-$ASSEMBLY_TEAMS_HOME/bin/asco-launch}"
  local -a extra=() plan=()
  case "${1:-}" in
    -h|--help|"")
      cat <<'ASGOX_AIDE'
asgox : ouvre un fil Codex dans le démon local (visible dans ChatGPT), et une
        session tmux du même nom où Codex suit ce fil, comme asgo.
        Famille : asgo = Claude, asgox = Codex (X), asgoh = Hermes (H).

UTILISATION
  asgox <équipe> <nom-court> ["premier message"] [-a] [--dry-run]

ASGOX_AIDE
      printf '  <équipe>       %s — même dossier que l'"'"'équipe asgo\n' "$("$teams" choices fr)"
      cat <<'ASGOX_AIDE'
  <nom-court>    sans espace; le titre complet devient <équipe>X-<nom-court>
  "premier message"  facultatif; envoyé comme premier tour du fil
  --dry-run      montrer ce qui serait ouvert, sans rien ouvrir
  -a             entrer dans la session tmux tout de suite. Sans -a, elle
                 démarre en arrière-plan et tu restes où tu es.

CE QUE FAIT asgox
  1. Il crée le fil Codex dans le dossier de l'équipe, avec l'agent de
     l'équipe comme instructions, et le titre <équipe>X-<nom-court>.
  2. Il ouvre une session tmux de ce nom, marquée de l'équipe, où
     « codex resume » rejoint ce même fil : ce que tu y écris, l'app
     ChatGPT le voit, et l'inverse.
  3. Il inscrit le fil dans ~/.miadi/session-registry.jsonl et envoie
     un courriel à l'adresse de la config.

EXEMPLE
  asgox A5 handle-test-261128 "Test. Ne fais rien, réponds READY."
ASGOX_AIDE
      return 0 ;;
  esac
  _assembly_dry "$@" && { dry=1; plan=(--dry-run); }
  # The team's folder, from the personal table.
  if ! "$teams" agent "$1" >/dev/null; then
    echo "asgox: $("$teams" choices en)" >&2
    return 2
  fi
  dir=$("$teams" workspace "$1" "${plan[@]}") || return $?
  short="${2:-}"
  # The title is <team>X-<name>, with the team once: asgox A1 A1-studio and
  # asgox A1 A1X-studio both give A1X-studio, like asgox A1 studio.
  if [[ ${short,,} == "${1,,}x-"* ]]; then short=${short:${#1}+2}
  elif [[ ${short,,} == "${1,,}-"* ]]; then short=${short:${#1}+1}
  fi
  for word in "${@:3}"; do
    case "$word" in
      -a) attach=1 ;;
      --dry-run) ;;   # read above
      *)  [ -z "$prompt" ] && prompt=$word ;;
    esac
  done
  if [ -z "$short" ]; then
    echo "asgox: il faut un nom court (asgox <équipe> <nom-court>)" >&2
    return 2
  fi
  title="$1X-$short"
  # The team's agent, as in asgo: its persona (agents/<agent>.md, header left
  # out) becomes the thread's developer instructions, and the table's
  # "codex": {"sandbox"} its sandbox. No persona: a plain Codex thread.
  agent=$("$teams" agent "$1")
  instr=$(mktemp)
  if [ -n "$agent" ] && "$ASSEMBLY_TEAMS_HOME/bin/asgo-agents" body "$agent" > "$instr" 2>/dev/null && [ -s "$instr" ]; then
    extra+=(--instructions-file "$instr")
  else
    echo "asgox: pas de persona pour $1, fil Codex sans instructions d'équipe" >&2
  fi
  sandbox=$("$teams" codex-sandbox "$1")
  [ -n "$sandbox" ] && extra+=(--sandbox "$sandbox")
  # A dry run asks asco-launch for its request and stops there: no thread, no tmux
  # session, no bell. Until 2026-12-29 asgox read --dry-run as the first message.
  if [ $dry -eq 1 ]; then
    "$launch" --title "$title" --cwd "$dir" "${extra[@]}" ${prompt:+--prompt "$prompt"} --dry-run
    rc=$?
    rm -f "$instr"
    [ $rc -eq 0 ] && echo "asgox: essai à blanc, fil et session tmux $title non ouverts"
    return $rc
  fi
  if [ -n "$prompt" ]; then
    out=$("$launch" --title "$title" --cwd "$dir" "${extra[@]}" --prompt "$prompt")
  else
    out=$("$launch" --title "$title" --cwd "$dir" "${extra[@]}")
  fi
  rc=$?
  rm -f "$instr"
  if [ $rc -ne 0 ]; then
    echo "asgox: échec de la création du fil $title" >&2
    return $rc
  fi
  tid=$(printf '%s' "$out" | python3 -c 'import sys, json; print(json.load(sys.stdin)["threadId"])' 2>/dev/null)
  echo "asgox: fil Codex « $title »${agent:+, agent $agent}${sandbox:+, bac à sable $sandbox}"
  echo "threadId: $tid"
  # asgo-notify (--tool codex): PUSH the thread handle to the configured recipient.
  # Backgrounded and fail-silent: never breaks or delays the launch.
  if [ -n "$tid" ] && command -v asgo-notify >/dev/null 2>&1; then
    ( asgo-notify --session "$title" --team "$1" --agent codex --cwd "$dir" --source asgox --tool codex --thread-id "$tid" >/dev/null 2>&1 & )
  fi
  # Same as asgo: a tmux session named after the thread, on the team, where the
  # Codex terminal joins that thread through Codex's shared background server
  # (codex resume runs through it unless --no-daemon), so the session and the
  # ChatGPT app show one thread.
  if [ -n "$tid" ]; then
    MIADI_TEAMS_FILE=~/.config/assembly/teams.json \
      _assembly_mct new "$1" "$title" --cwd "$dir" --launch "codex resume $tid" --no-name -d ${attach:+-a} \
      || echo "asgox: le fil existe, mais pas sa session tmux $title" >&2
  fi
  return 0
}

# asgoh <A1-A7> <short-name> [-a|--dry-run]: start a Hermes-native Assembly
# seat. It intentionally does not install a Claude agent or reuse a Codex
# thread: the default Hermes profile stays native and receives the selected
# Assembly persona only as a process-scoped system prompt.
asgoh() {
  local team="${1:-}" agent dir short session persona source source_q tmux_target_q model="" model_q toolsets="" toolsets_q launch rc word dry=0 attach=""
  local teams="$ASSEMBLY_TEAMS_HOME/bin/asgo-teams"
  local -a mct_args=() plan=()
  case "${1:-}" in
    -h|--help|"")
      cat <<'ASGOH_AIDE'
asgoh : ouvre un siège Hermes natif pour une équipe.
        Famille : asgo = Claude, asgox = Codex (X), asgoh = Hermes (H).

UTILISATION
  asgoh <équipe> <nom-court> [-a] [--dry-run]

Le titre devient <équipe>H-<nom-court>. asgoh garde le profil Hermes par
défaut, charge la persona de l'équipe pour ce seul siège, et n'emploie jamais
les identifiants, les options Remote Control ou les agents de Claude.
ASGOH_AIDE
      return 0 ;;
  esac
  if ! agent=$("$teams" agent "$team"); then
    echo "asgoh: $("$teams" choices en)" >&2
    return 2
  fi
  _assembly_dry "$@" && plan=(--dry-run)
  dir=$("$teams" workspace "$team" "${plan[@]}") || return $?
  short="${2:-}"
  if [[ ${short,,} == "${team,,}h-"* ]]; then
    short=${short:${#team}+2}
  elif [[ ${short,,} == "${team,,}-"* ]]; then
    short=${short:${#team}+1}
  fi
  if [ -z "$short" ]; then
    echo "asgoh: il faut un nom court (asgoh <équipe> <nom-court>)" >&2
    return 2
  fi
  shift 2
  while [ $# -gt 0 ]; do
    word=$1
    case "$word" in
      -a) attach=1; shift ;;
      --dry-run) dry=1; shift ;;
      --model|--toolsets)
        if [ $# -lt 2 ] || [ -z "${2:-}" ]; then
          echo "asgoh: $word exige une valeur" >&2
          return 2
        fi
        if [ "$word" = "--model" ]; then model=$2; else toolsets=$2; fi
        shift 2 ;;
      *) echo "asgoh: option inconnue: $word" >&2; return 2 ;;
    esac
  done
  if ! persona=$("$ASSEMBLY_TEAMS_HOME/bin/asgo-agents" body "$agent") || [ -z "$persona" ]; then
    echo "asgoh: pas de persona pour $team" >&2
    return 3
  fi
  session="$team"H-"$short"
  source="asgo-hermes:$session"
  printf -v source_q '%q' "$source"
  printf -v tmux_target_q '%q' "=$session:"
  launch="tmux set-option -t $tmux_target_q @asgo-tool hermes; tmux set-option -t $tmux_target_q @asgo-hermes-source $source_q; exec hermes"
  if [ -n "$model" ]; then
    printf -v model_q '%q' "$model"
    launch+=" --model $model_q"
  fi
  launch+=" --skills assembly-hermes-seat --pass-session-id chat"
  if [ -n "$toolsets" ]; then
    # Names joined by commas, so the launch line carries them as written:
    # printf %q would escape each comma (terminal\,file).
    if [[ ! $toolsets =~ ^[A-Za-z0-9_-]+(,[A-Za-z0-9_-]+)*$ ]]; then
      echo "asgoh: --toolsets attend des noms séparés par des virgules: $toolsets" >&2
      return 2
    fi
    launch+=" --toolsets $toolsets"
  fi
  launch+=" --source $source_q"
  # --no-name is essential: otherwise mct appends Claude Code's -n <session>.
  mct_args=(new "$team" "$session" --cwd "$dir" --launch "$launch" --no-name -d)
  [ -n "$attach" ] && mct_args+=(-a)
  mct_args+=(--env "HERMES_EPHEMERAL_SYSTEM_PROMPT=$persona")
  [ "$dry" -eq 1 ] && mct_args+=(--dry-run)
  # The rendered table, as asgo and asgox give mct: folders written in full.
  MIADI_TEAMS_FILE=~/.config/assembly/teams.json _assembly_mct "${mct_args[@]}"
  rc=$?
  if [ $rc -eq 0 ] && [ $dry -eq 0 ] && command -v asgo-notify >/dev/null 2>&1; then
    ( asgo-notify --session "$session" --team "$team" --agent "$agent" --cwd "$dir" \
        --source asgoh --tool hermes --hermes-session-source "$source" >/dev/null 2>&1 & )
  fi
  return $rc
}

# The names until 2026-12-18 (D10). They still work: one line on stderr says the
# new name, and arguments, output and exit code stay those of the new command.
asco() { echo "asco s'appelle maintenant asgox : je le lance." >&2; asgox "$@"; }
ashe() { echo "ashe s'appelle maintenant asgoh : je le lance." >&2; asgoh "$@"; }

# _assembly_draft_args <asgo|asgox> <draft name> [team] [-d]: read a draft's words.
_assembly_draft_args() {
  local wrapper=$1 draft=$2 detach=0 team="" word
  shift 2
  for word in "$@"; do
    case "$word" in
      -d) detach=1 ;;
      -*) echo "$draft: $draft [<équipe>] [-d]" >&2; return 2 ;;
      *)  if [ -n "$team" ] || ! "$ASSEMBLY_TEAMS_HOME/bin/asgo-teams" agent "$word" >/dev/null 2>&1; then
            echo "$draft: $draft [$("$ASSEMBLY_TEAMS_HOME/bin/asgo-teams" choices fr)] [-d]" >&2
            return 2
          fi
          team=$word ;;
    esac
  done
  _assembly_draft "$wrapper" "$draft" "$detach" "$team"
}

# asdraft [team] [-d]: prepare an asgo line without sending it (asxdraft: an asgox line).
# Named after mctdraft (scripts/fn_miadi.sh of the Miadi project, see README).
asdraft() {
  case "${1:-}" in
    -h|--help)
      cat <<'ASDRAFT_AIDE'
asdraft : prépare une ligne asgo sans la lancer.

UTILISATION
  asdraft [<équipe>] [-d]

  Ouvre une session tmux à elle et y tape le début d'une ligne asgo, avec
  « -<minute> » après le curseur, sans Entrée :
    asdraft A1   tape « asgo A1 » : écris le sujet, la ligne devient
                 asgo A1 sujet-<minute> et la session A1-sujet-<minute>.
                 Brouillon dans la session asdraft-A1-<minute>.
    asdraft      tape « asgo A » : écris le chiffre de l'équipe, un espace
                 et le nom. Session asdraft-<minute>.
  Entrée lance la session de l'équipe. Jusque-là, tide garde la ligne,
  même après un redémarrage (tide drafts list).
  L'identifiant de la session Claude est choisi dès maintenant : le
  registre le note au lancement.
  Un second asdraft dans la même minute revient à ce brouillon.

  -d   crée le brouillon sans y entrer.
ASDRAFT_AIDE
      return 0 ;;
  esac
  _assembly_draft_args asgo asdraft "$@"
}

asxdraft() {
  case "${1:-}" in
    -h|--help)
      cat <<'ASXDRAFT_AIDE'
asxdraft : prépare une ligne asgox (un fil Codex) sans la lancer.

UTILISATION
  asxdraft [<équipe>] [-d]

  Ouvre une session tmux à elle et y tape le début d'une ligne asgox, avec
  « -<minute> » après le curseur, sans Entrée :
    asxdraft A1  tape « asgox A1 » : écris le nom court, la ligne devient
                 asgox A1 sujet-<minute> et le fil A1X-sujet-<minute>.
    asxdraft     tape « asgox A » : écris le chiffre de l'équipe, un espace
                 et le nom court.
  Entrée crée le fil Codex. Jusque-là, tide garde la ligne, même après
  un redémarrage (tide drafts list).
  Un second asxdraft dans la même minute revient à ce brouillon.

  -d   crée le brouillon sans y entrer.
ASXDRAFT_AIDE
      return 0 ;;
  esac
  _assembly_draft_args asgox asxdraft "$@"
}
