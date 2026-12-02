// Vue 2 → 3 for every package whose package.json serves Vue 2: rewrites .vue,
// .js and .ts files, bumps vue and the build packages that come with it,
// and returns what is left for a person, file by file. Run the vue-router
// and vuex migrations first when the app uses them: this one installs what
// the root instance passed (router, store) with app.use().
import { parse, type SgNode } from "codemod/ast-grep";
import { dependencies } from "codemod/deps";
import { commitChanges, forEachFile, step } from "codemod/workflow";

import { vue as vue3 } from "@codemod-models/vue-3";

import { migrateFile, movedModel, type MovedModel } from "./src/index.ts";

const EXTENSIONS = ["vue", "js", "jsx", "ts", "tsx", "mjs", "cjs", "mts", "cts"];
const EXCLUDE = ["**/node_modules/**", "**/dist/**", "**/build/**", "**/coverage/**", "**/*.d.ts"];

function languageOf(path: string): string {
  if (path.endsWith(".vue")) return "html";
  if (path.endsWith(".tsx")) return "tsx";
  if (/\.[mc]?ts$/.test(path)) return "typescript";
  return "javascript";
}

function majorOf(d: { installed(): { version: string } | null | undefined; accepts(v: string): boolean | null; minVersion(): string | null }): number {
  let version: string | null = null;
  try {
    version = d.installed()?.version ?? null;
  } catch {
    version = null;
  }
  if (version && d.accepts(version) === false) version = null;
  return Number((version ?? d.minVersion() ?? "").split(".")[0]);
}

export default async function main() {
  const packages = await step("Find packages on Vue 2", () =>
    dependencies()
      .declarations("vue")
      .filter((d) => majorOf(d) === 2)
      .map((d) => d.package.dir),
  );
  if (!packages.length) return { packages, leftForYou: [] };
  const inPackages = (exts: string[]) => ({
    include: packages.flatMap((dir) => exts.map((ext) => (dir === "." ? `**/*.${ext}` : `${dir}/**/*.${ext}`))),
    exclude: EXCLUDE,
  });

  const moved = await step("Find components whose v-model moves to modelValue", forEachFile(inPackages(["vue"]), (file) => {
    if (!packages.includes(vueOwner(file.path))) return undefined;
    const found = movedModel(parse(file, { language: "html" }).root());
    return found ? { path: file.path, ...found } : undefined;
  }));
  const models: Record<string, MovedModel> = {};
  for (const m of moved.outputs as { path: string; prop: string; event: string }[]) models[m.path] = { prop: m.prop, event: m.event };

  const migrated = await step("Rewrite Vue 2 code", forEachFile(inPackages(EXTENSIONS), (file) => {
    if (!packages.includes(vueOwner(file.path))) return undefined;
    let root: SgNode;
    try {
      root = parse(file, { language: languageOf(file.path) }).root();
    } catch {
      return undefined;
    }
    const { edits, manual } = migrateFile(root, { models });
    commitChanges(edits);
    return manual.length ? manual.map((s) => `${s.path}:${s.line}: ${s.api}: ${s.reason}`) : undefined;
  }));

  const build = await step("Update vue and its build packages", () => {
    const deps = dependencies();
    const notes: string[] = [];
    deps.bump("vue", "^3.5.13", { in: packages });
    for (const dir of packages) {
      const pkg = deps.packages({ all: true }).find((p) => p.dir === dir);
      if (!pkg) continue;
      if (pkg.declaration("vue-template-compiler")) deps.remove("vue-template-compiler", { in: [dir] });
      if (pkg.declaration("@vue/compiler-sfc")) deps.remove("@vue/compiler-sfc", { in: [dir] });
      const vite = pkg.declaration("vite");
      const viteMajor = vite ? majorOf(vite) : 0;
      if (pkg.declaration("@vitejs/plugin-vue2")) deps.rename("@vitejs/plugin-vue2", "@vitejs/plugin-vue", { in: [dir], range: viteMajor >= 7 ? "^6.0.0" : "^5.2.4" });
      if (pkg.declaration("@vitejs/plugin-vue2-jsx")) deps.rename("@vitejs/plugin-vue2-jsx", "@vitejs/plugin-vue-jsx", { in: [dir], range: viteMajor >= 7 ? "^5.0.0" : "^4.1.2" });
      const loader = pkg.declaration("vue-loader");
      if (loader && majorOf(loader) < 16) deps.bump("vue-loader", "^17.4.2", { in: [dir] });
      const utils = pkg.declaration("@vue/test-utils");
      if (utils && majorOf(utils) < 2) {
        deps.bump("@vue/test-utils", "^2.4.6", { in: [dir] });
        notes.push(`${dir}/package.json: @vue/test-utils 2: tests need its new API (mount options, props instead of propsData, global.plugins)`);
      }
      for (const name of ["@vue/cli-service", "@vue/cli-plugin-babel"]) {
        if (pkg.declaration(name)) notes.push(`${dir}/package.json: ${name}: Vue CLI 5 builds Vue 3; check vue.config.js for Vue 2 only settings`);
      }
    }
    return notes;
  });

  await step("Point the Vite config at @vitejs/plugin-vue", forEachFile({ include: packages.map((dir) => (dir === "." ? "vite.config.*" : `${dir}/vite.config.*`)), exclude: EXCLUDE }, (file) => {
    const root = parse(file, { language: languageOf(file.path) }).root();
    const edits = root
      .findAll({ rule: { kind: "string", regex: "^['\"]@vitejs/plugin-vue2(-jsx)?['\"]$" } })
      .map((s) => s.replace(s.text().replace("plugin-vue2", "plugin-vue")));
    commitChanges(edits);
  }));

  // Read the result as Vue 3: an event emitted under a name the migration
  // couldn't read (a variable) is still undeclared, and Vue 3 would treat it
  // as a native listener on the root element.
  const undeclared = await step("Check emitted events are declared", forEachFile(inPackages(["vue"]), (file) => {
    if (!packages.includes(vueOwner(file.path))) return undefined;
    const m = vue3({ checkVersion: false });
    let root: SgNode;
    try {
      root = parse(file, { language: "html" }).root();
    } catch {
      return undefined;
    }
    const left: string[] = [];
    for (const c of m.findComponents(root)) {
      if (!m.optionOf(c, "emits")) continue;
      for (const call of m.findEmitCalls(c)) {
        if (call.event === null) left.push(`${m.at(call.node)}: $emit: the event name isn't a string; add it to emits`);
      }
    }
    return left.length ? left : undefined;
  }));

  return { packages, leftForYou: [...migrated.outputs.flat(), ...undeclared.outputs.flat(), ...build] };
}

/** The dir of the nearest package.json at or above `path` that declares vue (a nested package may be on another major). */
function vueOwner(path: string): string {
  const owners = dependencies()
    .packages({ all: true })
    .filter((pkg) => (pkg.dir === "." || path.startsWith(`${pkg.dir}/`)) && pkg.declaration("vue"))
    .sort((a, b) => b.dir.length - a.dir.length);
  return owners[0]?.dir ?? "";
}
