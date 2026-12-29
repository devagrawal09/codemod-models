import { transformWithOxc, type Plugin } from "vite";

// Next inserts these framework definitions after next.config's env definitions.
const frameworkKeys = new Set(["TURBOPACK", "NEXT_MINIMAL", "NEXT_DEPLOYMENT_ID", "NEXT_IMMUTABLE_ASSET_TOKEN"]);
const identifier = /^[$_\p{ID_Start}][$\u200c\u200d\p{ID_Continue}]*$/u;

export function appEnv({ env }: { env?: Record<string, unknown> }, file: string): Plugin {
  const define: Record<string, string> = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (key.startsWith("NEXT_PUBLIC_") && identifier.test(key) && value !== undefined)
      define[`process.env.${key}`] = JSON.stringify(value);
  }
  for (const [key, value] of Object.entries(env ?? {})) {
    if (value == null) continue;
    if (/^(?:NODE_.+)|^(?:__.+)$/i.test(key) || key === "NEXT_RUNTIME")
      throw new Error(`The key "${key}" under "env" in ${file} is not allowed. https://nextjs.org/docs/messages/env-key-not-allowed`);
    if (frameworkKeys.has(key)) continue;
    // Oxc's define API only accepts identifier segments. Don't map a different
    // syntactic access to the value of an unsupported key.
    if (!identifier.test(key)) {
      console.warn(`The key "${key}" under "env" in ${file} is not inlined: use a JavaScript identifier.`);
      continue;
    }
    const literal = JSON.stringify(value);
    if (literal !== undefined) define[`process.env.${key}`] = literal;
  }
  const name = "next-to-start:app-env";
  return {
    name,
    enforce: "post",
    applyToEnvironment(environment) {
      if (Object.keys(define).length === 0) return false;
      // Do not put config env in Vite's public `define` option: unbundled dev
      // serializes that entire map into its client runtime. Feed only the
      // compiler, in each environment, after the component/action split.
      if (environment.config.isBundled) return {
        name,
        options(options) {
          options.transform ??= {};
          options.transform.define = { ...define, ...options.transform.define };
        },
      };
      return {
        name,
        transform: {
          filter: { code: /\bprocess\b/ },
          async handler(code, id) {
            const result = await transformWithOxc(code, id, {
              lang: "js", sourceType: "module", tsconfig: false, define, sourcemap: true,
            });
            return { code: result.code, map: result.map ?? null };
          },
        },
      };
    },
  };
}
