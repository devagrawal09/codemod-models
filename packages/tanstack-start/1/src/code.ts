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

/** The API names a Start version takes, for code written before the app declares it. */
export function apisFor(version: string, packageName = "@tanstack/react-start"): StartApis {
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
  return `{\n    handlers: {\n${handlers.map(([method, handler]) => `      ${method}: ${handler},\n`).join("")}    },\n  }`;
}

/** The imports and plugin calls vite.config needs for Start, in the order the plugins run. */
export function vitePlugins(options: { rsc?: boolean } = {}): { imports: string[]; plugins: string[] } {
  return {
    imports: ['import { tanstackStart } from "@tanstack/react-start/plugin/vite";', ...(options.rsc ? ['import rsc from "@vitejs/plugin-rsc";'] : [])],
    plugins: [options.rsc ? "tanstackStart({ rsc: { enabled: true } })" : "tanstackStart()", ...(options.rsc ? ["rsc()"] : [])],
  };
}
