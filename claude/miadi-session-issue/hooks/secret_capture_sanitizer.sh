#!/usr/bin/env bash
# Shared sanitizer for agent hook/sessiondata capture.
# Redacts credentials before JSONL/JSON is persisted.

hook_secret_sanitize_stream() {
    if ! command -v perl >/dev/null 2>&1; then
        printf '%s\n' '{"redacted":true,"reason":"secret sanitizer unavailable"}'
        return 0
    fi

    perl -0pe '
        sub redact {
            my ($value) = @_;
            my $keep = length($value) >= 7 ? 6 : (length($value) >= 4 ? 4 : length($value));
            my $head = substr($value, 0, $keep);
            $head =~ s/\\.*//s;  # never half of a JSON escape
            return $head . "***";
        }
        # Where a short prefix may start. The captures are JSON text, where a new line is
        # written \n: the n before the key is no part of a word.
        my $b = qr/(?:(?<![A-Za-z0-9])|(?<=\\[nrtbf]))/;

        s{-----BEGIN [^-]*PRIVATE KEY-----.*?-----END [^-]*PRIVATE KEY-----}{-----BEGIN PRIVATE KEY-----***-----END PRIVATE KEY-----}gs;
        s{PuTTY-User-Key-File-[0-9].*?(?=\\n\\S|$)}{PuTTY-User-Key-File-***}gs;

        s{(AKIA[0-9A-Z]{16})}{redact($1)}ge;
        s{(ASIA[0-9A-Z]{16})}{redact($1)}ge;
        s{(gh[pousr]_[A-Za-z0-9_]{20,})}{redact($1)}ge;
        s{(github_pat_[A-Za-z0-9_]{20,})}{redact($1)}ge;
        s{(glpat-[A-Za-z0-9_-]{18,})}{redact($1)}ge;
        s{$b(sk-ant-[A-Za-z0-9_-]{20,})}{redact($1)}ge;
        s{$b(sk-proj-[A-Za-z0-9_-]{20,})}{redact($1)}ge;
        s{$b(sk-[A-Za-z0-9_-]{20,})}{redact($1)}ge;
        s{(xox[baprs]-[A-Za-z0-9-]{10,})}{redact($1)}ge;
        s{(AIza[0-9A-Za-z_-]{35})}{redact($1)}ge;
        s{(ya29\.[0-9A-Za-z_-]{20,})}{redact($1)}ge;
        s{(hf_[A-Za-z0-9]{20,})}{redact($1)}ge;
        s{(npm_[A-Za-z0-9]{30,})}{redact($1)}ge;
        s{((?:sk|pk|rk)_live_[A-Za-z0-9]{20,})}{redact($1)}ge;
        s{(dop_v1_[A-Za-z0-9]{32,})}{redact($1)}ge;
        s{(shpat_[A-Za-z0-9]{32,})}{redact($1)}ge;
        s{(mwt_[A-Za-z0-9_-]{32,})}{redact($1)}ge;
        s{(mr_[A-Za-z0-9]{32,})}{redact($1)}ge;
        s{(pplx-[A-Za-z0-9]{20,})}{redact($1)}ge;                            # Perplexity
        s{(gsk_[A-Za-z0-9]{20,})}{redact($1)}ge;                             # Groq
        s{(xai-[A-Za-z0-9]{20,})}{redact($1)}ge;                             # xAI
        s{(tvly-[A-Za-z0-9-]{20,})}{redact($1)}ge;                           # Tavily
        s{(nvapi-[A-Za-z0-9_-]{20,})}{redact($1)}ge;                         # NVIDIA
        s{(tgp_v1_[A-Za-z0-9_-]{20,})}{redact($1)}ge;                        # Together
        s{$b(r8_[A-Za-z0-9]{30,})}{redact($1)}ge;                            # Replicate
        s{$b(fc-[a-f0-9]{32})}{redact($1)}ge;                                # Firecrawl
        s{$b(pa-(?=[A-Za-z0-9_-]*[0-9])(?=[A-Za-z0-9_-]*[A-Z])[A-Za-z0-9_-]{40,})}{redact($1)}ge; # Voyage
        s{$b(sk_(?=[A-Za-z0-9_-]*[0-9])[A-Za-z0-9_-]{32,})}{redact($1)}ge;     # ElevenLabs, E2B, Stripe test
        s{$b(e2b_[a-f0-9]{32,})}{redact($1)}ge;                              # E2B
        s{(ctx7sk-[A-Za-z0-9-]{20,})}{redact($1)}ge;                         # Context7
        s{(pcsk_[A-Za-z0-9_]{20,})}{redact($1)}ge;                           # Pinecone
        s{(lsv2_[a-z]{2}_[A-Za-z0-9_]{20,}|ls__[A-Za-z0-9]{20,})}{redact($1)}ge; # LangSmith
        s{(ph[xsar]_[A-Za-z0-9]{30,})}{redact($1)}ge;                        # PostHog
        s{(AQ\.[A-Za-z0-9_-]{35,})}{redact($1)}ge;                           # Gemini
        s{(GOCSPX-[A-Za-z0-9_-]{20,})}{redact($1)}ge;                        # Google OAuth client
        s{(cf(?:ut|at|k)_[A-Za-z0-9_-]{30,})}{redact($1)}ge;                 # Cloudflare
        s{(vercel_blob_rw_[A-Za-z0-9_]{20,}|vc[piakr]_[A-Za-z0-9]{24,})}{redact($1)}ge; # Vercel
        s{$b(v1:[A-Za-z0-9]{20,}:[A-Za-z0-9]{20,})}{redact($1)}ge;           # v0
        s{(npg_[A-Za-z0-9]{10,}|napi_[a-z0-9]{30,})}{redact($1)}ge;          # Neon
        s{(sbp_[a-f0-9]{40,}|sb_secret_[A-Za-z0-9_-]{20,})}{redact($1)}ge;    # Supabase
        s{(eyJVc2VySUQi[A-Za-z0-9+/=]{20,})}{redact($1)}ge;                  # QStash
        s{(dckr_[a-z]+_[A-Za-z0-9_-]{20,})}{redact($1)}ge;                   # Docker Hub
        s{(pypi-Ag[A-Za-z0-9_-]{50,})}{redact($1)}ge;                        # PyPI
        s{(tskey-[a-z]+-[A-Za-z0-9-]{16,})}{redact($1)}ge;                   # Tailscale
        s{(ntn_[A-Za-z0-9]{30,})}{redact($1)}ge;                             # Notion
        s{$b(secret_[A-Za-z0-9]{40,})}{redact($1)}ge;                        # Notion, before ntn_
        s{(pat[A-Za-z0-9]{14}\.[a-f0-9]{64})}{redact($1)}ge;                 # Airtable
        s{(figd_[A-Za-z0-9_-]{20,})}{redact($1)}ge;                          # Figma
        s{(lin_api_[A-Za-z0-9]{30,})}{redact($1)}ge;                         # Linear
        s{(xapp-[A-Za-z0-9-]{20,})}{redact($1)}ge;                           # Slack app
        s{(SG\.[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{16,})}{redact($1)}ge;       # SendGrid
        s{$b(sl\.[A-Za-z0-9._-]{100,})}{redact($1)}ge;                       # Dropbox
        s{(wh?sec_[A-Za-z0-9+/=_-]{24,})}{redact($1)}ge;                     # webhook signing secrets
        s{$b(tk_[a-z0-9]{29})(?![A-Za-z0-9])}{redact($1)}ge;                 # ntfy
        s{$b(gv_[A-Za-z0-9]{32,})}{redact($1)}ge;                            # Minobimaadizidaa
        s{(stpb_[A-Za-z0-9_-]{32,})}{redact($1)}ge;                          # stpb accounts
        s{([A-Za-z0-9+/]{48}OjE[345][A-Za-z0-9+/]{16}MC4[A-Za-z0-9+/]{8,}=*)}{redact($1)}ge; # stpb, no prefix
        s{$b([0-9]{8,10}:AA[A-Za-z0-9_-]{33})}{redact($1)}ge;                # Telegram bot
        s{$b([a-f0-9]{32}\.[A-Za-z0-9_-]{24})(?![A-Za-z0-9_-])}{redact($1)}ge; # Ollama
        s{$b([a-f0-9]{32}-[a-f0-9]{32})(?![A-Za-z0-9])}{redact($1)}ge;       # OANDA
        s{(eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,})}{redact($1)}ge;
        s{\b([A-Za-z][A-Za-z0-9+.-]*://[^\s/:@"\047<>]*:)([^\s@/"\047<>]{3,})(@)}{$1 . redact($2) . $3}ge;
        # HOOK_SECRET_STRONG_ONLY=1 keeps only the patterns that name a credential by its own
        # shape: the alert on tool output (secret_exposure_alert.sh) would fire on ordinary
        # code with the two generic ones below.
        s{$b(define\(\s*\\*["\047][A-Za-z0-9_]*(?i:password|passwd|secret|token|key|salt)[A-Za-z0-9_]*\\*["\047]\s*,\s*\\*["\047])((?:[^"\047\\]|\\[^"\047]){4,})}{$1 . redact($2)}ge unless $ENV{HOOK_SECRET_STRONG_ONLY};
        s{((?i:Bearer\s+))([A-Za-z0-9._~+/=-]{12,})}{$1 . redact($2)}gex;
        s{((?i:(?:api[_-]?key|secret|token|passwd|password|client[_-]?secret|access[_-]?key|private[_-]?key|auth[_-]?token)[A-Za-z0-9_.-]*\b)(?:\\*["\047]|\s)*[:=]\s*(?:\\*["\047])?)([A-Za-z0-9][A-Za-z0-9/_+.\-=~:]{7,})}{$1 . redact($2)}gex unless $ENV{HOOK_SECRET_STRONG_ONLY};
    '
}

hook_secret_sanitize_text() {
    printf '%s' "$1" | hook_secret_sanitize_stream
}

# One record, one line, in one locked append (jgwill/Miadi#1113). The record and its newline were
# two appends, and hooks fired at once by parallel tool calls (a Code Mode script's Promise.all,
# a subagent beside the main thread) wrote between them: two records on one line, then an empty
# one. tests/capture-line-writer.sh holds it.
hook_secret_write_line() {
    local file="$1"
    local text="$2"
    local line
    line="$(hook_secret_sanitize_text "$text")"
    if command -v flock >/dev/null 2>&1; then
        {
            flock -w 5 9 || true
            printf '%s\n' "$line" >&9
        } 9>>"$file"
    else
        printf '%s\n' "$line" >> "$file"
    fi
}

# The whole snapshot written beside it, then renamed over it: a reader never sees half of one.
hook_secret_overwrite_line() {
    local file="$1"
    local text="$2"
    local tmp="$file.tmp.$$.$RANDOM"
    if { hook_secret_sanitize_text "$text"; printf '\n'; } > "$tmp"; then
        mv -f "$tmp" "$file"
    else
        rm -f "$tmp"
    fi
}

hook_secret_sanitize_file_to() {
    local src="$1"
    local dest="$2"
    if [ -f "$src" ]; then
        hook_secret_sanitize_stream < "$src" > "$dest"
    fi
}

hook_secret_self_test() {
    local sample sanitized failed=0
    local openai anthropic github aws slack google hf npm stripe miadi miadi_reader jwt kv bearer pem dburl
    openai="sk-b45abcDEF1234567890""XYZ"
    anthropic="sk-ant-api03-ABCDEFGHIJKLM""NOPQRSTUVWX"
    github="ghp_ABCDefgh1234""IJKLmnop5678QRSTuvwx9012"
    aws="AKIAIOSFODNN7""EXAMPLE"
    slack="xoxb-1234567890-""abcdefghijklmno"
    google="AIzaSyA1234567890abcde""fghijklmnopqrstuvw"
    hf="hf_ABCDEFGHIJKLMNO""PQRSTUVWXYZ123456"
    npm="npm_abcdefghijklmnop""qrstuvwxyz1234567890"
    stripe="sk_live_abcdefghijklm""nopqrstuvwxyz"
    miadi="mwt_Qn5pB2ctOgl0-xY_""abcdefghijklmnopqrstuvwxyz0"
    miadi_reader="mr_ABCDEFGHIJKLMNOPQRST""abcdefghijklmnopqrst"
    jwt="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9"".eyJzdWIiOiIxMjM0NQ.SflKxwRJSMeKKF2QT4fwpMeJ"
    kv="DATABASE_PASSWORD=s3cr3tP4ssw0rdValue"
    bearer="Authorization: Bearer abcdefghijklmnopqrstuvwxyz"
    pem=$'-----BEGIN OPENSSH PRIVATE KEY-----\nsecret-material\n-----END OPENSSH PRIVATE KEY-----'
    dburl="postgres://neondb_owner:npg_Zx81kQ""wPq3Lm@ep-cool-1.neon.tech/neondb"
    sample="$(
        jq -nc \
            --arg openai "$openai" \
            --arg anthropic "$anthropic" \
            --arg github "$github" \
            --arg aws "$aws" \
            --arg slack "$slack" \
            --arg google "$google" \
            --arg hf "$hf" \
            --arg npm "$npm" \
            --arg stripe "$stripe" \
            --arg miadi "$miadi" \
            --arg miadi_reader "$miadi_reader" \
            --arg jwt "$jwt" \
            --arg kv "$kv" \
            --arg bearer "$bearer" \
            --arg pem "$pem" \
            --arg dburl "$dburl" \
            '{dburl:$dburl,openai:$openai,anthropic:$anthropic,github:$github,aws:$aws,slack:$slack,google:$google,hf:$hf,npm:$npm,stripe:$stripe,miadi:("your token is " + $miadi),miadi_reader:$miadi_reader,jwt:$jwt,kv:$kv,bearer:$bearer,pem:$pem}'
    )"
    sanitized="$(hook_secret_sanitize_text "$sample")"

    for raw in "$openai" "$anthropic" "$github" "$aws" "$slack" "$google" "$hf" "$npm" "$stripe" "$miadi" "$miadi_reader" "$jwt" \
        's3cr3tP4ssw0rdValue' 'abcdefghijklmnopqrstuvwxyz' 'secret-material' 'npg_Zx81kQwPq3Lm'; do
        if printf '%s' "$sanitized" | grep -Fq "$raw"; then
            printf 'FAILED: raw secret remained: %s\n' "$raw" >&2
            failed=1
        fi
    done

    printf '%s' "$sanitized" | grep -Fq 'sk-b45***' || { printf 'FAILED: OpenAI prefix redaction missing\n' >&2; failed=1; }
    printf '%s' "$sanitized" | grep -Fq 'ghp_AB***' || { printf 'FAILED: GitHub prefix redaction missing\n' >&2; failed=1; }
    printf '%s' "$sanitized" | grep -Fq 'mwt_Qn***' || { printf 'FAILED: Miadi token prefix redaction missing\n' >&2; failed=1; }
    printf '%s' "$sanitized" | grep -Fq 'DATABASE_PASSWORD=s3cr3t***' || { printf 'FAILED: key/value redaction missing\n' >&2; failed=1; }
    printf '%s' "$sanitized" | grep -Fq 'postgres://neondb_owner:npg_Zx***@ep-cool-1' || { printf 'FAILED: URL password redaction missing\n' >&2; failed=1; }
    printf '%s' "$(hook_secret_sanitize_text "define('DB_PASSWORD', 'Hunter2-Pa55word');")" | grep -Fq "define('DB_PASSWORD', 'Hunter***')" || { printf 'FAILED: PHP define redaction missing\n' >&2; failed=1; }

    # Each vendor shape inside a line, at the start of a line and in quotes, as JSON writes them.
    # Bodies are put together here, so this file holds nothing shaped like a key.
    local mix hex shape json opaque
    mix="Ab3dEf6hIj9kLm2nOp5qRs8tUv1wXy4zCd7g"; hex="0a9b8c7d6e5f40312a3b4c5d6e7f8091"
    opaque="Zq7Wv2Lk9Xt4Bn6M"
    local shapes=("sk-ant-api03-$mix" "sk-proj-$mix" "sk-$mix" "pplx-$mix" "gsk_$mix" "xai-$mix" "tvly-dev-$mix" "nvapi-$mix" \
        "tgp_v1_$mix" "r8_$mix" "fc-$hex" "pa-$mix$mix" "sk_$hex$hex" "e2b_$hex" "ctx7sk-$hex" "pcsk_$mix" "lsv2_pt_$hex" \
        "ls__$hex" "phx_$mix" "AQ.$mix" "GOCSPX-$mix" "cfut_$mix" "vercel_blob_rw_$mix" "vcp_$mix" "v1:$mix:$mix" "npg_$mix" \
        "napi_$hex" "sbp_$hex$hex" "sb_secret_$mix" "eyJVc2VySUQi$mix" "dckr_pat_$mix" "pypi-Ag$mix$mix" "tskey-auth-$mix" \
        "ntn_$mix" "secret_$mix$mix" "pat${mix:0:14}.$hex$hex" "figd_$mix" "lin_api_$mix" "xapp-1-$mix" "SG.$mix.$mix" \
        "sl.u.$mix$mix$mix" "whsec_$mix" "wsec_$hex" "tk_${hex:0:29}" "gv_$mix" "stpb_$hex" \
        "${mix}${mix:0:12}OjE3${mix:0:16}MC4${mix:0:16}" "123456789:AA${mix:0:33}" \
        "$hex.${mix:0:24}" "$hex-$hex" "SOME_API_KEY=\"$opaque\"" "define('DB_PASSWORD', '$opaque')")
    json="$(hook_secret_sanitize_text "$(jq -nc '[$ARGS.positional[] | {a:("see " + . + " there"), b:("one\n" + .), c:("k = \"" + . + "\"")}]' --args -- "${shapes[@]}")")"
    printf '%s' "$json" | jq -e . >/dev/null 2>&1 || { printf 'FAILED: redacted JSON does not parse\n' >&2; failed=1; }
    for shape in "${shapes[@]}"; do
        case "$json" in *"$shape"*) printf 'FAILED: remained: %s\n' "${shape:0:12}" >&2; failed=1 ;; esac
    done
    case "$json" in *"$opaque"*) printf 'FAILED: a quoted value remained\n' >&2; failed=1 ;; esac

    # Ordinary text stays as written.
    for shape in "task-20-long-slug-of-an-episode-title" "sk_buff_fragment_queue_transmit_length" "pa-la-longue-route-du-retour-vers-la-maison-de-campagne" \
        "session 0a9b8c7d-6e5f-4031-2a3b-4c5d6e7f8091" "sha256 $hex$hex" "max_tokens: 4096" "pypi-release-notes" "secret_capture_sanitizer.sh"; do
        [ "$(hook_secret_sanitize_text "$shape")" = "$shape" ] || { printf 'FAILED: ordinary text changed: %s\n' "$shape" >&2; failed=1; }
    done

    if [ "$failed" -eq 0 ]; then
        printf 'secret_capture_sanitizer self-test passed\n'
    fi
    return "$failed"
}

case "${1:-}" in
    --stream)
        hook_secret_sanitize_stream
        ;;
    --self-test)
        hook_secret_self_test
        ;;
esac
