// Vue Router 3 → 4 for every package on vue-router 3: routers to
// createRouter and histories, route records, router APIs, <router-link> and
// <router-view>, imports; bumps vue-router to ^4.0.0, and returns what is
// left for a person, file by file. Root `new Vue({ router })` options stay:
// the Vue 2 → 3 migration turns them into app.use(router).
import { parse } from "codemod/ast-grep";
import { dependencies } from "codemod/deps";
import { commitChanges, forEachFile, step } from "codemod/workflow";
import { vueRouter } from "@codemod-models/vue-router-3";

import { describe, migrate, type MigrateOptions } from "./src/index.ts";

const EXTENSIONS = ["vue", "js", "jsx", "ts", "tsx", "mjs", "cjs", "mts", "cts"];
const EXCLUDE = ["**/node_modules/**", "**/dist/**", "**/build/**", "**/.nuxt/**"];

export default async function main() {
  const packages = await step("Find packages on Vue Router 3", () =>
    dependencies()
      .declarations("vue-router")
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
  const files = {
    include: packages.flatMap((dir) => EXTENSIONS.map((ext) => (dir === "." ? `**/*.${ext}` : `${dir}/**/*.${ext}`))),
    exclude: EXCLUDE,
  };

  // <router-link> with tag renders its own element in Vue Router 4, which needs the router's class names.
  const classes = await step("Read the routers' link classes", forEachFile(files, (file) => {
    if (file.path.endsWith(".vue") || !packages.includes(routerOwner(file.path))) return undefined;
    const root = parse(file, { language: languageOf(file.path) }).root();
    const found: MigrateOptions = {};
    for (const router of vueRouter({ checkVersion: false }).findRouters(root)) {
      const active = stringOf(router.linkActiveClassNode?.text());
      const exact = stringOf(router.linkExactActiveClassNode?.text());
      if (active) found.linkActiveClass = active;
      if (exact) found.linkExactActiveClass = exact;
    }
    return Object.keys(found).length ? found : undefined;
  }));
  const options: MigrateOptions = Object.assign({}, ...classes.outputs);

  const migrated = await step("Rewrite Vue Router 3 code", forEachFile(files, (file) => {
    if (!packages.includes(routerOwner(file.path))) return undefined;
    const root = parse(file, { language: languageOf(file.path) }).root();
    const { changes, leftForYou } = migrate(root, options);
    commitChanges(changes);
    return leftForYou.length ? leftForYou.map(describe) : undefined;
  }));

  await step("Bump vue-router to ^4.0.0", () => {
    dependencies().bump("vue-router", "^4.0.0", { in: packages });
  });

  return { packages, leftForYou: migrated.outputs.flat() };
}

function languageOf(path: string): string {
  if (path.endsWith(".vue")) return "html";
  if (path.endsWith(".tsx")) return "tsx";
  if (/\.[mc]?ts$/.test(path)) return "typescript";
  return "javascript";
}

function stringOf(text: string | undefined): string | null {
  const found = text ? /^(['"`])([^'"`$]*)\1$/.exec(text) : null;
  return found ? found[2] : null;
}

/** The dir of the nearest package.json at or above `path` that declares vue-router. */
function routerOwner(path: string): string {
  const owners = dependencies()
    .packages({ all: true })
    .filter((pkg) => (pkg.dir === "." || path.startsWith(`${pkg.dir}/`)) && pkg.declaration("vue-router"))
    .sort((a, b) => b.dir.length - a.dir.length);
  return owners[0]?.dir ?? "";
}
