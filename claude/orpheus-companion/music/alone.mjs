// One at a time on this host, for every process of every account: whoever holds a name works, and the others wait. The name is
// an abstract socket of Linux, which leaves no file and is free again the moment its process ends, however it ends.
import { createServer } from "node:net";
import { setTimeout as sleep } from "node:timers/promises";

const hold = (name) => new Promise((ok, no) => {
  const server = createServer();
  server.once("error", (error) => (error.code === "EADDRINUSE" ? ok(null) : no(error)));
  server.listen({ path: `\0${name}` }, () => ok(server));
});

/** Run `work` while holding `name`. `waits()` is called once when another process holds it, and `signal` ends the wait. */
export async function alone(name, work, { signal, waits = () => {}, every = 500 } = {}) {
  let held = await hold(name);
  if (!held) await waits();
  while (!held) { signal?.throwIfAborted(); await sleep(every); held = await hold(name); }
  try { signal?.throwIfAborted(); return await work(); } finally { await new Promise((done) => { held.close(done); }); }
}
