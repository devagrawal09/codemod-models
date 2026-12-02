// Vuex 3 → 4 for every package on vuex 3: Vuex 3 builds and the logger
// imported from `vuex`, `new Vuex.Store()` as `createStore()`,
// `Vue.use(Vuex)` removed, the `$store` type declared for TypeScript
// projects, vuex bumped to ^4.1.0, and what is left for a person, file by
// file. `new Vue({ store })` is left to the Vue 2 to 3 migration, which
// installs root options with app.use().
import { parse } from "codemod/ast-grep";
import { dependencies } from "codemod/deps";
import { files } from "codemod/files";
import { commitChanges, forEachFile, step } from "codemod/workflow";

import { findHtmlSteps, findManualSteps, migrateFile, storeTypes } from "./src/index.ts";

const EXTENSIONS = ["vue", "ts", "tsx", "mts", "cts", "js", "jsx", "mjs", "cjs"];
const EXCLUDE = ["**/node_modules/**", "**/dist/**", "**/build/**"];

export default async function main() {
  const packages = await step("Find packages on Vuex 3", () =>
    dependencies()
      .declarations("vuex")
      .filter((d) => {
        let version: string | null = null;
        try {
          version = d.installed()?.version ?? null;
        } catch {
          version = null;
        }
        if (version && d.accepts(version) === false) version = null;
        return Number((version ?? d.minVersion() ?? "").split(".")[0]) === 3;
      })
      .map((d) => d.package.dir),
  );
  if (!packages.length) return { packages, leftForYou: [] };
  const under = (dir: string, glob: string) => (dir === "." ? glob : `${dir}/${glob}`);
  const sources = {
    include: packages.flatMap((dir) => EXTENSIONS.map((ext) => under(dir, `**/*.${ext}`))),
    exclude: EXCLUDE,
    containing: "vuex",
  };

  // Manual steps are read before the rewrite, on the code a person wrote.
  const manual = await step("Find what is left for a person", forEachFile({ ...sources, containing: undefined }, (file) => {
    if (!packages.includes(vuexOwner(file.path))) return undefined;
    const root = parse(file, { language: languageOf(file.path) }).root();
    const left = findManualSteps(root).map((m) => `${m.file}:${m.line}: ${m.api}: ${m.reason}`);
    return left.length ? left : undefined;
  }));

  // Read before the stores move: the state type is read from `new Vuex.Store<State>()`.
  const types = await step("Declare the $store type", () => {
    const notes: string[] = [];
    for (const dir of packages) {
      const found = storeTypes(dir);
      for (const change of found.changes) if ("op" in change && change.op === "create") files.create(change.path, change.text);
      notes.push(...found.notes);
    }
    return notes;
  });

  await step("Move stores to Vuex 4", forEachFile(sources, (file) => {
    if (!packages.includes(vuexOwner(file.path))) return;
    commitChanges(migrateFile(parse(file, { language: languageOf(file.path) }).root()));
  }));

  const html = await step("Find Vuex 3 builds in HTML", forEachFile({ include: packages.map((dir) => under(dir, "**/*.html")), exclude: EXCLUDE }, (file) => {
    const left = findHtmlSteps(file.path, file.text);
    return left.length ? left : undefined;
  }));

  await step("Bump vuex to ^4.1.0", () => {
    dependencies().bump("vuex", "^4.1.0", { in: packages });
  });

  return { packages, types, leftForYou: [...manual.outputs.flat(), ...html.outputs.flat()] };
}

function languageOf(path: string): string {
  if (path.endsWith(".vue")) return "html";
  if (path.endsWith(".tsx")) return "tsx";
  if (/\.[mc]?ts$/.test(path)) return "typescript";
  return "javascript";
}

/** The dir of the nearest package.json at or above `path` that declares vuex. */
function vuexOwner(path: string): string {
  const owners = dependencies()
    .packages({ all: true })
    .filter((pkg) => (pkg.dir === "." || path.startsWith(`${pkg.dir}/`)) && pkg.declaration("vuex"))
    .sort((a, b) => b.dir.length - a.dir.length);
  return owners[0]?.dir ?? "";
}
