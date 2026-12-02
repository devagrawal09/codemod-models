// Express 4 → 5 for every package on Express 4: rewrites paths Express 5
// reads differently (and the req.params reads they change), Express 4's
// removed request and response methods, `app.del`, `param(":name")`, and
// the urlencoded and query-parser defaults; bumps express (and
// @types/express) to 5; and returns what is left for a person.
//
// Two passes, because a handler can live in another file than the route
// that registers it: the first reads every file's registrations and
// handlers, the second rewrites each file with what the first found.
import { parse } from "codemod/ast-grep";
import { dependencies } from "codemod/deps";
import { files as target } from "codemod/files";
import { commitChanges, forEachFile, step } from "codemod/workflow";

import { gatherFile, migrateFile, type Gathered, type Options } from "./src/index.ts";

const EXTENSIONS = ["js", "cjs", "mjs", "jsx", "ts", "cts", "mts", "tsx"];
// node_modules is left to .gitignore: some monorepos keep their own packages there (Node-RED tracks packages/node_modules).
const EXCLUDE = ["**/dist/**", "**/build/**", "**/.next/**", "**/coverage/**", "**/*.min.js"];
/** Text a file must have to hold a registration, a handler Express calls, or an Express API. */
const MAYBE_EXPRESS = /express|\.(get|post|put|patch|delete|del|all|use|param|route|head|options)\s*\(|\b(req|res|request|response)\b/;

function languageOf(path: string): string {
  if (path.endsWith(".tsx")) return "tsx";
  if (/\.[cm]?ts$/.test(path)) return "typescript";
  return "javascript";
}

export default async function main({ params: options = {} }: { params?: Options } = {}) {
  const packages = await step("Find packages on Express 4", () =>
    dependencies()
      .declarations("express")
      .filter((d) => {
        let version: string | null = null;
        try {
          version = d.installed()?.version ?? null;
        } catch {
          version = null;
        }
        if (version && d.accepts(version) === false) version = null;
        return Number((version ?? d.minVersion() ?? "").split(".")[0]) === 4;
      })
      .map((d) => d.package.dir),
  );
  if (!packages.length) return { packages, leftForYou: [] };
  const files = {
    include: packages.flatMap((dir) => EXTENSIONS.map((ext) => (dir === "." ? `**/*.${ext}` : `${dir}/**/*.${ext}`))),
    exclude: EXCLUDE,
  };

  const read = await step(
    "Read routes and handlers",
    forEachFile(files, (file) => {
      /** Whether `tsc` accepts named groups in a RegExp literal in this file: not when its tsconfig targets before ES2018 (TypeScript's default is ES5). */
      function namedGroups(path: string): boolean {
        if (!/\.[cm]?tsx?$/.test(path)) return true;
        const parts = path.split("/").slice(0, -1);
        for (let i = parts.length; i >= 0; i--) {
          const config = [...parts.slice(0, i), "tsconfig.json"].join("/");
          if (!target.exists(config)) continue;
          const text = target.read(config).replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
          const match = /"target"\s*:\s*"es(\d+|next)"/i.exec(text);
          if (!match) return false;
          return match[1].toLowerCase() === "next" || Number(match[1]) >= 2018;
        }
        return true;
      }

      if (!packages.includes(expressOwner(file.path)) || !MAYBE_EXPRESS.test(file.text)) return undefined;
      const found = gatherFile(parse(file, { language: languageOf(file.path) }).root(), { namedGroups: namedGroups(file.path) });
      const empty = !found.edits.length && !found.handlers.length && !found.writableQuery.length && !found.manual.length && !found.readsQuery.length && !found.readsQueryUntraced;
      return empty ? undefined : found;
    }),
  );
  const gathered: Gathered = {
    edits: read.outputs.flatMap((g) => g.edits),
    handlers: read.outputs.flatMap((g) => g.handlers),
    writableQuery: read.outputs.flatMap((g) => g.writableQuery),
    readsQuery: read.outputs.flatMap((g) => g.readsQuery),
    readsQueryUntraced: read.outputs.some((g) => g.readsQueryUntraced),
    manual: read.outputs.flatMap((g) => g.manual),
  };
  const touched = [...new Set([...gathered.edits, ...gathered.handlers, ...gathered.writableQuery].map((x) => x.file))];

  const rewritten = await step(
    "Rewrite for Express 5",
    forEachFile(files, (file) => {
      if (!packages.includes(expressOwner(file.path))) return undefined;
      const root = parse(file, { language: languageOf(file.path) }).root();
      const name = root.getRoot().filename();
      if (!touched.includes(name) && !/express/.test(file.text) && !gathered.manual.some((m) => m.startsWith(`${name}:`))) return undefined;
      const { changes, manual } = migrateFile(root, gathered, options);
      commitChanges(changes);
      return manual.length ? manual : undefined;
    }),
  );

  await step("Bump express to ^5.1.0", () => {
    dependencies().bump("express", "^5.1.0", { in: packages });
    const typed = packages.filter((dir) => dependencies().packages({ all: true }).some((p) => p.dir === dir && p.declaration("@types/express")));
    if (typed.length) dependencies().bump("@types/express", "^5.0.0", { in: typed });
  });

  return {
    packages,
    leftForYou: rewritten.outputs.flat(),
    failed: [...read.failures, ...rewritten.failures].map((f) => `${f.path}: ${f.error}`),
  };
}

/** The dir of the nearest package.json at or above `path` that declares express (a nested package may be on another major). */
function expressOwner(path: string): string {
  const owners = dependencies()
    .packages({ all: true })
    .filter((pkg) => (pkg.dir === "." || path.startsWith(`${pkg.dir}/`)) && pkg.declaration("express"))
    .sort((a, b) => b.dir.length - a.dir.length);
  return owners[0]?.dir ?? "";
}
