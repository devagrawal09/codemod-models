import { redirect } from "@tanstack/react-router";
import { createClientRpc } from "@tanstack/react-start/client-rpc";
import { setServerCallback } from "@vitejs/plugin-rsc/browser";
import { readActionReferenceId } from "./action-reference-id";
import { serverAction, type ActionResult } from "./actions";
import { pageLocation } from "./next-page-request";
import { PAGE_LOCATION_HEADER } from "./next/page-headers";

export function registerActionReference<T>(action: T, id: string | undefined, arity: number): T;
export function registerActionReference<T>(action: T): T {
  return action;
}

type Callback = Parameters<typeof setServerCallback>[0];
const callbackKey = "__viteRscCallServer";
const callbacks = globalThis as typeof globalThis & { [callbackKey]?: Callback };
let fallback: Callback | undefined;

const dispatch: Callback = async (reference, args) => {
    const target = readActionReferenceId(reference);
    if (!target) {
      if (fallback) return fallback(reference, args);
      throw new Error("Unsupported Flight action reference");
    }
    // No additional action endpoint: keep Start's existing RPC IDs, POST
    // transport, visibility checks, request context and server middleware.
    const rpc = createClientRpc(target.id);
    const execute = serverAction<(...args: unknown[]) => Promise<unknown>>(async ({ data }) => {
      // This call skips Start's function middleware: send the page the router is on, as it would
      // (src/start/next-page-request.ts), or the server can't tell which page includes the action.
      const page = pageLocation();
      const response = await rpc({ method: "POST", data, ...(page ? { headers: { [PAGE_LOCATION_HEADER]: page } } : {}) }) as { result: ActionResult } | { error: unknown };
      if ("error" in response) {
        const error = response.error;
        if (error && typeof error === "object" && "isSerializedRedirect" in error && error.isSerializedRedirect)
          throw redirect(error as Parameters<typeof redirect>[0]);
        throw error;
      }
      return response.result;
    }, target.arity);
    return execute(...args);
};

export function installActionCallback(): void {
  if (callbacks[callbackKey] === dispatch) return;
  fallback = callbacks[callbackKey];
  // plugin-rsc reads this slot on every call and its setter assigns it. Keep
  // our namespace routed even if another integration registers after hydration.
  const property = Object.getOwnPropertyDescriptor(callbacks, callbackKey);
  if (property?.configurable === false) {
    if (property.writable || property.set) setServerCallback(dispatch);
    return;
  }
  Object.defineProperty(callbacks, callbackKey, {
    configurable: true,
    enumerable: property?.enumerable ?? true,
    get: () => dispatch,
    set: (callback: Callback | undefined) => {
      if (callback !== dispatch) fallback = callback;
    },
  });
}
