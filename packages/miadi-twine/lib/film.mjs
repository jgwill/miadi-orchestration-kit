// What a film file and a cue file say of themselves. Read, never changed.
import { createHash } from "node:crypto";
import { closeSync, createReadStream, openSync, readSync, statSync } from "node:fs";

export async function digestOf(path) {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  return hash.digest("hex");
}

/** The length an MP4 file writes in its own header (moov, mvhd), in seconds. */
export function measuredSeconds(path) {
  const fd = openSync(path, "r"), size = statSync(path).size;
  const read = (at, n) => { const b = Buffer.alloc(n); readSync(fd, b, 0, n, at); return b; };
  try {
    const find = (from, to, name) => {
      for (let at = from; at + 8 <= to; ) {
        const head = read(at, 16), small = head.readUInt32BE(0);
        const length = small === 1 ? Number(head.readBigUInt64BE(8)) : small || to - at;
        if (head.toString("latin1", 4, 8) === name) return { from: at + (small === 1 ? 16 : 8), to: at + length };
        if (length < 8) break;
        at += length;
      }
      return null;
    };
    const moov = find(0, size, "moov"), mvhd = moov && find(moov.from, moov.to, "mvhd");
    if (!mvhd) return null;
    const b = read(mvhd.from, 32);
    return b[0] === 1 ? Number(b.readBigUInt64BE(24)) / b.readUInt32BE(20) : b.readUInt32BE(16) / b.readUInt32BE(12);
  } finally { closeSync(fd); }
}

const seconds = (stamp) => stamp.split(":").reduce((total, part) => total * 60 + Number(part), 0);
/** The phrases of a cue file, in the manifest's fields. `reperes` is the pilots' form, `webvtt` a caption file in film time. */
export const CUE_FORMATS = {
  reperes: (text) => JSON.parse(text).phrases.map((p) => ({ id: p.id, start_s: p.de, end_s: p.a, ...(p.voix ? { voice: p.voix } : {}), text: p.texte })),
  webvtt: (text) => text.replace(/\r\n?/g, "\n").split(/\n{2,}/).flatMap((block) => {
    const m = /^(?:(\S+)\n)?((?:\d+:)?\d\d:\d\d\.\d{3}) --> ((?:\d+:)?\d\d:\d\d\.\d{3})[^\n]*\n([\s\S]+)$/.exec(block.trim());
    return m ? [{ id: m[1], start_s: Math.round(seconds(m[2]) * 1000) / 1000, end_s: Math.round(seconds(m[3]) * 1000) / 1000, text: m[4].replace(/\n/g, " ").trim() }] : [];
  }),
};
