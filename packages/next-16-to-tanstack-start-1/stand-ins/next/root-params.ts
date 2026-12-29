import "@tanstack/react-start/server-only";
import { AsyncLocalStorage } from "node:async_hooks";

// Scope the params to the server render, not to a URL guessed from the browser or to shared
// module state. Both SSR and a server function called by a client navigation use this scope.
const renderParams = new AsyncLocalStorage<Readonly<Record<string, string | undefined>>>();

// A route reads each param from a Record<string, string> (string | undefined under noUncheckedIndexedAccess);
// readRootParam below says which param a render doesn't have.
export function withRootParams<T>(params: Readonly<Record<string, string | undefined>>, render: () => T): T {
  return renderParams.run(params, render);
}

async function readRootParam(name: string): Promise<string> {
  const params = renderParams.getStore();
  if (!params)
    throw new Error(`next/root-params: ${name}() is only available during a page or layout server render, not in route handlers or server actions`);
  const value = params[name];
  // The migration checked that every root param is a dynamic segment of the root layout, so a page render has it.
  if (value === undefined) throw new Error(`next/root-params: ${name} is not a param of this render's root layout`);
  return value;
}
