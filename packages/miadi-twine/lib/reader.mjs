// The reader's form of a manifest, for one audience (AF1 to AF6 of the Film Companion family), in its RFC 8785 bytes.
export function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") return `{${Object.keys(value).sort().map((k) => `${JSON.stringify(k)}:${canonical(value[k])}`).join(",")}}`;
  return JSON.stringify(value);
}

/** Whether everyone who may read the book may open this source too, as its own `audience` says. */
export const opensToAll = (source, manifest) => source.audience === "public" || (source.audience === "community" && manifest.access.audience === "community");

/** `answer` is the audience answer, or null when nobody was asked. Returns the form and how many sources were left out. */
export function readersForm(manifest, answer = null) {
  const m = structuredClone(manifest);
  const answered = new Map((answer?.sources ?? []).map((s) => [s.id, s.open === "yes"]));
  const opens = (s) => (answer ? answered.get(s.id) === true : opensToAll(s, m));
  const restedOn = new Set(m.passages.flatMap((p) => p.sources));
  const kept = m.sources.filter((s) => opens(s) || (!answer && restedOn.has(s.id)));
  const ids = new Set(kept.map((s) => s.id));
  for (const p of m.passages) {
    if (!p.further) continue;
    p.further = p.further.filter((id) => ids.has(id));
    if (!p.further.length) delete p.further;
  }
  const form = {
    ...m, schema: "miadi.film-companion-reader/1",
    cues: { sha256: m.cues.sha256, time_base: m.cues.time_base },
    access: { audience: m.access.audience },
    sources: kept.map(({ audience, ...source }) => source),
  };
  return { form, leftOut: m.sources.length - kept.length };
}
