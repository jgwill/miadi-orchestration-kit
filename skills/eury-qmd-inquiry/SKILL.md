---
name: eury-qmd-inquiry
description: Load when a task needs knowledge beyond local files — repository memory, cross-instance context, prior waves, runtime/orchestration/multi-host questions — via QMD (hybrid BM25+Vector+LLM search over Guillaume's shared markdown) or EURY. Triggers on "QMD", "EURY", "whispering inquiry", "search the shared knowledge", or any instruction-grounding research ask.
---

> Copied on 2026-12-11 from `/etc/claude-code/skills/eury-qmd-inquiry/` (jgwill/etc-claude-code at `a4165c5`, last changed there in `5fa226e` on 2026-08-17) for jgwill/miadi-orchestration-kit#236. The server plugin `miadi-chronicle-episode-kit` links this copy. The copy in `/etc/claude-code` stays until jgwill/etc-claude-code#28 removes it, and until then the two are kept equal.

# EURY / QMD Knowledge Inquiry

QMD (Query Markup Documents) is a hybrid search engine (BM25 + Vector + LLM) over Guillaume's shared markdown knowledge — a portal where whispers of data are orchestrated into wisdom. EURY-backed inquiry is part of the intended Miadi-Agent capability surface. Use it when a task depends on repository memory, cross-instance context, prior waves, or knowledge outside the immediate checkout — runtime, orchestration, multi-host, and cross-instance context when local files do not answer the question.

STATUS: MAYBE DEPRECATING — to replace or complement with `/workspace/repos/miadisabelle/mia-honcho` (docker: mia-honcho-deriver + mia-honcho-api). Until that lands, the rules below stand.

## Interface order

1. **If `mcp__qmd__*` is in your toolset, USE IT.** The MCP is the canonical interface; whether it wraps a local index or an SSH-remote one is a deployment detail you should not care about. Do not shell out to `qmd`.
2. **Only if the MCP is not registered on this host**, fall back to the legacy SSH script:
   ```bash
   /etc/claude-code/scripts/whispering_inquiry.sh <query|search|vsearch> "your query"
   ```
3. In the Miadi repo, the preferred low-memory command is:
   ```bash
   QMD_LIMIT=4 ./scripts/whispering_inquiry.sh search "query terms" --line-numbers
   ```
   Older wrapper, still available: `./scripts/remote_qmd_query_eury.sh "query terms"`.

## Capacity discipline

Use `query` (the heavy LLM mode) only when remote model capacity is available / EURY has enough model capacity. If EURY reports VRAM or context allocation failures, fall back to `search` rather than retrying heavy LLM modes — do not keep retrying.

## The inquiry bar

For substantial runtime, orchestration, or instruction updates: formulate **several explicit inquiries** and record the useful findings in the final response or a project artifact. For instruction work, **ten focused inquiries is the minimum research bar** when the user asks for EURY grounding.

🌸: Going through the MCP door with questions you actually formed produces an answer the next person can reproduce.
