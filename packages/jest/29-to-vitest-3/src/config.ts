// Jest config options to Vitest `test` options: the subset with a one-to-one
// meaning. Anything else throws with what to review.

type Value = null | boolean | string | number | Value[] | { [key: string]: Value };
type Dict = { [key: string]: Value };

const TS_PRESETS = new Set(["ts-jest", "ts-jest/presets/default", "ts-jest/presets/default-esm"]);
const TS_TRANSFORMS = ["^.+\\.(ts|tsx)$", "^.+\\.tsx?$"];
/** ts-jest's ESM mapper for relative `.js` imports, which Vite resolves itself. */
const SOURCE_MAPPER = "^(\\.{1,2}/.*)\\.js$";
// Spell out the suffixes to avoid a nested extglob in Vitest's file discovery.
const TEST_EXTENSIONS = "{js,jsx,cjs,cjsx,mjs,mjsx,ts,tsx,cts,ctsx,mts,mtsx}";
const DEFAULT_INCLUDE = [`**/__tests__/**/*.${TEST_EXTENSIONS}`, `**/?(*.)+(spec|test).${TEST_EXTENSIONS}`];

function isDict(v: Value | undefined): v is Dict {
  return !!v && typeof v === "object" && !Array.isArray(v);
}
function optionString(v: Value, name: string): string {
  if (typeof v !== "string") throw new Error("Review " + name + ".");
  return v;
}
function optionList(v: Value, name: string): string[] {
  if (!Array.isArray(v) || v.some((x) => typeof x !== "string")) throw new Error("Review " + name + ".");
  return v as string[];
}
function rootPath(value: string): string {
  const s = value.replace(/^<rootDir>(?:\/|$)/, "");
  if (!s || s.startsWith("/") || s.split("/").includes("..") || s.includes("<rootDir>") || /^[A-Za-z]:/.test(s)) throw new Error("Review root-relative paths.");
  return s;
}

/** Vitest `test` options for a Jest config's literal options; throws a review message for what doesn't map. */
export function convertOptions(config: { [key: string]: unknown }): Record<string, unknown> {
  const cfg = config as Dict;
  const test: Dict = { globals: true, sequence: { hooks: "list" }, hookTimeout: 5000 };
  const coverage: Dict = {};
  let roots: string[] = [];
  let include: string[] | undefined;
  let exclude: string[] = [];
  for (const [key, value] of Object.entries(cfg)) {
    switch (key) {
      case "testEnvironment":
        if (value !== "node" && value !== "jsdom") throw new Error("Custom Jest environments require review.");
        test.environment = value;
        break;
      case "roots":
        roots = optionList(value, key).map((s) => s === "<rootDir>" ? "." : rootPath(s));
        if (roots.some((r) => !/^[-\w./]+$/.test(r))) throw new Error("Review dynamic roots.");
        break;
      case "testMatch":
        include = optionList(value, key).map(rootPath);
        if (include.some((s) => s.startsWith("!"))) throw new Error("Review negated testMatch globs.");
        break;
      case "testPathIgnorePatterns":
        exclude = optionList(value, key).map((s) => {
          if (!/^<rootDir>\/[-\w./]+\/?$/.test(s)) throw new Error("Translate Jest ignore regexes to Vitest exclude globs manually.");
          return rootPath(s).replace(/\/$/, "") + "/**";
        });
        break;
      case "setupFilesAfterEnv":
      case "setupFiles":
        // Jest's setupFiles run before the test framework: folding them into Vitest's can change behavior.
        if (key === "setupFiles" && Array.isArray(value) && value.length) throw new Error("Review pre-framework Jest setupFiles ordering.");
        if (key === "setupFilesAfterEnv") test.setupFiles = optionList(value, key).map((s) => (s.startsWith("<rootDir>") ? "./" + rootPath(s) : s));
        break;
      case "restoreMocks":
        if (value === true) throw new Error("restoreMocks also resets standalone mocks in Vitest 3; migrate manually.");
        // An explicit false is equivalent to leaving it disabled.
        // fall through
      case "clearMocks":
        if (typeof value !== "boolean") throw new Error("Review " + key + ".");
        test[key] = value;
        break;
      case "resetMocks":
      case "automock":
        if (value !== false) throw new Error(key + " behavior is not equivalent; migrate manually.");
        break;
      case "injectGlobals":
        if (typeof value !== "boolean") throw new Error("Review injectGlobals.");
        test.globals = value;
        break;
      case "testTimeout":
        if (typeof value !== "number" || value < 0) throw new Error("Review testTimeout.");
        test.testTimeout = value;
        test.hookTimeout = value;
        break;
      case "snapshotFormat":
        if (!isDict(value) || Object.entries(value).some(([k, v]) => !["escapeString", "printBasicPrototype"].includes(k) || typeof v !== "boolean"))
          throw new Error("Custom snapshot serialization requires review.");
        test.snapshotFormat = value;
        break;
      case "preset":
        if (typeof value !== "string" || !TS_PRESETS.has(value)) throw new Error("Review unsupported Jest preset.");
        break;
      case "transform":
        if (!isDict(value) || Object.entries(value).some(([k, v]) => !TS_TRANSFORMS.includes(k) || v !== "ts-jest")) throw new Error("Custom transforms are not migrated.");
        break;
      case "moduleNameMapper":
        if (!isDict(value) || Object.entries(value).some(([k, v]) => k !== SOURCE_MAPPER || v !== "$1")) throw new Error("Custom Jest moduleNameMapper regexes require review.");
        break;
      case "coverageProvider":
        if (value !== "v8") throw new Error("Review non-v8 coverage.");
        coverage.provider = "v8";
        break;
      case "coverageReporters":
        coverage.reporter = optionList(value, key);
        break;
      case "coverageDirectory":
        coverage.reportsDirectory = rootPath(optionString(value, key));
        break;
      case "collectCoverage":
        if (typeof value !== "boolean") throw new Error("Review coverage switch.");
        coverage.enabled = value;
        break;
      case "collectCoverageFrom":
        coverage.include = optionList(value, key).map(rootPath);
        break;
      case "coverageThreshold":
        if (
          !isDict(value) ||
          Object.keys(value).length !== 1 ||
          !isDict(value.global) ||
          Object.entries(value.global).some(([k, v]) => !["branches", "functions", "lines", "statements"].includes(k) || typeof v !== "number" || v < 0 || v > 100)
        )
          throw new Error("Review global-only percentage coverage thresholds.");
        coverage.thresholds = value.global;
        break;
      default:
        throw new Error("Review unsupported config option " + key + ".");
    }
  }
  const globs = include ?? DEFAULT_INCLUDE;
  test.include = roots.length ? roots.flatMap((r) => {
    const dir = r.replace(/^\.\//, "").replace(/\/$/, "");
    return globs.map((glob) => dir === "." || !dir || glob === dir || glob.startsWith(dir + "/") ? glob : dir + "/" + glob);
  }) : globs;
  if (exclude.length) test.exclude = ["**/node_modules/**", "**/.git/**", ...exclude];
  if (Object.keys(coverage).length) test.coverage = coverage;
  return test;
}
