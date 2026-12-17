// The files a migration owns (every stand-in, vite.config.ts, app.config.ts, src/server.ts, src/router.tsx),
// typechecked under compiler flags real apps use and our fixtures didn't: noUncheckedIndexedAccess alone put
// five errors in a migrated codemod-app. tests/strict-typecheck.test.ts runs this in the fast suite (packages
// this repository doesn't install are stubbed); tests/tools/stand-in-runtime.mjs on a migrated app with every
// package installed.
import { execFileSync } from "node:child_process";
import { rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, relative } from "node:path";

/** The strictest flags in common use, all at once. */
export const STRICTEST = {
  strict: true,
  noUncheckedIndexedAccess: true,
  exactOptionalPropertyTypes: true,
  noImplicitOverride: true,
  noImplicitReturns: true,
  noFallthroughCasesInSwitch: true,
  noPropertyAccessFromIndexSignature: true,
  verbatimModuleSyntax: true,
  isolatedModules: true,
  useUnknownInCatchVariables: true,
};

/** codemod-app's own (tooling/typescript/base.json and apps/nextjs/tsconfig.json): the flags, not the file. */
export const CODEMOD_APP = {
  strict: true,
  noUncheckedIndexedAccess: true,
  isolatedModules: true,
  moduleDetection: "force",
  allowJs: true,
  checkJs: true,
  esModuleInterop: true,
  resolveJsonModule: true,
  allowImportingTsExtensions: true,
};

const COMMON = {
  noEmit: true,
  noErrorTruncation: true,
  skipLibCheck: true,
  target: "es2022",
  module: "esnext",
  moduleResolution: "bundler",
  jsx: "preserve",
  lib: ["es2023", "dom", "dom.iterable"],
  types: ["node"],
};

/**
 * Typecheck `files` (absolute, inside `dir`) under each flag set; `extra` files (stubs) are part of the program
 * but not reported. Returns each set's errors in `files`, each with its elaboration, paths relative to `dir`.
 * TypeScript is the one installed for `dir`, else this repository's.
 */
export function strictTypecheck(dir, files, { extra = [], sets = { strictest: STRICTEST, "codemod-app": CODEMOD_APP } } = {}) {
  let tsc;
  for (const from of [join(dir, "package.json"), import.meta.url]) {
    try {
      tsc = join(dirname(createRequire(from).resolve("typescript/package.json")), "bin", "tsc");
      break;
    } catch {
      // Not installed there.
    }
  }
  const owned = new Set(files.map((file) => relative(dir, file)));
  const config = join(dir, "tsconfig.strict-typecheck.json");
  const result = {};
  try {
    for (const [name, flags] of Object.entries(sets)) {
      writeFileSync(config, JSON.stringify({ compilerOptions: { ...COMMON, ...flags }, files: [...extra, ...files] }, null, 2));
      let output = "";
      try {
        execFileSync(process.execPath, [tsc, "-p", config], { cwd: dir, encoding: "utf8", maxBuffer: 1 << 26 });
      } catch (error) {
        output = String(error.stdout ?? error);
      }
      const errors = [];
      let keep = false;
      for (const line of output.split("\n")) {
        if (/error TS\d+/.test(line)) {
          keep = owned.has(line.split("(")[0]);
          if (keep) errors.push(line);
        } else if (keep && line.startsWith(" ")) errors[errors.length - 1] += `\n${line.slice(0, 300)}`;
        else keep = false;
      }
      result[name] = errors;
    }
  } finally {
    rmSync(config, { force: true });
  }
  return result;
}

/** The report of strictTypecheck(), or "" when every set is clean. */
export function strictReport(result) {
  return Object.entries(result)
    .filter(([, errors]) => errors.length)
    .map(([name, errors]) => `${name} (${errors.length}):\n${errors.join("\n")}`)
    .join("\n\n");
}
