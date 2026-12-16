// Emit a standalone replacement for the conventional next/jest({ dir: "./" })
// wrapper. Keep the app's Jest options and any post-processing of the result.
export function jestSetup(paths: Record<string, string | string[]>): string {
  const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const entries = Object.entries(paths).sort(([a], [b]) => {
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
  });
  return `const { loadEnvConfig } = require("@next/env");
const style = require.resolve("./style.cjs");
const asset = require.resolve("./asset.cjs");
const startDeps = "@tanstack/|(?:h3-v2|srvx|rou3|seroval(?:-plugins)?|cookie-es)/";
const mappings = ${JSON.stringify(Object.fromEntries(entries), null, 2)};
const swc = (parser) => [require.resolve("@swc/jest"), {
  swcrc: false,
  configFile: false,
  jsc: { target: "es2022", parser, transform: { react: { runtime: "automatic" } } },
}];

function startJest({ dir }) {
  return (options = {}) => async () => {
    loadEnvConfig(require("node:path").resolve(dir));
    const config = await (typeof options === "function" ? options() : options);
    const ignores = config.transformIgnorePatterns ?? ["/node_modules/"];
    const transforms = {
      "^.+\\\\.tsx$": swc({ syntax: "typescript", tsx: true }),
      "^.+\\\\.[cm]?ts$": swc({ syntax: "typescript" }),
      "^.+\\\\.[cm]?jsx?$": swc({ syntax: "ecmascript", jsx: true }),
    };
    return {
      ...config,
      moduleNameMapper: {
        "^.+\\\\.module\\\\.(css|sass|scss)$": require.resolve("identity-obj-proxy"),
        "^.+\\\\.(css|sass|scss)$": style,
        "^.+\\\\.(png|jpe?g|gif|webp|avif|ico|bmp|svg)$": asset,
        ...config.moduleNameMapper,
        ...Object.fromEntries(Object.entries(mappings).filter(([key]) => !Object.hasOwn(config.moduleNameMapper ?? {}, key))),
      },
      transform: {
        ...config.transform,
        ...Object.fromEntries(Object.entries(transforms).filter(([key]) => !Object.hasOwn(config.transform ?? {}, key))),
      },
      resolver: config.resolver ?? require.resolve("./resolver.cjs"),
      setupFiles: [require.resolve("./web-platform.cjs"), ...(config.setupFiles ?? [])],
      transformIgnorePatterns: startJest.withStartDeps(ignores),
      testPathIgnorePatterns: ["<rootDir>/.next/", "<rootDir>/.output/", ...(config.testPathIgnorePatterns ?? ["/node_modules/"])],
    };
  };
}

// Keep the app's ignore expression intact, but make it inapplicable to the
// dependencies that Start resolves only as ESM. This works with pnpm's
// nested node_modules as well as flat installations.
startJest.withStartDeps = (patterns) => patterns.map((pattern) =>
  \`^(?!.*[/]node_modules/(?:\${startDeps}))(?:[\\\\s\\\\S]*?)(?:\${pattern})\`);
module.exports = startJest;
`;
}

// Preserve the usual Jest conditions (including browser and require) when they
// resolve. Some Start package subpaths only publish an import branch.
export const JEST_RESOLVER = `module.exports = (specifier, options) => {
  try {
    return options.defaultResolver(specifier, options);
  } catch (error) {
    if (!specifier.startsWith("@tanstack/")) throw error;
    return options.defaultResolver(specifier, {
      ...options,
      conditions: [...(options.conditions ?? []), "import"],
    });
  }
};
`;

export const JEST_WEB_PLATFORM = `// Start's transport uses Web Streams, encoding and HTTP constructors. jsdom
// leaves some of those out. Use Node's implementations only when missing.
const { createRequire } = require("node:module");
const native = createRequire(__filename)("./node-web-platform.cjs");
for (const [name, implementation] of Object.entries(native))
  globalThis[name] ??= implementation;
`;

export const JEST_NODE_WEB_PLATFORM = `// Loaded by Node rather than inside the Jest sandbox.
const { TextDecoder, TextEncoder } = require("node:util");
const { ReadableStream, TransformStream, WritableStream, ByteLengthQueuingStrategy, CountQueuingStrategy } = require("node:stream/web");
const { Request, Response, Headers, FormData } = globalThis;
module.exports = { TextDecoder, TextEncoder, ReadableStream, TransformStream, WritableStream, ByteLengthQueuingStrategy, CountQueuingStrategy, Request, Response, Headers, FormData };
`;
