// Copied into the disposable npm project by generate-release-proofs.mjs so
// import.meta.resolve and require resolve from a project, not the model repo.
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const mode = process.argv[2];
const plugin = "next-intl/plugin";

async function report(value) {
  // Flush the complete report before leaving. Experimental declaration runs
  // may have started persistent watchers in this disposable process.
  await new Promise((resolve, reject) => process.stdout.write(`${JSON.stringify(value)}\n`,
    error => error ? reject(error) : resolve()));
  process.exit(0);
}

let entry;
let create;
try {
  if (mode === "require") {
    entry = require.resolve(plugin);
    create = require(plugin);
  } else {
    entry = fileURLToPath(import.meta.resolve(plugin));
    create = (await import(plugin)).default;
  }
  if (typeof create !== "function") throw new Error("factory is not callable");
} catch (error) {
  await report({ loadError: `${error.code ?? error.name}: ${error.message}`, entry });
}

const observations = {};
const preserved = new Set(["basePath", "headers", "output", "rewrites", "redirects",
  "trailingSlash", "transpilePackages"]);
const own = Object.hasOwn;
const literal = "./configuration/request.ts";
const defaultPath = "./src/i18n/request.ts";
const noop = () => [];

for (const turbo of [false, true]) {
  if (turbo) process.env.TURBOPACK = "1";
  else delete process.env.TURBOPACK;
  for (const [option, args] of [
    ["omitted", []],
    ["literal", [literal]],
    ["object", [{ requestConfig: literal }]],
    ["declaration", [{ requestConfig: literal, experimental: { createMessagesDeclaration: "./messages/en.json" } }]],
  ]) {
    for (const shape of ["empty", "plain", "legacyTurbo", "syncResult", "asyncResult",
      "syncFunction", "asyncFunction", "promise"]) {
      const description = `${turbo ? "turbo" : "webpack"}/${option}/${shape}`;
      try {
        const authored = shape === "empty" ? {} : {
          pageExtensions: Object.freeze(["page.tsx", "ts"]),
          output: "standalone",
          trailingSlash: true,
          basePath: "/demo",
          headers: noop,
          rewrites: noop,
          redirects: noop,
          transpilePackages: Object.freeze(["synthetic-package"]),
          env: Object.freeze({ AUTHORED: "retained" }),
          ...(shape === "legacyTurbo"
            ? { experimental: Object.freeze({ turbo: Object.freeze({ resolveAlias: Object.freeze({ authored: "./alias.js" }) }) }) }
            : { turbopack: Object.freeze({ resolveAlias: Object.freeze({ authored: "./alias.js" }) }) }),
          webpack: config => ({ ...config, authoredWebpack: true }),
        };
        Object.freeze(authored);
        const sync = () => authored;
        const asyncConfig = async () => authored;
        const input = shape === "syncFunction" ? sync : shape === "asyncFunction" ? asyncConfig
          : shape === "promise" ? asyncConfig() : shape === "syncResult" ? sync()
            : shape === "asyncResult" ? await asyncConfig() : authored;
        const raw = create(...args)(input);
        const output = await raw;
        const keys = Reflect.ownKeys(output).sort();
        const fields = [...new Set([...keys, ...Object.keys(authored)])];
        const changed = fields.filter(key => own(input, key) !== own(output, key) || output[key] !== input[key]).sort();
        const env = output.env;
        const alias = (output.experimental?.turbo ?? output.turbopack)?.resolveAlias;
        let webpack;
        if (typeof output.webpack === "function" && output.webpack !== input.webpack) {
          const config = output.webpack({ context: process.cwd(), resolve: { alias: { authored: "./alias.js" } } }, {});
          webpack = {
            retainsAuthoredHook: config.authoredWebpack === true,
            retainsAlias: config.resolve.alias.authored === "./alias.js",
            request: config.resolve.alias["next-intl/config"] === resolve(option === "omitted" ? defaultPath : literal),
          };
        }
        observations[description] = {
          returnType: raw instanceof Promise ? "promise" : typeof raw,
          keys,
          changed,
          extensions: own(output, "pageExtensions")
            ? output.pageExtensions === authored.pageExtensions ? "same" : "changed"
            : "absent",
          authoredPlainKeysIntact: [...preserved].every(key => own(authored, key) === own(output, key) && authored[key] === output[key]),
          ...(env && { envKeys: Object.keys(env).sort() }),
          ...(alias && { aliasKeys: Object.keys(alias).sort(), requestAlias: alias["next-intl/config"] }),
          ...(webpack && { webpack }),
        };
      } catch (error) {
        observations[description] = { error: `${error.code ?? error.name}: ${error.message}` };
      }
    }
  }
}
await report({ entry, observations });
