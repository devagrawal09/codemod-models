// What the workflow writes into an app must pass the app's own lint and format check. A migrated app with
// oxlint's correctness rules reported 13 errors, every one in a file this package wrote (unused imports in route
// files, no-control-regex, no-this-alias and promise rules in the stand-ins), and its formatter rejected REPORT.md.
//
// This lints and format-checks generated output with the rule sets strict apps commonly turn on:
//   - every stand-in, as the workflow copies it into src/start/ (stand-ins.generated.ts), and again as two
//     Prettier setups leave it (the finalize step runs the app's formatter over what was written): Prettier's
//     defaults, and no semicolons with single quotes and tabs, where a line Prettier breaks before `[` or `(`
//     is a no-unexpected-multiline error;
//   - with --suite, every file a run of the test suite generated: tests/harness.ts keeps what each fixture's
//     marker lists as created (route files, config, server and router entries, stand-ins as that app gets
//     them), with the marker and the report.
// Code: ESLINT_CONFIG below. Markdown and JSON: `prettier --check` with Prettier's defaults.
// Generated .ts/.tsx aren't format-checked: quotes, semicolons and width are the app's choice, and the
// finalize step runs the app's own formatter over what was written.
//
// usage: node tests/tools/lint-generated.mjs            the stand-ins (npm run lint:generated, a few seconds)
//        node tests/tools/lint-generated.mjs --suite     run tests/*.test.ts, then check all it generated (npm test)
//        node tests/tools/lint-generated.mjs --from DIR  check a directory an earlier run kept
//        --keep prints the directory and leaves it; --rules prints only the counts per rule
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import js from "@eslint/js";
import { ESLint } from "eslint";
import promise from "eslint-plugin-promise";
import reactHooks from "eslint-plugin-react-hooks";
import unicorn from "eslint-plugin-unicorn";
import * as prettier from "prettier";
import tseslint from "typescript-eslint";

const pkg = join(dirname(fileURLToPath(import.meta.url)), "../..");

/**
 * eslint recommended, typescript-eslint recommended + strict (the variants that need no type information),
 * eslint-plugin-promise recommended, eslint-plugin-react-hooks recommended (rules-of-hooks, exhaustive-deps and
 * the React Compiler rules), and the unicorn rules oxlint's `correctness` and `perf` categories turn on
 * (unicorn's stylistic rules are left out: apps that use them differ on which). Every rule is at its default
 * options: no `argsIgnorePattern: "^_"`, no `ignoreRestSiblings`. A disable comment that suppresses nothing is
 * an error too.
 */
export const ESLINT_CONFIG = [
  js.configs.recommended,
  ...tseslint.configs.recommended,
  ...tseslint.configs.strict,
  promise.configs["flat/recommended"],
  reactHooks.configs.flat.recommended,
  {
    linterOptions: { reportUnusedDisableDirectives: "error" },
    plugins: { unicorn },
    rules: {
      "unicorn/no-await-in-promise-methods": "error",
      "unicorn/no-empty-file": "error",
      "unicorn/no-invalid-fetch-options": "error",
      "unicorn/no-invalid-remove-event-listener": "error",
      "unicorn/no-new-array": "error",
      "unicorn/no-single-promise-in-promise-methods": "error",
      "unicorn/no-thenable": "error",
      "unicorn/no-unnecessary-await": "error",
      "unicorn/no-useless-fallback-in-spread": "error",
      "unicorn/no-useless-length-check": "error",
      "unicorn/no-useless-spread": "error",
      "unicorn/prefer-array-find": "error",
      "unicorn/prefer-array-flat-map": "error",
      "unicorn/prefer-set-has": "error",
      "unicorn/prefer-set-size": "error",
      "unicorn/prefer-string-starts-ends-with": "error",
    },
  },
  {
    // The one plain JavaScript stand-in runs in Node before the server starts.
    files: ["**/*.mjs"],
    languageOptions: { globals: { process: "readonly", console: "readonly", URL: "readonly" } },
  },
  {
    // The Jest support files are CommonJS that Node runs: an app that lints .cjs files declares these.
    files: ["**/*.cjs"],
    languageOptions: { globals: { require: "readonly", module: "writable", exports: "writable", __filename: "readonly", __dirname: "readonly", process: "readonly", console: "readonly", globalThis: "readonly" } },
  },
];

/**
 * Generated files that are the app's own code under a new name, which this gate doesn't judge: app.config.ts and
 * app.runtime.config.ts are next.config's statements, and *.next-action-implementation.server.ts is a "use server"
 * module's body. The fixtures write unused bindings and `any` there on purpose.
 */
const APP_CODE = /(?:^|\/)app(?:\.runtime)?\.config\.ts$|\.next-action-implementation\.server\.[cm]?[jt]sx?$/;

/** The Prettier setups the stand-ins are also linted under: an app's formatter rewrites them when the migration finalizes. */
const FORMATTED_AS = {
  "prettier-defaults": {},
  // tests/tools/built-fixture.mjs's ALTERNATE_PRETTIER, which the built suites format a migrated app with.
  "prettier-no-semicolons": { semi: false, singleQuote: true, jsxSingleQuote: true, useTabs: true, printWidth: 60, trailingComma: "all", arrowParens: "avoid", bracketSpacing: false, quoteProps: "consistent" },
};

const CODE = /\.(?:[cm]?[jt]sx?)$/;
const PROSE = /\.(?:json|md)$/;

function walk(at) {
  return readdirSync(at).sort().flatMap((name) => {
    const path = join(at, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

/** Lint and format-check every file under `dir`. Returns one line per problem and the count per rule. */
export async function checkGenerated(dir) {
  const eslint = new ESLint({ cwd: dir, overrideConfigFile: true, overrideConfig: ESLINT_CONFIG, errorOnUnmatchedPattern: false });
  const all = walk(dir);
  const problems = [];
  const rules = {};
  const count = (rule) => (rules[rule] = (rules[rule] ?? 0) + 1);
  for (const result of await eslint.lintFiles(all.filter((path) => CODE.test(path) && !APP_CODE.test(path)))) {
    for (const message of result.messages) {
      const rule = message.ruleId ?? (message.fatal ? "parse error" : "eslint");
      count(rule);
      problems.push(`${relative(dir, result.filePath)}:${message.line}:${message.column} ${rule}: ${message.message}`);
    }
  }
  // tests/harness.ts keeps one of these per file a run wrote without listing it in its marker.
  for (const path of all.filter((file) => file.endsWith(".unlisted"))) {
    count("not in the marker");
    problems.push(`${readFileSync(path, "utf8")} not in the marker: the run wrote it, but the format step only formats the files the marker lists`);
  }
  for (const path of all.filter((file) => PROSE.test(file))) {
    if (await prettier.check(readFileSync(path, "utf8"), { filepath: path })) continue;
    const rule = `prettier --check (${path.endsWith(".md") ? "Markdown" : "JSON"})`;
    count(rule);
    problems.push(`${relative(dir, path)} ${rule}: not formatted as Prettier's defaults format it`);
  }
  return { files: all.length, problems, rules };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const from = args.includes("--from") ? args[args.indexOf("--from") + 1] : undefined;
  const capture = args.includes("--capture") ? args[args.indexOf("--capture") + 1] : undefined;
  if (args.includes("--capture") && (!capture || from || args.includes("--suite"))) {
    throw new Error("--capture DIR seeds the parallel gate; it cannot be combined with --from or --suite");
  }
  const dir = from ?? capture ?? mkdtempSync(join(tmpdir(), "next-start-generated-"));
  let suite = 0;
  try {
    if (!from) {
      const { STAND_IN_FILES } = await import(join(pkg, "stand-ins.generated.ts"));
      for (const [path, text] of Object.entries(STAND_IN_FILES)) {
        // Written only with one accessor per root param appended (migration/stand-ins.ts); the suite's fixtures have it so.
        if (path === "next/root-params.ts") continue;
        const formatted = CODE.test(path) && !path.endsWith(".d.ts") && !path.endsWith(".d.mts") ? Object.entries(FORMATTED_AS) : [];
        const copies = [["stand-ins", text], ...await Promise.all(formatted.map(async ([name, options]) => [`stand-ins-${name}`, await prettier.format(text, { ...options, filepath: path })]))];
        for (const [name, copy] of copies) {
          const file = join(dir, name, "src", "start", path);
          mkdirSync(dirname(file), { recursive: true });
          writeFileSync(file, copy);
        }
      }
    }
    if (capture) {
      // In the parallel suite, the fixtures write to this same directory. The
      // final lint job uses --from, once every initial test job has reported.
      console.log(`seeded stand-in lint inputs at ${capture}`);
    } else {
      if (args.includes("--suite")) {
        const tests = readdirSync(join(pkg, "tests")).filter((name) => name.endsWith(".test.ts")).sort().map((name) => join("tests", name));
        suite = spawnSync(process.execPath, ["--test", ...tests], { cwd: pkg, stdio: "inherit", env: { ...process.env, NEXT_START_GENERATED_OUTPUT_DIR: dir } }).status ?? 1;
      }
      const started = Date.now();
      const { files, problems, rules } = await checkGenerated(dir);
      if (!args.includes("--rules")) for (const problem of problems) console.error(problem);
      for (const [rule, count] of Object.entries(rules).sort(([, a], [, b]) => b - a)) console.error(`${String(count).padStart(5)}  ${rule}`);
      console.log(`generated output: ${files} distinct files linted and format-checked in ${((Date.now() - started) / 1000).toFixed(1)} s, ${problems.length} problems`);
      if (args.includes("--keep")) console.log(`kept ${dir}`);
      process.exitCode = suite || (problems.length ? 1 : 0);
    }
  } finally {
    if (!from && !capture && !args.includes("--keep")) rmSync(dir, { recursive: true, force: true });
  }
}
