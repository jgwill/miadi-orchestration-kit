#!/usr/bin/env bash
# asgo-studio answers to its French and its English names, and both do the same thing.
# Each command runs twice, once per language, in two homes of its own; the output, the
# calls to the other programs and the files written must be the same. mct, tmux, tide,
# adb, tilia-fils and jamai-composition are stand-ins on PATH: asgo-studio is a program,
# so a shell function would not reach it. No session opens, nothing is mailed.
set -u
here=$(cd "$(dirname "$0")/.." && pwd)
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
studio="$here/bin/asgo-studio"
fail=0
ok()  { echo "ok   $1"; }
bad() { echo "FAIL $1"; fail=1; }

mkdir -p "$tmp/bin"
stand_in() { { echo '#!/usr/bin/env bash'; echo 'log() { printf "%s" "$1"; shift; printf " [%s]" "$@"; echo; }'; cat; } > "$tmp/bin/$1"; chmod +x "$tmp/bin/$1"; }
stand_in mct <<'S'
log mct "$@" >> "$WORLD/calls"; echo "$3" >> "$WORLD/alive"
S
stand_in tmux <<'S'
[ "$1" = has-session ] && grep -qxF -- "${3#=}" "$WORLD/alive" 2>/dev/null
S
stand_in tide <<'S'
{ log tide "$@"; cat; echo; } >> "$WORLD/calls"; echo "read"
S
stand_in adb <<'S'
[ -e "$WORLD/unplugged" ] && exit 1
case "$1" in get-state) echo device ;; reverse) echo "UsbFfs tcp:8919 tcp:8919" ;; esac
S
stand_in tilia-fils <<'S'
log tilia-fils "$@" >> "$WORLD/calls"; echo "$2 inscrit"
S
stand_in jamai-composition <<'S'
log jamai-composition "$@" >> "$WORLD/calls"
[ "$1" = new ] || exit 0
dir=$2; shift 2
python3 - "$dir" "$@" <<'P'
import json, sys
a = sys.argv[2:]; v = dict(zip(a[::2], a[1::2]))
json.dump({"title": v.get("--title"), "key": v.get("--key"), "bpm": v.get("--bpm")},
          open(sys.argv[1] + "/composition.json", "w"))
P
S
export PATH="$tmp/bin:$PATH" ASSEMBLY_TEAMS_HOME="$here" ASSEMBLY_TEAMS_TABLE="$here/teams/teams.example.json"

for w in fr en; do
  mkdir -p "$tmp/$w/home/assembly/studio" "$tmp/$w/takes"; : > "$tmp/$w/calls"
  printf '%s\n' ASSEMBLY_NOTIFY_TO= ASSEMBLY_LEAD_NAME=Lead ASSEMBLY_LEAD_ID=lead ASSEMBLY_OWNER_NAME=Owner \
    ASSEMBLY_EMOTION_RENDER_TOKEN=test-token ASSEMBLY_STUDIO_ROOT=/studio > "$tmp/$w/config"
done

# in_world <fr|en> <args…>: one run; standard input passes through.
in_world() {
  local w=$1; shift
  env WORLD="$tmp/$w" HOME="$tmp/$w/home" ASSEMBLY_TEAMS_CONFIG="$tmp/$w/config" TILIA_DIR="$tmp/$w/tilia" "$studio" "$@"
}
# What differs between two runs by nature: the home, the session ids, the clock.
same_words() {
  sed -E -e "s#$tmp/(fr|en)#WORLD#g" -e 's/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/UUID/g' \
    -e 's/[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9:.]+(Z|[-+][0-9:]{5})/TIME/g'
}
state() { (cd "$tmp/$1" && cat calls; find home/assembly home/.miadi -type f ! -name '*.log' ! -name '*.lock' 2>/dev/null | LC_ALL=C sort | while read -r f; do echo "== $f"; cat "$f"; done) | same_words; }

# both <exit code> <label> <text on stdin> <French words…> == <English words…>
both() {
  local want=$1 label=$2 text=$3 rf re; shift 3
  local -a f=()
  while [ "$1" != == ]; do f+=("$1"); shift; done; shift
  printf '%s' "$text" | in_world fr "${f[@]}" > "$tmp/fr.out" 2>&1; rf=$?
  printf '%s' "$text" | in_world en "$@" > "$tmp/en.out" 2>&1; re=$?
  if [ $rf = "$want" ] && [ $re = "$want" ] && diff <(same_words < "$tmp/fr.out") <(same_words < "$tmp/en.out") > "$tmp/diff" \
    && diff <(state fr) <(state en) >> "$tmp/diff"; then ok "$label: ${f[0]} = $1, exit $want"
  else bad "$label: ${f[0]} exit $rf, $1 exit $re, wanted $want"; head -20 "$tmp/diff"; fi
}
has() { if grep -qF -- "$2" "$1"; then ok "$3"; else bad "$3"; head -20 "$1"; fi; }

S=A7-duo
both 0 "a team with a studio"    "" a-un-studio A7 == has-studio A7
both 1 "a team without one"      "" a-un-studio A1 == has-studio A1
both 0 "the launch options"      "" options-lancement A7 == launch-options A7
has "$tmp/en.out" "--effort medium" "launch-options prints the effort of the table"
both 0 "the responsibilities"    "" roles A7 == roles A7
[ "$(wc -l < "$tmp/en.out")" = 4 ] && ok "roles prints four lines" || bad "roles"

both 0 "open, dry run"           "" ouvrir A7 $S --dry-run == open A7 $S --dry-run
both 0 "open with a song, dry"   "" ouvrir A7 $S --chanson air --titre "Air de rien" --tonalite Dm --tempo 72 --dry-run \
                                 == open   A7 $S --song    air --title "Air de rien" --key      Dm --tempo 72 --dry-run
has "$tmp/en.out" "--title Air de rien --key Dm --bpm 72" "open --song --title --key --tempo reach jamai-composition"
[ ! -s "$tmp/en/calls" ] && [ ! -d "$tmp/en/home/assembly/studio/a7-duo" ] && ok "a dry run calls nothing and writes nothing" || bad "dry run wrote"
both 1 "status before the studio" "" statut $S == status $S

both 0 "open"                    "" ouvrir A7 $S == open A7 $S
[ "$(grep -c '^mct \[new\] \[A7\] \[A7-duo-' "$tmp/en/calls")" = 4 ] && ok "open starts the four seats" || bad "open: seats"
[ "$(grep -c '"session": "A7-duo-' "$tmp/en/home/.miadi/session-registry.jsonl")" = 4 ] && ok "open rings four bells, kept in the test's own home" || bad "open: bells"
both 0 "open again"              "" ouvrir A7 $S == open A7 $S
has "$tmp/en.out" "tourne déjà" "open leaves running seats alone"
both 0 "status"                  "" statut $S == status $S
has "$tmp/en.out" "A7-duo-tablature" "status lists the seats"

both 0 "song, dry run"           "" chanson $S valse --titre Valse --dry-run == song $S valse --title Valse --dry-run
both 0 "song, every flag"        "" chanson $S valse --titre Valse --tonalite G --tempo 90 --sources "$tmp" \
                                 == song    $S valse --title Valse --key      G --tempo 90 --sources "$tmp"
python3 - "$tmp/en/home/assembly/studio/a7-duo/studio.json" "$tmp" <<'P' && ok "song writes title, key, tempo and sources in studio.json" || bad "song: studio.json"
import json, os, sys
c = json.load(open(sys.argv[1]))["chanson"]
sys.exit([c["titre"], c["tonalite"], c["tempo"], c["sources"]] != ["Valse", "G", "90", os.path.realpath(sys.argv[2])])
P
both 2 "a new song needs a title" "" chanson $S sans-carte == song $S sans-carte
both 0 "the languages mix"       "" chanson $S mixte --title Mixte --tonalite Am == song $S mixte --titre Mixte --key Am

both 0 "send"                    "Joue le pont." envoyer $S partitions == send $S partitions
has "$tmp/en/calls" "tide [message] [A7-duo-partitions] [--file] [-] [--wait] [5]" "send calls tide message on the seat"
has "$tmp/en/home/assembly/studio/a7-duo/journal.jsonl" '"texte": "Joue le pont."' "send writes the request in the journal"
both 2 "send, unknown role"      "x" envoyer $S batterie == send $S batterie
both 2 "send, empty text"        ""  envoyer $S partitions == send $S partitions

# The shelf goes into the song's composition.json, for the portal. The song (valse) and the
# studio (a7-duo) are two folders. The last song named was "mixte": name valse again.
both 0 "song, named again"       "" chanson $S valse == song $S valse
for w in fr en; do
  shelf="$tmp/$w/home/assembly/studio/a7-duo/etagere"
  for f in valse.mp3 valse.mid valse.mp4 page.png page.pdf tele-grille.html tele-grille.png sans-ligne.mp3; do echo "$f" > "$shelf/$f"; done
  printf '%s\n' 'X:1' 'K:G' 'V:1' 'V:2' 'P:A' '[V:1] "^dit"G4 "G"G4 | "Cm/G"G8 |' '[V:2] "Am"A,8 | A,8 |' 'P:B' '[V:1] "D7"D8 |]' > "$shelf/valse.abc"
  cat >> "$shelf/MANIFESTE.md" <<'M'
- 10:00 · 🎼 partitions · page.pdf · la page à imprimer
- 10:00 · 🎼 partitions · page.png · la même en image
- 10:01 · 🎼 partitions · valse.abc · la source
- 10:02 · 🪕 tablature · tele-grille.html · la grille <télé>
- 10:02 · 🪕 tablature · tele-*.png · sa capture
- 27 déc 10:03 · 🪕 tablature · valse.mid · en MIDI
- 27 déc 10:03 · 🪕 tablature · valse.mp3 · le son
- 27 déc 10:04 · 🪕 tablature · valse.mp3 · corrigé
- 27 déc 10:05 · 🪕 tablature · valse.mp4 · le film
M
done
card="$tmp/en/home/assembly/studio/valse/composition.json"
# card <label> <python expression on d, the card, and here, its folder>
card() { if python3 - "$card" "$2" <<'P'
import json, os, sys
d = json.load(open(sys.argv[1])); here = os.path.dirname(sys.argv[1])
names = lambda k: [e["filename"] for e in d.get(k) or []]
sys.exit(not eval(sys.argv[2]))
P
then ok "$1"; else bad "$1"; cat "$card"; fi; }
both 0 "register, dry run"       "" inscrire $S --dry-run == register $S --dry-run
card "a dry run leaves the card as it was" '"clips" not in d'
both 0 "status, before"          "" statut $S == status $S
has "$tmp/en.out" "à inscrire : 3 clips, 2 images, 2 textes, 4 accords, 2 sections" "status says what the card lacks"
both 0 "register"                "" inscrire $S == register $S
has "$tmp/en.out" "sans ligne dans MANIFESTE.md, pas inscrits : sans-ligne.mp3" "register says which file has no line, and leaves it out"
card "the newest on top, in the three fields the portal reads" 'names("clips") == ["valse.mp4", "valse.mp3", "valse.mid"] and names("images") == ["tele-grille.png", "page.png"] and names("texts") == ["MANIFESTE.md", "valse.abc"]'
card "clips and images carry filename, label and addedAt, texts what the portal writes" 'all(set(e) == {"filename", "label", "addedAt"} for e in d["clips"] + d["images"]) and all(set(e) == {"filename", "lang", "label", "source", "content", "addedAt"} for e in d["texts"])'
card "every clip and picture is in the song's folder, by a link to the shelf" 'all(open(os.path.join(here, n)).read() == n + "\n" and os.path.islink(os.path.join(here, n)) for n in names("clips") + names("images"))'
card "a label is the seat and the file's first line; a page's picture says the page, and its PDF" 'd["clips"][1]["label"] == "🪕 le son" and d["images"][0]["label"] == "🪕 la grille ‹télé›" and d["images"][1]["label"] == "🎼 la page à imprimer · à imprimer : etagere/page.pdf"'
card "the chords and the P: parts of the ABC, Cm/G in one piece" 'd["chords"] == ["G", "Cm/G", "Am", "D7"] and [(s["name"], s["chords"]) for s in d["sections"]] == [("A", ["G", "Cm/G"]), ("B", ["D7"])]'
cp "$card" "$tmp/card.before"
both 0 "register again"          "" inscrire $S == register $S
cmp -s "$card" "$tmp/card.before" && ok "a second run changes nothing" || bad "second run"

# What a person did in the portal stays: a clip removed, chords written. The words follow their file.
for w in fr en; do
  python3 - "$tmp/$w/home/assembly/studio/valse" <<'P'
import json, os, sys
p = sys.argv[1] + "/composition.json"; d = json.load(open(p))
d["clips"] = [c for c in d["clips"] if c["filename"] != "valse.mid"]; os.unlink(sys.argv[1] + "/valse.mid")
d["chords"], d["sections"] = ["Em"], []; json.dump(d, open(p, "w"))
P
  echo '% relu' >> "$tmp/$w/home/assembly/studio/a7-duo/etagere/valse.abc"
  echo 'Écoute la valse.' > "$tmp/$w/valse.petit-mot.txt"; echo x > "$tmp/$w/valse.pdf"
done
both 0 "send catches up"         "Encore." envoyer $S partitions == send $S partitions
has "$tmp/en.out" "composition : 1 texte relu, 2 sections, dans" "send says what it wrote in the card"
card "a clip removed in the portal stays out, chords written there stay, the ABC's words follow" '"valse.mid" not in names("clips") and d["chords"] == ["Em"] and len(d["sections"]) == 2 and "% relu" in d["texts"][1]["content"]'
[ -s "$tmp/en/home/assembly/studio/a7-duo/etagere/valse.mid" ] && ok "the portal's Del took the link, the shelf keeps the file" || bad "the shelf lost its file"
fr_en() { local want=$1 label=$2; both "$want" "$label" "" inscrire $S "$tmp/fr/$3" --langue en == register $S "$tmp/en/$3" --lang en; }
fr_en 0 "register a word from elsewhere" valse.petit-mot.txt
card "a petit mot: its words, its language, where it comes from" '[d["texts"][0][k] for k in ("filename", "lang", "label", "content")] == ["valse.petit-mot.txt", "en", "Petit mot · Écoute la valse.", "Écoute la valse.\n"] and d["texts"][0]["source"].endswith("/en/valse.petit-mot.txt")'
fr_en 1 "register a type the portal cannot show" valse.pdf
in_world en register $S "$tmp/en/home/assembly/studio/a7-duo/etagere/valse.mid" >/dev/null; card "a removed clip comes back when it is named" 'names("clips")[0] == "valse.mid"'
in_world fr inscrire $S "$tmp/fr/home/assembly/studio/a7-duo/etagere/valse.mid" >/dev/null
both 2 "register, no such file"  "" inscrire $S rien.mp3 == register $S rien.mp3
grep -qF "asgo-studio inscrire $S" "$tmp/en/calls" && ok "every seat is told to register its files" || bad "primer"

both 0 "tilia, dry run"          "" tilia $S relayeur=m-1 archives=m-2 --dry-run == tilia $S relayeur=m-1 archives=m-2 --dry-run
both 0 "tilia"                   "" tilia $S relayeur=m-1 archives=m-2 == tilia $S relayeur=m-1 archives=m-2
has "$tmp/en/calls" "tilia-fils [ajouter] [A7-duo-archives] [m-2]" "tilia hands each thread to tilia-fils"

# The names are the host's own: the lead's in what the seats read, the host's in the bells.
# A table with a television and an iPad, so every sentence that names someone is there.
mkdir -p "$tmp/names/home/assembly/studio"; : > "$tmp/names/calls"; : > "$tmp/names/unplugged"
printf '%s\n' ASSEMBLY_NOTIFY_TO= 'ASSEMBLY_LEAD_NAME="Ada L."' ASSEMBLY_LEAD_ID=ada ASSEMBLY_HOST_LABEL=grove > "$tmp/names/config"
python3 - "$here/teams/teams.example.json" > "$tmp/devices.json" <<'P'
import json, sys
d = json.load(open(sys.argv[1]))
next(t for t in d["teams"] if t["id"] == "A7")["appareils"] = {"tele": "TV", "enceinte_piano": "Speaker", "ipad": "Tablet"}
print(json.dumps(d))
P
ASSEMBLY_TEAMS_TABLE="$tmp/devices.json" in_world names open A7 A7-names > "$tmp/names.out" 2>/dev/null
[ "$(grep -c "(🎹 A7) de Ada L\., .*« Tablet », devant Ada L\. au piano.*sans le mot de Ada L\." "$tmp/names/calls")" = 4 ] \
  && ok "each seat's first message names the lead of the config" || bad "the lead's name in the first messages"
[ "$(grep -c '"host": "grove"' "$tmp/names/home/.miadi/session-registry.jsonl")" = 4 ] && ok "each bell carries the host's label" || bad "the host in the bells"
has "$tmp/names.out" "demande à Ada L. de brancher Tilia sur grove" "the launch asks the lead to plug Tilia into this host"
! sed "s#$here##g" "$tmp/names/calls" "$tmp/names.out" | grep -qE "Gérico|Jerry|eury" \
  && ok "no one else's name is in what the seats read" || bad "a name written in the program"
mkdir -p "$tmp/noname/home/assembly/studio"; : > "$tmp/noname/calls"; : > "$tmp/noname/config"
in_world noname open A7 A7-noname > "$tmp/noname.out" 2>&1; rc=$?
[ $rc = 2 ] && grep -q "ASSEMBLY_LEAD_NAME" "$tmp/noname.out" && [ ! -s "$tmp/noname/calls" ] && [ ! -e "$tmp/noname/home/assembly/studio/a7-noname" ] \
  && ok "with no lead in the config, open stops before it writes anything (exit 2)" || { bad "no lead: exit $rc"; cat "$tmp/noname.out"; }

# A usage line answers in the language of the name typed; the French ones are the old ones.
says() { local w=$1; shift; [ "$(in_world en "$@" 2>&1)" = "asgo-studio: $w" ] && ok "asgo-studio $*, incomplete: answered under the name typed" || { bad "asgo-studio $*"; in_world en "$@" 2>&1; }; }
says "usage : asgo-studio ouvrir <équipe> <session> [--chanson <nom|dossier> [--titre T] [--tonalite K] [--tempo N] [--sources D]] [--dry-run]" ouvrir
says "usage: asgo-studio open <team> <session> [--song <name|folder> [--title T] [--key K] [--tempo N] [--sources D]] [--dry-run]" open
says "usage : asgo-studio chanson <session> <nom|dossier> [--titre T] [--tonalite K] [--tempo N] [--sources D] [--dry-run]" chanson
says "usage: asgo-studio song <session> <name|folder> [--title T] [--key K] [--tempo N] [--sources D] [--dry-run]" song
says "usage : asgo-studio statut <session>" statut
says "usage: asgo-studio status <session>" status
says "usage : asgo-studio envoyer <session> <rôle>  (le texte sur l'entrée standard)" envoyer
says "usage: asgo-studio send <session> <role>  (the text on standard input)" send
says "usage : asgo-studio inscrire <session> [fichier …] [--langue fr|en] [--dry-run]" inscrire
says "usage: asgo-studio register <session> [file …] [--lang fr|en] [--dry-run]" register
says "--title demande une valeur" song $S air --title

in_world en --help > "$tmp/help"; rc=$?
missing=""; for w in a-un-studio has-studio options-lancement launch-options roles ouvrir open chanson song statut status envoyer send tilia inscrire register \
  --langue --lang --chanson --song --titre --title --tonalite --key --tempo --sources --dry-run; do grep -qE -- "(^|[^a-z-])$w([^a-z-]|$)" "$tmp/help" || missing+=" $w"; done
[ $rc = 0 ] && [ -z "$missing" ] && ok "--help shows every name in both languages" || bad "--help lacks:$missing"
in_world en close $S >/dev/null 2>&1; [ $? = 2 ] && ok "an unknown command: exit 2" || bad "unknown command"
exit $fail
