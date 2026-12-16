// What the person sent with a recording, as phone-capture keeps it beside the take
// (captures/<take>/message.json, the companion.message.sent event of @miadi/companion-message): the
// words they typed and the pictures they added. Read here without the package, because the
// listener runs from the plugin with no dependency. A take from before it has none.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const PICTURE = /^pictures\/\d{1,2}\.(png|jpg|webp|gif)$/;

/** { text, pictures: [{ path, relativePath, name }] }, or null when the take is voice alone. */
export function takeMessage(episodeRoot, takeId) {
  const relative = `captures/${takeId}`;
  let payload;
  try {
    payload = JSON.parse(readFileSync(join(episodeRoot, relative, "message.json"), "utf8")).payload;
  } catch {
    return null;
  }
  const text = typeof payload?.text === "string" ? payload.text.trim() : "";
  const pictures = (Array.isArray(payload?.pictures) ? payload.pictures : [])
    .filter((picture) => typeof picture?.path === "string" && PICTURE.test(picture.path))
    .map((picture) => ({
      path: join(episodeRoot, relative, picture.path),
      relativePath: `${relative}/${picture.path}`,
      ...(typeof picture.name === "string" && picture.name ? { name: picture.name } : {}),
    }))
    .filter((picture) => existsSync(picture.path));
  return text || pictures.length ? { text, pictures } : null;
}

/** What was said and typed, for a reader that takes one text (the Jev check, the next-act model). */
export function withMessage(spoken, message) {
  if (!message) return spoken;
  const count = message.pictures.length;
  return [
    spoken,
    message.text ? `[typed with the recording]\n${message.text}` : "",
    count ? `[${count} picture${count === 1 ? "" : "s"} attached to the recording]` : "",
  ].filter(Boolean).join("\n\n");
}

/** The lines of a wake that carry it. Pictures are named by path, one a line, to be opened with Read. */
export function messageLines(message) {
  if (!message) return [];
  return [
    ...(message.text ? ["Typed with the recording, exact contents:", message.text, ""] : []),
    ...(message.pictures.length
      ? [`Pictures sent with the recording. Open each one with Read before you answer:`, ...message.pictures.map((picture) => `  ${picture.path}${picture.name ? ` (${picture.name})` : ""}`), ""]
      : []),
  ];
}
