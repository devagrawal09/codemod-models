export interface JestSetupOptions {
  /** Relative to the app dir passed to startJest, like compilerOptions.baseUrl. */
  baseUrl?: string;
  transpilePackages?: readonly string[];
  experimentalDecorators?: boolean;
  emitDecoratorMetadata?: boolean;
  jsxImportSource?: string;
}

// Next 16's packages/next/src/lib/default-transpiled-packages.json.
const NEXT_TRANSPILE_PACKAGES = ["geist"];
// Runtime allowlist for @tanstack/react-start@1.170.0: Start/Router/Store/core
// (@tanstack/*), Router serialization (seroval, seroval-plugins), and cookies
// (cookie-es). Retain h3/h3-v2 and their srvx/rou3 dependencies for older Start
// server graphs; the pinned Start plugin also uses srvx.
const START_DEPS = "@tanstack/|(?:nitro|h3|h3-v2|srvx|rou3|seroval(?:-plugins)?|cookie-es)/";
// Loaded through ESM by the retained ts-jest controller/cache + Nitro fixture.
// Do not extend this to all @tanstack libraries or to dependencies of an
// allowlisted package nested below its own node_modules directory.
const PLAIN_JEST_ESM = [
  "@tanstack/history", "@tanstack/react-router", "@tanstack/react-start", "@tanstack/react-start-client",
  "@tanstack/react-start-server", "@tanstack/react-store", "@tanstack/router-core", "@tanstack/start-client-core",
  "@tanstack/start-fn-stubs", "@tanstack/start-server-core", "@tanstack/start-storage-context", "@tanstack/store",
  "cookie-es", "h3", "nitro", "rou3", "seroval", "seroval-plugins", "srvx",
];
const PLAIN_JEST_IMPORT_ONLY = [
  "@tanstack/react-start", "@tanstack/react-start/server", "@tanstack/react-start-client/Hydrate", "@tanstack/react-start-server",
  "@tanstack/start-client-core", "@tanstack/start-client-core/client-rpc", "@tanstack/start-fn-stubs",
  "@tanstack/start-server-core", "@tanstack/start-storage-context",
];
const CSS_MODULE = "^.+\\.module\\.(css|sass|scss)$";
const JEST_DEFAULT_IGNORES = ["/node_modules/", "\\.pnp\\.[^\\/]+$"];
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function jestPathAliases(paths: Record<string, string | string[]>) {
  return Object.fromEntries(Object.entries(paths).sort(([a], [b]) => {
    const prefixLength = (key: string) => key.includes("*") ? key.indexOf("*") : Infinity;
    return prefixLength(b) - prefixLength(a);
  }).map(([key, value]) => {
    const targets = (Array.isArray(value) ? value : [value]).map((path) =>
      `<rootDir>/${path.replace(/^\.\//, "").replace("*", "$1")}`,
    );
    const regex = key.includes("*")
      ? key.split("*").map(escape).join("(.*)")
      : escape(key) + (key.startsWith("next/") ? "(?:\\.js)?" : "");
    return [`^${regex}$`, targets.length === 1 ? targets[0] : targets];
  }));
}

const ALLOW_START_DEPS = `
// Keep each ignore pattern, except for Start's ESM packages. Match the nested
// node_modules path too, so pnpm and flat installations work the same way.
const startDepsPrefix = \`^(?![\\\\s\\\\S]*[/]node_modules/(?:\${startDeps}))(?:[\\\\s\\\\S]*?)(?:\`;
const withStartDeps = (patterns) => patterns.map((pattern) =>
  pattern.startsWith(startDepsPrefix) && pattern.endsWith(")") ? pattern : startDepsPrefix + pattern + ")");
`;

function imageMapperSource() {
  // Jest applies moduleNameMapper before calling its resolver. Mirror end-anchored
  // mappings in their original order, without capturing the Vite-only suffix.
  const extensions = "png|jpe?g|gif|webp|avif|ico|bmp|svg".replace(/[a-z]/g, letter => `[${letter}${letter.toUpperCase()}]`);
  return String.raw`const imageMappings = (mappings) => Object.fromEntries(
  Object.entries(mappings ?? {}).flatMap(([pattern, target]) => {
    if (!pattern.endsWith("$") || pattern.endsWith("\\$")) return [[pattern, target]];
    const image = "(?=[^?#]+\\.(?:${extensions})\\?next-static-image$)";
    return [[image + "(?:" + pattern.slice(0, -1) + ")\\?next-static-image$", target], [pattern, target]];
  }),
);
`;
}

// Emit a standalone replacement for the conventional next/jest({ dir: "./" })
// wrapper. The migrated export calls startJest.finalize after app post-processing.
export function jestSetup(paths: Record<string, string | string[]>, options: JestSetupOptions = {}): string {
  const transpiled = [...new Set([...NEXT_TRANSPILE_PACKAGES, ...(options.transpilePackages ?? [])])];
  const defaultIgnores = [
    `/node_modules/(?!(?:\\.pnpm|${transpiled.map(escape).join("|")})/)`,
    `/node_modules/\\.pnpm/(?!(?:${transpiled.map((name) => escape(name.replace("/", "+"))).join("|")})@)`,
    CSS_MODULE,
  ];
  const swcTransform = {
    legacyDecorator: options.experimentalDecorators ?? false,
    decoratorMetadata: options.emitDecoratorMetadata ?? false,
    react: { runtime: "automatic", importSource: options.jsxImportSource },
  };
  return `// Jest also loads this config from CommonJS; keep its loader bound to this module.
const path = module.require("node:path");
const { loadEnvConfig } = module.require("@next/env");
const style = require.resolve("./style.cjs");
const asset = require.resolve("./asset.cjs");
const startDeps = ${JSON.stringify(START_DEPS)};
const defaultIgnores = ${JSON.stringify(defaultIgnores)};
const baseUrl = ${JSON.stringify(options.baseUrl) ?? "undefined"};
const mappings = ${JSON.stringify(jestPathAliases(paths), null, 2)};
${imageMapperSource()}const swc = (parser) => [require.resolve("@swc/jest"), {
  swcrc: false,
  configFile: false,
  jsc: {
    target: "es2022",
    parser: { ...parser, decorators: ${options.experimentalDecorators ?? false} },
    transform: ${JSON.stringify(swcTransform)},
  },
}];
const append = (defaults, custom) => [...new Set([...defaults, ...(custom ?? [])])];

function startJest({ dir }) {
  return (options = {}) => async () => {
    const appDir = path.resolve(dir);
    loadEnvConfig(appDir);
    const config = await resolveConfig(options);
    const transforms = {
      "^.+\\\\.tsx$": swc({ syntax: "typescript", tsx: true }),
      "^.+\\\\.[cm]?ts$": swc({ syntax: "typescript" }),
      "^.+\\\\.[cm]?jsx?$": swc({ syntax: "ecmascript", jsx: true }),
    };
    return {
      ...config,
      moduleNameMapper: {
        ${JSON.stringify(CSS_MODULE)}: require.resolve("identity-obj-proxy"),
        "^.+\\\\.(css|sass|scss)$": style,
        "^.+\\\\.(png|jpe?g|gif|webp|avif|ico|bmp|svg)$": asset,
        "^.+\\\\.(png|jpe?g|gif|webp|avif|ico|bmp|svg)\\\\?next-static-image$": asset,
        "^server-only$": style,
        "^@tanstack/react-start/server-only$": style,
        ...imageMappings(config.moduleNameMapper),
        ...Object.fromEntries(Object.entries(mappings).filter(([key]) => !Object.hasOwn(config.moduleNameMapper ?? {}, key))),
      },
      ...(baseUrl === undefined ? {} : {
        modulePaths: append(config.modulePaths ?? [], [path.resolve(appDir, baseUrl)]),
      }),
      transform: {
        ...config.transform,
        ...Object.fromEntries(Object.entries(transforms).filter(([key]) => !Object.hasOwn(config.transform ?? {}, key))),
      },
      resolver: config.resolver ?? require.resolve("./resolver.cjs"),
      setupFiles: [require.resolve("./web-platform.cjs"), ...(config.setupFiles ?? [])],
      transformIgnorePatterns: append(defaultIgnores, config.transformIgnorePatterns),
      testPathIgnorePatterns: append(["/node_modules/", "/\\\\.next/", "/\\\\.output/"], config.testPathIgnorePatterns),
      watchPathIgnorePatterns: append(["/\\\\.next/", "/\\\\.output/"], config.watchPathIgnorePatterns),
    };
  };
}

${ALLOW_START_DEPS}
startJest.withStartDeps = withStartDeps;

async function resolveConfig(config) {
  return (await (typeof config === "function" ? config() : config)) ?? {};
}

function finalizeConfig(config) {
  return {
    ...config,
    transformIgnorePatterns: startJest.withStartDeps(config.transformIgnorePatterns ?? defaultIgnores),
    ...(Array.isArray(config.projects) && {
      projects: config.projects.map((project) =>
        typeof project === "string" ? project : finalizeConfig(project)),
    }),
  };
}

startJest.finalize = (config) => async () => finalizeConfig(await resolveConfig(config));
module.exports = startJest;
`;
}

/** Add the minimum Start interoperability to an existing Jest CommonJS transformer. */
export function plainJestSetup(paths: Record<string, string>, staticImages = false): string {
  const runtimeJs = `[/]node_modules/(?:${PLAIN_JEST_ESM.map(escape).join("|")})(?![\\s\\S]*[/]node_modules/)/[^\\n]+\\.[cm]?jsx?$`;
  return `// Keep the app's transformer (e.g. ts-jest for its TypeScript). Jest's
// CommonJS loader needs an import-conditions fallback and a JS transformer for
// Start's ESM dependencies, including the Nitro instrumentation entry.
const mappings = ${JSON.stringify(jestPathAliases(paths), null, 2)};
${staticImages ? imageMapperSource() : ""}const runtimeJs = ${JSON.stringify(runtimeJs)};
const withRuntimeDeps = (patterns) => patterns.map((pattern) =>
  "^(?![\\\\s\\\\S]*" + runtimeJs + ")(?:[\\\\s\\\\S]*?)(?:" + pattern + ")");
module.exports = (config) => ({
  ...config,
  moduleNameMapper: { ...${staticImages ? "imageMappings(config.moduleNameMapper)" : "config.moduleNameMapper"}, ...Object.fromEntries(
    Object.entries(mappings).filter(([key]) => !Object.hasOwn(config.moduleNameMapper ?? {}, key))
  ) },
  resolver: config.resolver ?? require.resolve("./resolver.cjs"),
  setupFiles: [require.resolve("./web-platform.cjs"), ...(config.setupFiles ?? [])],
  transformIgnorePatterns: withRuntimeDeps(config.transformIgnorePatterns ?? ${JSON.stringify(JEST_DEFAULT_IGNORES)}),
  transform: {
    // Jest selects the first regex that matches. This one can match only the
    // verified runtime packages, even if the app also transforms all JS.
    [runtimeJs]: [require.resolve("@swc/jest"), {
      swcrc: false, configFile: false,
      jsc: { target: "es2022", parser: { syntax: "ecmascript", jsx: true } },
    }],
    ...config.transform,
  },
});
`;
}

export const JEST_CONFIG_TYPES = `import type { Config } from "jest";
export = startJest;
declare function startJest(options: { dir: string }): (config?: startJest.ConfigSource) => () => Promise<Config>;
declare namespace startJest {
  type ConfigSource = Config | PromiseLike<Config> | (() => Config | PromiseLike<Config>);
  function withStartDeps(patterns: readonly string[]): string[];
  function finalize(config: ConfigSource): () => Promise<Config>;
}
`;

export const PLAIN_JEST_TYPES = `import type { Config } from "jest";
export = withStartJest;
declare function withStartJest(config: Config): Config;
`;

// Preserve the usual Jest conditions (including browser and require) when they
// resolve. Some Start package subpaths only publish an import branch.
const jestResolver = (retry: string, prelude = "") => `${prelude}module.exports = (specifier, options) => {
  try {
    return options.defaultResolver(specifier, options);
  } catch (error) {
    if (!(${retry})) throw error;
    return options.defaultResolver(specifier, {
      ...options,
      conditions: [...(options.conditions ?? []), "import"],
    });
  }
};
`;
export const JEST_RESOLVER = jestResolver(`specifier.startsWith("@tanstack/")`);
export const PLAIN_JEST_RESOLVER = jestResolver(
  "importOnly.has(specifier)",
  `const importOnly = new Set(${JSON.stringify(PLAIN_JEST_IMPORT_ONLY)});\n`,
);

export const JEST_WEB_PLATFORM = `// Start's transport uses Web Streams, encoding and HTTP constructors. jsdom
// leaves some of those out. Use Node's implementations only when missing.
const { createRequire } = module.require("node:module");
const native = createRequire(__filename)("./node-web-platform.cjs");
for (const [name, implementation] of Object.entries(native))
  globalThis[name] ??= implementation;
`;

export const JEST_NODE_WEB_PLATFORM = `// Loaded by Node rather than inside the Jest sandbox.
const { TextDecoder, TextEncoder } = module.require("node:util");
const { ReadableStream, TransformStream, WritableStream, ByteLengthQueuingStrategy, CountQueuingStrategy } = module.require("node:stream/web");
const { Request, Response, Headers, FormData } = globalThis;
module.exports = { TextDecoder, TextEncoder, ReadableStream, TransformStream, WritableStream, ByteLengthQueuingStrategy, CountQueuingStrategy, Request, Response, Headers, FormData };
`;
