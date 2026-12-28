"""Redact before JSON serialization, so quoted/newline values cannot break the ledger.

Patterns follow the Claude capture sanitizer; this Python implementation is canonical
for Hermes. No credential files are opened and no secret prefixes are retained.
"""

import os
import re

REDACTED = "[REDACTED]"
SENSITIVE = re.compile(
    r"api[_-]?key|secret|password|passwd|credential|authorization|cookie|private[_-]?key|"
    r"(?:access|refresh|auth)[_-]?token|(?:^|_)token$", re.I,
)
# Where a key may start. Tool output is often JSON text, where a new line is written \n:
# the n before the key is no part of a word.
START = r"(?:(?<![A-Za-z0-9])|(?<=\\[nrtbf]))"
SHAPES = re.compile(
    r"-----BEGIN [^-]*PRIVATE KEY-----.*?-----END [^-]*PRIVATE KEY-----|"
    r"PuTTY-User-Key-File-\d[^\n]*(?:\n.*)*|"
    + START + r"(?:"
    r"(?:AKIA|ASIA)[A-Z0-9]{16}\b|"
    r"(?:gh[pousr]_|github_pat_)[A-Za-z0-9_]{20,}|"
    r"glpat-[A-Za-z0-9_-]{18,}|"
    r"sk-(?:ant-|proj-)?[A-Za-z0-9_-]{20,}|"
    r"xox[baprs]-[A-Za-z0-9-]{10,}|"
    r"AIza[A-Za-z0-9_-]{35}|ya29\.[A-Za-z0-9_-]{20,}|"
    r"hf_[A-Za-z0-9]{20,}|npm_[A-Za-z0-9]{30,}|"
    r"(?:sk|pk|rk)_live_[A-Za-z0-9]{20,}|"
    r"(?:dop_v1_|shpat_)[A-Za-z0-9]{32,}|"
    r"(?:mwt_|mr_)[A-Za-z0-9_-]{32,}|"
    r"(?:pplx-|gsk_|xai-)[A-Za-z0-9]{20,}|"                       # Perplexity, Groq, xAI
    r"(?:tvly-|nvapi-|tgp_v1_|ctx7sk-|pcsk_)[A-Za-z0-9_-]{20,}|"  # Tavily, NVIDIA, Together, Context7, Pinecone
    r"r8_[A-Za-z0-9]{30,}|fc-[a-f0-9]{32}|"                       # Replicate, Firecrawl
    r"pa-(?=[A-Za-z0-9_-]*[0-9])(?=[A-Za-z0-9_-]*[A-Z])[A-Za-z0-9_-]{40,}|"  # Voyage
    r"sk_(?=[A-Za-z0-9_-]*[0-9])[A-Za-z0-9_-]{32,}|e2b_[a-f0-9]{32,}|"  # ElevenLabs, E2B
    r"lsv2_[a-z]{2}_[A-Za-z0-9_]{20,}|ls__[A-Za-z0-9]{20,}|"      # LangSmith
    r"ph[xsar]_[A-Za-z0-9]{30,}|"                                 # PostHog
    r"AQ\.[A-Za-z0-9_-]{35,}|GOCSPX-[A-Za-z0-9_-]{20,}|"          # Gemini, Google OAuth client
    r"cf(?:ut|at|k)_[A-Za-z0-9_-]{30,}|"                          # Cloudflare
    r"vercel_blob_rw_[A-Za-z0-9_]{20,}|vc[piakr]_[A-Za-z0-9]{24,}|"  # Vercel
    r"v1:[A-Za-z0-9]{20,}:[A-Za-z0-9]{20,}|"                      # v0
    r"npg_[A-Za-z0-9]{10,}|napi_[a-z0-9]{30,}|"                   # Neon
    r"sbp_[a-f0-9]{40,}|sb_secret_[A-Za-z0-9_-]{20,}|"             # Supabase
    r"eyJVc2VySUQi[A-Za-z0-9+/=]{20,}|"                           # QStash
    r"dckr_[a-z]+_[A-Za-z0-9_-]{20,}|pypi-Ag[A-Za-z0-9_-]{50,}|"  # Docker Hub, PyPI
    r"tskey-[a-z]+-[A-Za-z0-9-]{16,}|"                            # Tailscale
    r"ntn_[A-Za-z0-9]{30,}|secret_[A-Za-z0-9]{40,}|"              # Notion
    r"pat[A-Za-z0-9]{14}\.[a-f0-9]{64}|figd_[A-Za-z0-9_-]{20,}|"  # Airtable, Figma
    r"lin_api_[A-Za-z0-9]{30,}|xapp-[A-Za-z0-9-]{20,}|"           # Linear, Slack app
    r"SG\.[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{16,}|"                # SendGrid
    r"sl\.[A-Za-z0-9._-]{100,}|wh?sec_[A-Za-z0-9+/=_-]{24,}|"     # Dropbox, webhook signing secrets
    r"tk_[a-z0-9]{29}(?![A-Za-z0-9])|"                            # ntfy
    r"gv_[A-Za-z0-9]{32,}|stpb_[A-Za-z0-9_-]{32,}|"               # Minobimaadizidaa, stpb accounts
    r"[A-Za-z0-9+/]{48}OjE[345][A-Za-z0-9+/]{16}MC4[A-Za-z0-9+/]{8,}=*|"  # stpb, no prefix
    r"[0-9]{8,10}:AA[A-Za-z0-9_-]{33}|"                           # Telegram bot
    r"[a-f0-9]{32}\.[A-Za-z0-9_-]{24}(?![A-Za-z0-9_-])|"          # Ollama
    r"[a-f0-9]{32}-[a-f0-9]{32}(?![A-Za-z0-9])|"                  # OANDA
    r"eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,})",
    re.S,
)
URL_PASSWORD = re.compile(r"(\b[A-Za-z][A-Za-z0-9+.-]*://[^\s/:@\"'<>]*:)[^\s@/\"'<>]+(@)")
BEARER = re.compile(r"(\bBearer\s+)[A-Za-z0-9._~+/=-]+", re.I)
ASSIGNMENT = re.compile(
    r"(\b[A-Za-z0-9_.-]*(?:api[_-]?key|secret|token|passwd|password|private[_-]?key)"
    r"[A-Za-z0-9_.-]*\b[\"'\s]*[:=]\s*)(?:\"[^\"]*\"|'[^']*'|[^\s,;}]+)", re.I,
)
PHP_DEFINE = re.compile(
    r"(\bdefine\(\s*[\"'][A-Za-z0-9_]*(?:PASSWORD|PASSWD|SECRET|TOKEN|KEY|SALT)"
    r"[A-Za-z0-9_]*[\"']\s*,\s*)('[^']*'|\"[^\"]*\")", re.I,
)


class Redactor:
    def __init__(self, environ=None):
        env = os.environ if environ is None else environ
        # Only held values, not the environment itself, leave this constructor.
        self.held = sorted({v for k, v in env.items()
                            if SENSITIVE.search(k) and isinstance(v, str) and len(v) >= 8},
                           key=len, reverse=True)

    def text(self, value):
        for secret in self.held:
            value = value.replace(secret, REDACTED)
        value = SHAPES.sub(REDACTED, value)
        value = URL_PASSWORD.sub(lambda m: m[1] + REDACTED + m[2], value)
        value = BEARER.sub(lambda m: m[1] + REDACTED, value)
        value = PHP_DEFINE.sub(lambda m: m[1] + "'" + REDACTED + "'", value)
        return ASSIGNMENT.sub(lambda m: m[1] + REDACTED, value)

    def clean(self, value, depth=0):
        if depth > 64:
            return "[omitted: nesting limit]"
        if isinstance(value, str):
            return self.text(value)
        if value is None or isinstance(value, (bool, int, float)):
            return value
        if isinstance(value, dict):
            return {self.text(str(k)): REDACTED if SENSITIVE.search(str(k))
                    else self.clean(v, depth + 1) for k, v in value.items()}
        if isinstance(value, (list, tuple)):
            return [self.clean(v, depth + 1) for v in value]
        # Never repr() an SDK object; it might contain headers or credentials.
        return "[omitted: non-JSON value]"
