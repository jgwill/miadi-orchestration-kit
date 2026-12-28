#!/usr/bin/env bash
# Classifier from the Claude plugin, applied only to the response body. Every
# call with findings is indexed, but repeat notices stay out of the conversation.
umask 077
harness=$1 dir=$2
case "$harness" in pi|codex) ;; *) exit 1 ;; esac
input=$(cat)
findings=$(jq -r '.tool_response | if type == "string" then . else tojson end' <<< "$input" | perl -e '
    use strict; use warnings; no warnings "utf8";
    local $/; my $text = <STDIN> // "";
    sub entropy {
        my ($v) = @_; my %n; $n{$_}++ for split //, $v;
        my $h = 0; my $len = length $v;
        for (values %n) { my $p = $_ / $len; $h -= $p * log($p) / log(2); }
        return $h;
    }
    sub fixture {
        my ($v) = @_;
        return 1 if $v =~ /test|fake|example|dummy|sample|fixture|placeholder|redacted|changeme/i;
        my $lc = lc $v; my ($asc, $same) = (1, 1);
        for my $i (1 .. length($lc) - 1) {
            my ($p, $q) = (ord(substr($lc, $i - 1, 1)), ord(substr($lc, $i, 1)));
            $asc  = $q == $p + 1 ? $asc + 1 : 1;
            $same = $q == $p     ? $same + 1 : 1;
            return 1 if $asc >= 6 || $same >= 6;
        }
        return entropy($v) < 3.0;
    }
    sub prefix { my ($v) = @_; substr($v, 0, length($v) >= 7 ? 6 : 4) . "***" }

    # held: the values of the credentials in this environment.
    my @held;
    for my $n (sort keys %ENV) {
        next unless $n =~ /TOKEN|SECRET|PASSW(?:OR)?D|API_?KEY|ACCESS_?KEY|PRIVATE_?KEY|CREDENTIAL|_PAT$|AUTH(?!OR)/i;
        next if $n =~ /(?:_SOCK|_FILE|_PATH|_DIR|_HOST|_PORT|_URL|_URI|_NAME|_USER|_ID|AUTHORITY|_CHECK)$/i;
        my $v = $ENV{$n};
        next if length($v) < 12 || $v =~ m{^[/~.]} || $v =~ /\s/ || $v =~ m{^[a-z+]+://}i;
        my $at = index($text, $v);
        next if $at < 0;
        push @held, $v;
        print "held\t$n\n";
    }
    my $is_held = sub { my ($v) = @_; for (@held) { return 1 if index($v, $_) >= 0 || index($_, $v) >= 0 } 0 };

    # shaped: the patterns that name a credential by its own shape (the strong ones in
    # secret_capture_sanitizer.sh), each starting after a non-alphanumeric character.
    my $lb = qr/(?:(?<![A-Za-z0-9])|(?<=\\[nrtbf]))/;
    my @shapes = (
        ["AWS access key",     qr/$lb((?:AKIA|ASIA)[0-9A-Z]{16})(?![A-Za-z0-9])/],
        ["GitHub token",       qr/$lb(gh[pousr]_[A-Za-z0-9_]{20,})/],
        ["GitHub token",       qr/$lb(github_pat_[A-Za-z0-9_]{20,})/],
        ["GitLab token",       qr/$lb(glpat-[A-Za-z0-9_-]{18,})/],
        ["Anthropic key",      qr/$lb(sk-ant-[A-Za-z0-9_-]{20,})/],
        ["OpenAI key",         qr/$lb(sk-(?!ant-)[A-Za-z0-9_-]{20,})/],
        ["Slack token",        qr/$lb(xox[baprs]-[A-Za-z0-9-]{10,})/],
        ["Google API key",     qr/$lb(AIza[0-9A-Za-z_-]{35})/],
        ["Google OAuth token", qr/$lb(ya29\.[0-9A-Za-z_-]{20,})/],
        ["Hugging Face token", qr/$lb(hf_[A-Za-z0-9]{20,})/],
        ["npm token",          qr/$lb(npm_[A-Za-z0-9]{30,})/],
        ["Stripe key",         qr/$lb((?:sk|pk|rk)_live_[A-Za-z0-9]{20,})/],
        ["DigitalOcean token", qr/$lb(dop_v1_[A-Za-z0-9]{32,})/],
        ["Shopify token",      qr/$lb(shpat_[A-Za-z0-9]{32,})/],
        ["Miadi person token", qr/$lb(mwt_[A-Za-z0-9_-]{32,})/],
        ["Miadi reader token", qr/$lb(mr_[A-Za-z0-9]{32,})/],
        ["Perplexity key",     qr/$lb(pplx-[A-Za-z0-9]{20,})/],
        ["Groq key",           qr/$lb(gsk_[A-Za-z0-9]{20,})/],
        ["xAI key",            qr/$lb(xai-[A-Za-z0-9]{20,})/],
        ["Tavily key",         qr/$lb(tvly-[A-Za-z0-9-]{20,})/],
        ["NVIDIA key",         qr/$lb(nvapi-[A-Za-z0-9_-]{20,})/],
        ["Together key",       qr/$lb(tgp_v1_[A-Za-z0-9_-]{20,})/],
        ["Replicate token",    qr/$lb(r8_[A-Za-z0-9]{30,})/],
        ["Firecrawl key",      qr/$lb(fc-[a-f0-9]{32})/],
        ["Voyage key",         qr/$lb(pa-(?=[A-Za-z0-9_-]*[0-9])(?=[A-Za-z0-9_-]*[A-Z])[A-Za-z0-9_-]{40,})/],
        ["sk_ key",            qr/$lb(sk_(?!live_)(?=[A-Za-z0-9_-]*[0-9])[A-Za-z0-9_-]{32,})/],
        ["E2B key",            qr/$lb(e2b_[a-f0-9]{32,})/],
        ["Context7 key",       qr/$lb(ctx7sk-[A-Za-z0-9-]{20,})/],
        ["Pinecone key",       qr/$lb(pcsk_[A-Za-z0-9_]{20,})/],
        ["LangSmith key",      qr/$lb(lsv2_[a-z]{2}_[A-Za-z0-9_]{20,}|ls__[A-Za-z0-9]{20,})/],
        ["PostHog key",        qr/$lb(ph[xsar]_[A-Za-z0-9]{30,})/],
        ["Gemini key",         qr/$lb(AQ\.[A-Za-z0-9_-]{35,})/],
        ["Google OAuth client secret", qr/$lb(GOCSPX-[A-Za-z0-9_-]{20,})/],
        ["Cloudflare token",   qr/$lb(cf(?:ut|at|k)_[A-Za-z0-9_-]{30,})/],
        ["Vercel token",       qr/$lb(vercel_blob_rw_[A-Za-z0-9_]{20,}|vc[piakr]_[A-Za-z0-9]{24,})/],
        ["v0 key",             qr/$lb(v1:[A-Za-z0-9]{20,}:[A-Za-z0-9]{20,})/],
        ["Neon credential",    qr/$lb(npg_[A-Za-z0-9]{10,}|napi_[a-z0-9]{30,})/],
        ["Supabase key",       qr/$lb(sbp_[a-f0-9]{40,}|sb_secret_[A-Za-z0-9_-]{20,})/],
        ["QStash token",       qr/$lb(eyJVc2VySUQi[A-Za-z0-9+\/=]{20,})/],
        ["Docker Hub token",   qr/$lb(dckr_[a-z]+_[A-Za-z0-9_-]{20,})/],
        ["PyPI token",         qr/$lb(pypi-Ag[A-Za-z0-9_-]{50,})/],
        ["Tailscale key",      qr/$lb(tskey-[a-z]+-[A-Za-z0-9-]{16,})/],
        ["Notion token",       qr/$lb(ntn_[A-Za-z0-9]{30,}|secret_[A-Za-z0-9]{40,})/],
        ["Airtable token",     qr/$lb(pat[A-Za-z0-9]{14}\.[a-f0-9]{64})/],
        ["Figma token",        qr/$lb(figd_[A-Za-z0-9_-]{20,})/],
        ["Linear key",         qr/$lb(lin_api_[A-Za-z0-9]{30,})/],
        ["Slack app token",    qr/$lb(xapp-[A-Za-z0-9-]{20,})/],
        ["SendGrid key",       qr/$lb(SG\.[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{16,})/],
        ["Dropbox token",      qr/$lb(sl\.[A-Za-z0-9._-]{100,})/],
        ["webhook secret",     qr/$lb(wh?sec_[A-Za-z0-9+\/=_-]{24,})/],
        ["ntfy token",         qr/$lb(tk_[a-z0-9]{29})(?![A-Za-z0-9])/],
        ["Minobimaadizidaa key", qr/$lb(gv_[A-Za-z0-9]{32,})/],
        ["stpb token",         qr/$lb(stpb_[A-Za-z0-9_-]{32,}|[A-Za-z0-9+\/]{48}OjE[345][A-Za-z0-9+\/]{16}MC4[A-Za-z0-9+\/]{8,}=*)/],
        ["Telegram bot token", qr/$lb([0-9]{8,10}:AA[A-Za-z0-9_-]{33})/],
        ["JWT",                qr/$lb(eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,})/],
    );
    my %seen;
    for my $s (@shapes) {
        my ($kind, $re) = @$s;
        while ($text =~ /$re/g) {
            my $v = $1;
            next if $seen{$v}++ || $is_held->($v) || fixture($v);
            print "shaped\t$kind\t" . prefix($v) . "\n";
        }
    }
    # A password in a URL: named by the URL up to its user, never by any of the password.
    while ($text =~ m{\b([A-Za-z][A-Za-z0-9+.-]*://[^\s/:@"\x27<>]*:)([^\s@/"\x27<>]{3,})@}g) {
        my ($head, $v) = ($1, $2);
        next if $seen{$v}++ || length($v) < 10 || $v =~ /[\$\{\}]/ || $is_held->($v) || fixture($v);
        print "shaped\tURL password\t***\n";
    }
    # A private key block with a body the length of a real key.
    while ($text =~ /-----BEGIN ([A-Z ]*)PRIVATE KEY-----(.*?)-----END [A-Z ]*PRIVATE KEY-----/gs) {
        my ($type, $body) = ($1, $2);
        (my $b64 = $body) =~ s/[^A-Za-z0-9+\/=]//g;
        next if length($b64) < 100 || $is_held->($body) || fixture($b64);
        print "shaped\t${type}private key\t-----BEGIN ${type}PRIVATE KEY-----***\n";
    }
    while ($text =~ /(PuTTY-User-Key-File-[0-9])/g) {
        next if $seen{$1}++;
        print "shaped\tPuTTY private key\t$1***\n";
    }
')
[ -n "$findings" ] || exit 0
ledger="$dir/_${harness}_secret_exposures.jsonl"
if command -v flock >/dev/null; then exec 9>"$dir/.exposures.lock"; flock -w 3 9 || exit 1; fi
# Store credential names and kinds only. The finding itself never enters a notice.
row=$(jq -c --arg at "$(date -Iseconds)" --arg found "$findings" '
    ($found | split("\n") | map(split("\t"))) as $f |
    {session_id, prompt_id, tool_use_id, tool_name, at:$at,
     held: ([$f[] | select(.[0]=="held") | .[1]] | unique),
     shaped: ([$f[] | select(.[0]=="shaped") | {kind:.[1], prefix:.[2]}] | unique)}
    | .action = (if (.held|length)>0 then "rotate" else "check" end)' <<< "$input") || exit 1
keys='[.held[]?, (.shaped[]? | .kind + " " + .prefix)]'
seen='[]'
if [[ -s "$ledger" ]]; then seen=$(jq -sc "map($keys) | add // []" "$ledger") || exit 1; fi
printf '%s\n' "$row" >> "$ledger" || exit 1
jq -r --argjson seen "$seen" "$keys - \$seen | if length>0 then \"Tool output contained a possible credential. Review the exposure ledger for \" + join(\", \") + \".\" else empty end" <<< "$row"
