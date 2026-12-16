// next start exits on SIGTERM and SIGINT (143 and 130) once its server has closed, unless
// NEXT_MANUAL_SIG_HANDLE is set. Nitro's Node server (srvx) closes the HTTP server on those signals
// but leaves the process running while anything else holds the event loop (a Redis client
// reconnecting, a timer), so a container waits for its stop timeout and is killed. This Nitro plugin
// exits as next start does: when no server of the process is listening any more, or after srvx's
// graceful timeout has passed. Written by the Next.js to TanStack Start codemod.

const EXIT_CODES = { SIGINT: 130, SIGTERM: 143 } as const;

/** Whether a server handle (TCP or pipe) is still open in this process. */
function listening(): boolean {
  const info = (process as typeof process & { getActiveResourcesInfo?(): string[] }).getActiveResourcesInfo?.();
  return info ? info.some((kind) => kind === "TCPServerWrap" || kind === "PipeServerWrap") : false;
}

export function exitOnSignal(options: { gracefulSeconds?: number; pollMs?: number } = {}): void {
  if (process.env.NEXT_MANUAL_SIG_HANDLE) return;
  const graceful = options.gracefulSeconds ?? (Number.parseInt(process.env.SERVER_SHUTDOWN_TIMEOUT || "", 10) || 5);
  const poll = options.pollMs ?? 100;
  for (const signal of ["SIGTERM", "SIGINT"] as const) {
    process.once(signal, () => {
      const deadline = Date.now() + (graceful + 1) * 1000;
      const check = () => {
        if (!listening() || Date.now() >= deadline) process.exit(EXIT_CODES[signal]);
        else setTimeout(check, poll).unref();
      };
      // Let the server's own handler start closing first.
      setTimeout(check, poll).unref();
    });
  }
}

export default function exitOnSignalPlugin() {
  if (process.env.NODE_ENV === "production") exitOnSignal();
}
