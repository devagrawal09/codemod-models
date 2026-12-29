// Build and install in the parallel lane. Wait for the suite supervisor to
// drain it before starting any timed requests or the browser under test.
import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";

const held = new AsyncLocalStorage();
let previous = Promise.resolve();
export function readQuietToken(file) {
  try { return readFileSync(file, "utf8"); } catch (error) {
    if (error.code !== "ENOENT") throw error;
    return "";
  }
}

export async function withQuietProbe(run) {
  const dir = process.env.SUITE_QUIET_PATH;
  if (!dir || held.getStore()) return run();
  const before = previous;
  let done;
  previous = new Promise((resolve) => { done = resolve; });
  await before;
  const request = join(dir, "request");
  const grant = join(dir, "grant");
  const token = randomUUID();
  try {
    writeFileSync(request, token, { flag: "wx", mode: 0o600 });
    const deadline = Date.now() + 15 * 60 * 1000;
    while (readQuietToken(grant) !== token) {
      if (Date.now() >= deadline) throw new Error("quiet probe did not get a lane");
      await wait(100);
    }
    return await held.run(true, run);
  } finally {
    if (readQuietToken(request) === token) rmSync(request);
    done();
  }
}
