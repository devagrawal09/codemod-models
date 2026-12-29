import { apisOf, eraOf, type StartApis } from "./apis.ts";

/** A server function to write: the builder chain `createServerFn({ method }).validator(...).handler(...)`. */
export interface ServerFnCode {
  method: "GET" | "POST";
  /** The validator, as code; left out when the function takes no input. */
  validator?: string;
  /** The handler, as code. */
  handler: string;
  /** The local name `createServerFn` is imported under. */
  callee?: string;
}

/** The API names a version of a Start package takes, for code written before the app declares it. */
export function apisFor(version: string, packageName: string): StartApis {
  if (!/^1\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/.test(version)) {
    throw new Error(`apisFor(): expected an exact Start 1.x version, got ${JSON.stringify(version)}`);
  }
  return apisOf(eraOf(packageName, version), version);
}

/**
 * A server function as an expression, with the validator method `apis` names. With a validator the
 * chain breaks before each link, as Start's compiler and its docs write it.
 */
export function serverFnExpression(code: ServerFnCode, apis: Pick<StartApis, "validator">): string {
  const create = `${code.callee ?? "createServerFn"}({ method: ${JSON.stringify(code.method)} })`;
  return code.validator === undefined ? `${create}.handler(${code.handler})` : `${create}\n  .${apis.validator}(${code.validator})\n  .handler(${code.handler})`;
}

/**
 * The value of a file route's `server` option: one handler per HTTP method, each as code
 * (`({ request, params }) => ...`).
 */
export function serverHandlersOption(handlers: readonly (readonly [method: string, handler: string])[]): string {
  const allowed = new Set(["ANY", "GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS", "HEAD"]);
  const written = new Set<string>();
  for (const [method] of handlers) {
    if (!allowed.has(method)) throw new Error(`serverHandlersOption(): unknown Start route method ${JSON.stringify(method)}`);
    if (written.has(method)) throw new Error(`serverHandlersOption(): duplicate method ${method}`);
    written.add(method);
  }
  return `{\n    handlers: {\n${handlers.map(([method, handler]) => `      ${method}: ${handler},\n`).join("")}    },\n  }`;
}

/** Imports and plugin calls for vite.config, in the order the plugins run. */
export interface VitePlugins {
  imports: string[];
  plugins: string[];
}

/** What vite.config needs for a Start package: its plugin, called with `options` (code) when given. */
export function vitePlugins(packageName: string, options?: string): VitePlugins {
  return {
    imports: [`import { tanstackStart } from "${packageName}/plugin/vite";`],
    plugins: [`tanstackStart(${options ?? ""})`],
  };
}
