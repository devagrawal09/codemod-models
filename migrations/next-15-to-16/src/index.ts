// @codemod-models/next-15-to-16: helpers that rewrite Next.js 15 code into Next.js 16 code.
// Each reads with the Next.js 15 model and writes with the Next.js 16 one,
// which is created with { checkVersion: false } because the app's
// package.json still declares 15 until the migration bumps it.
import type { Edit, SgNode } from "codemod/ast-grep";
import { symbols } from "codemod/ast-grep";
import { moveFile, type FileChange } from "codemod/ast-edit";
import { next as next15 } from "@codemod-models/next-15";
import { next as next16 } from "@codemod-models/next-16";

export type Change = Edit | FileChange;

/** The `next/cache` names Next.js 16 made stable. */
export const CACHE_RENAMES: Readonly<Record<string, string>> = {
  unstable_cacheTag: "cacheTag",
  unstable_cacheLife: "cacheLife",
};

function fileOf(node: SgNode): string {
  return node.getRoot().relativeFilename().replace(/\\/g, "/");
}

function languageOf(path: string): "tsx" | "typescript" | "javascript" {
  if (path.endsWith(".tsx")) return "tsx";
  if (/\.(ts|mts|cts)$/.test(path)) return "typescript";
  return "javascript";
}

/** The top-level declaration's name node for `name` (function, class or variable), or null. */
function declaredName(root: SgNode, name: string): SgNode | null {
  for (const child of root.children()) {
    const decl = child.kind() === "export_statement" ? child.field("declaration") : child;
    if (!decl) continue;
    if (["function_declaration", "class_declaration", "generator_function_declaration"].includes(String(decl.kind()))) {
      if (decl.field("name")?.text() === name) return decl.field("name");
    }
    if (decl.kind() === "lexical_declaration" || decl.kind() === "variable_declaration") {
      for (const declarator of decl.findAll({ rule: { kind: "variable_declarator" } })) {
        const id = declarator.field("name");
        if (id?.kind() === "identifier" && id.text() === name) return id;
      }
    }
  }
  return null;
}

/**
 * Moves an app's middleware.ts to proxy.ts and renames its `middleware`
 * export to `proxy` (a declared `middleware` and its uses, or the alias in
 * `export { handler as middleware }`). A default export stays as it is.
 * `node` is any file of the app, or its path. Nothing when the app has no
 * middleware.ts; throws when proxy.ts already exists, or when the app isn't
 * on Next.js 15.
 *
 * ```ts
 * commitChanges(migrateMiddlewareToProxy("package.json"));
 * ```
 */
export function migrateMiddlewareToProxy(node: SgNode | string): Change[] {
  const middleware = next15().middlewareOf(node);
  if (!middleware) return [];
  const existing = next16({ checkVersion: false }).middlewareOf(middleware.file);
  if (existing?.kind === "proxy") {
    throw new Error(`${middleware.file} can't move to ${existing.file}: it exists`);
  }
  const root = middleware.node;
  const changes: Change[] = [moveFile(middleware.file, middleware.file.replace(/middleware(\.[^./]+)$/, "proxy$1"))];
  const renamed = new Set<number>();
  const rename = (id: SgNode) => {
    if (renamed.has(id.id()) || fileOf(id) !== middleware.file) return;
    renamed.add(id.id());
    changes.push(id.replace("proxy"));
  };
  for (const spec of root.findAll({ rule: { kind: "export_specifier" } })) {
    const alias = spec.field("alias");
    if (alias?.text() === "middleware") rename(alias);
  }
  const local = declaredName(root, "middleware");
  if (local) {
    rename(local);
    for (const ref of symbols(languageOf(middleware.file)).references.get(local) ?? []) {
      // References can come back as the import or export specifier around the identifier.
      const id = ref.node.kind() === "identifier" ? ref.node : ref.node.find({ rule: { kind: "identifier", regex: "^middleware$" } });
      if (id) rename(id);
    }
    for (const spec of root.findAll({ rule: { kind: "export_specifier" } })) {
      const name = spec.field("name");
      if (!spec.field("alias") && name?.text() === "middleware") rename(name);
    }
  }
  return changes;
}

/**
 * Awaits every request API the file reads synchronously (`cookies().get()`,
 * `params.id`), which Next.js 16 no longer supports, and makes the functions
 * around them async. Throws, naming the file and line, for a read it can't
 * await safely: in a client component, or in a function Next.js doesn't call
 * itself.
 */
export function migrateRequestApis(node: SgNode): Edit[] {
  const reads = next15().findRequestApis(node).filter((use) => use.access === "read");
  if (!reads.length) return [];
  return next16({ checkVersion: false }).awaitRequestApis(node);
}

/**
 * Renames `unstable_cacheTag` and `unstable_cacheLife` from `next/cache` to
 * `cacheTag` and `cacheLife`, with their uses when the local name was the
 * imported one.
 */
export function migrateCacheApis(node: SgNode): Edit[] {
  const old = next15();
  old.appOf(node);
  const n16 = next16({ checkVersion: false });
  const names = new Set(
    old.findNextImports(node).filter((i) => i.module === "next/cache" && i.imported in CACHE_RENAMES).map((i) => i.imported),
  );
  return [...names].flatMap((name) =>
    n16.replaceNextImport(node, { module: "next/cache", imported: name }, { module: "next/cache", imported: CACHE_RENAMES[name] }),
  );
}
