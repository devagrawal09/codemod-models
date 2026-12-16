import { parseRedirect } from "@tanstack/react-router";
import { createClientRpc } from "@tanstack/react-start/client-rpc";
import { setServerCallback } from "@vitejs/plugin-rsc/browser";
import { readActionReferenceId } from "./action-reference-id";
import { serverAction, type ActionResult } from "./actions";

export function registerActionReference<T>(action: T, _id: string | undefined, _arity: number): T {
  return action;
}

let installed = false;
export function installActionCallback(): void {
  if (installed) return;
  installed = true;
  // The generated router owns this callback. Preserve a callback installed by
  // another integration for any references it registered itself.
  const previous = (globalThis as typeof globalThis & {
    __viteRscCallServer?: Parameters<typeof setServerCallback>[0];
  }).__viteRscCallServer;
  setServerCallback(async (reference, args) => {
    const target = readActionReferenceId(reference);
    if (!target) {
      if (previous) return previous(reference, args);
      throw new Error("Unsupported Flight action reference");
    }
    // No additional action endpoint: keep Start's existing RPC IDs, POST
    // transport, visibility checks, request context and server middleware.
    const rpc = createClientRpc(target.id);
    const execute = serverAction<(...args: unknown[]) => Promise<unknown>>(async ({ data }) => {
      const response = await rpc({ method: "POST", data }) as { result: ActionResult } | { error: unknown };
      if ("error" in response) throw parseRedirect(response.error) ?? response.error;
      return response.result;
    }, target.arity);
    return execute(...args);
  });
}
