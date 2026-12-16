// next start exits on SIGTERM and SIGINT (143 and 130) once its server has closed and its cleanup ran,
// unless NEXT_MANUAL_SIG_HANDLE is set. Nitro's Node server (srvx) closes the HTTP server on those
// signals but leaves the process running while anything else holds the event loop (a Redis client
// reconnecting, a timer), so a container waits for its stop timeout and is killed. This Nitro plugin
// exits as next start does, in order:
//   1. srvx stops accepting connections and lets the requests in flight finish; Nitro then calls its
//      `close` hook, which is when this plugin goes on (srvx force-closes connections still open after
//      SERVER_SHUTDOWN_TIMEOUT seconds, default 5).
//   2. Work handed to after() (and NextFetchEvent.waitUntil) that is still running gets up to
//      SERVER_SHUTDOWN_TIMEOUT seconds more.
//   3. process.exit(143) for SIGTERM, 130 for SIGINT, from inside this `close` hook: a `close` hook that
//      Nitro calls after this one may not finish.
// Steps 1 and 2 are two budgets one after the other, not one deadline.
// If the `close` hook never comes (srvx's own handler is off under CI or TEST), the process exits
// SERVER_SHUTDOWN_TIMEOUT + 2 seconds after the signal. Written by the Next.js to TanStack Start codemod.

const EXIT_CODES = { SIGINT: 130, SIGTERM: 143 } as const;

/** Work after() started and hasn't finished; next/server's after() adds to it. */
export function pendingAfterWork(): Set<Promise<unknown>> {
  const store = globalThis as typeof globalThis & { __nextToStartAfterWork?: Set<Promise<unknown>> };
  return (store.__nextToStartAfterWork ??= new Set());
}

interface NitroHooks {
  hooks: { hook(name: "close", fn: () => void | Promise<void>): unknown };
}

export function exitOnSignal(nitroApp: NitroHooks, options: { timeoutSeconds?: number } = {}): void {
  if (process.env["NEXT_MANUAL_SIG_HANDLE"]) return;
  const seconds = options.timeoutSeconds ?? (Number.parseInt(process.env["SERVER_SHUTDOWN_TIMEOUT"] || "", 10) || 5);
  let signal: keyof typeof EXIT_CODES | null = null;
  const exit = () => process.exit(EXIT_CODES[signal ?? "SIGTERM"]);
  for (const name of ["SIGTERM", "SIGINT"] as const) {
    process.once(name, () => {
      signal ??= name;
      setTimeout(exit, (seconds + 2) * 1000).unref();
    });
  }
  nitroApp.hooks.hook("close", async () => {
    if (!signal) return;
    const work = [...pendingAfterWork()];
    if (work.length) {
      const deadline = new Promise((resolve) => setTimeout(resolve, seconds * 1000).unref());
      await Promise.race([Promise.allSettled(work), deadline]);
    }
    exit();
  });
}

export default function exitOnSignalPlugin(nitroApp: NitroHooks) {
  if (process.env["NODE_ENV"] === "production") exitOnSignal(nitroApp);
}
