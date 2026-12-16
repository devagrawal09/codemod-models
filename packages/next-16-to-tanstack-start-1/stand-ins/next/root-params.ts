import "@tanstack/react-start/server-only";
import { AsyncLocalStorage } from "node:async_hooks";

// Scope the params to the server render, not to a URL guessed from the browser or to shared
// module state. Both SSR and a server function called by a client navigation use this scope.
const renderParams = new AsyncLocalStorage<Record<string, string>>();

export function withRootParams<T>(params: Record<string, string>, render: () => T): T {
  return renderParams.run(params, render);
}

async function readRootParam(name: string): Promise<string> {
  const params = renderParams.getStore();
  if (!params)
    throw new Error(`next/root-params: ${name}() is only available during a page or layout server render, not in route handlers or server actions`);
  return params[name];
}
