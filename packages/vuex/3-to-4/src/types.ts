// The `$store` type: Vuex 3 typed `this.$store` for every component; Vuex 4
// leaves it to the project, as a ComponentCustomProperties declaration.

import { parse, type SgNode } from "codemod/ast-grep";
import { files } from "codemod/files";
import type { CommitChange } from "codemod/workflow";
import { vuex as vuex3, scriptRoots } from "@codemod-models/vuex-3";
import { vuex as vuex4 } from "@codemod-models/vuex-4";

const SOURCE = /\.(m?[jt]sx?|vue|d\.ts)$/;
const SKIP = /(^|\/)(node_modules|dist|build|\.git|coverage)\//;

function languageOf(path: string): string {
  if (path.endsWith(".vue")) return "html";
  if (path.endsWith(".tsx")) return "tsx";
  if (/\.[mc]?ts$/.test(path)) return "typescript";
  return "javascript";
}

function rootsOf(path: string): SgNode[] {
  const root = parse({ text: files.read(path), path, language: languageOf(path) }).root();
  return path.endsWith(".vue") ? scriptRoots(root) : [root];
}

function dirname(path: string): string {
  const i = path.lastIndexOf("/");
  return i < 0 ? "" : path.slice(0, i);
}

/** `path` relative to `fromDir`, as an import specifier (`./store`, `../types`). */
function relative(fromDir: string, path: string): string {
  const from = fromDir ? fromDir.split("/") : [];
  const to = path.split("/");
  let common = 0;
  while (common < from.length && common < to.length - 1 && from[common] === to[common]) common++;
  const up = from.length - common;
  const rest = to.slice(common).join("/");
  return (up ? "../".repeat(up) : "./") + rest;
}

export interface StoreTypes {
  /** The declaration file to create, or [] when none is needed. */
  changes: CommitChange[];
  /** Why the declaration is (or isn't) added, or what is left: `file: reason` lines. */
  notes: string[];
}

/**
 * The ComponentCustomProperties declaration package `dir` needs: one when
 * it is TypeScript (a tsconfig.json, .ts files or `<script lang="ts">`),
 * reads `$store`, and declares no `$store` type of its own. It types the
 * store with the store's state type (`new Vuex.Store<RootState>`) when
 * that type can be imported, else with `any`, as Vuex 3 did.
 */
export function storeTypes(dir: string): StoreTypes {
  const prefix = dir === "." || dir === "" ? "" : `${dir}/`;
  const paths = files.list(`${prefix}**/*`).filter((p) => SOURCE.test(p) && !SKIP.test(p.slice(prefix.length)));
  const texts = new Map(paths.map((p) => [p, files.read(p)]));
  const typescript =
    files.exists(`${prefix}tsconfig.json`) ||
    [...texts].some(([p, t]) => /\.[mc]?tsx?$/.test(p) && !p.endsWith(".d.ts") && /["']vuex["']|\$store/.test(t)) ||
    [...texts].some(([p, t]) => p.endsWith(".vue") && /<script[^>]*\blang=["']tsx?["']/.test(t));
  if (!typescript) return { changes: [], notes: [] };
  if (![...texts.values()].some((t) => t.includes("$store"))) return { changes: [], notes: [] };
  for (const [path, text] of texts) {
    if (!text.includes("ComponentCustomProperties") || path.endsWith(".vue")) continue;
    for (const root of rootsOf(path)) {
      if (vuex4({ checkVersion: false }).findComponentStoreTypes(root).length) return { changes: [], notes: [] };
    }
  }
  const outDir = files.exists(`${prefix}src`) || paths.some((p) => p.startsWith(`${prefix}src/`)) ? `${prefix}src` : dir === "." ? "" : dir;
  const name = files.exists(`${outDir ? `${outDir}/` : ""}vuex.d.ts`) ? "vuex-store.d.ts" : "vuex.d.ts";
  const out = `${outDir ? `${outDir}/` : ""}${name}`;

  const notes: string[] = [];
  let state: { type: string; from: string; isDefault: boolean } | null = null;
  for (const [path, text] of texts) {
    if (state || !/["']vuex["'/]/.test(text) || path.endsWith(".d.ts")) continue;
    for (const root of rootsOf(path)) {
      for (const store of vuex3({ checkVersion: false }).findStores(root)) {
        const type = store.typeArgumentsNode?.children().find((c) => c.isNamed())?.text();
        if (!type) continue;
        const found = stateImport(root, type, path, dirname(out));
        if (found) state = { type, ...found };
        else notes.push(`${path}: the store's state type ${type} isn't exported, so ${out} types $store as Store<any>; export ${type} and use it there`);
      }
    }
  }
  const changes = vuex4({ checkVersion: false }).addComponentStoreType(out, state ? { stateType: state.type, stateFrom: state.from, stateDefault: state.isDefault } : {});
  notes.unshift(`${out}: added; Vuex 4 doesn't type this.$store, so this declares it for every component`);
  return { changes, notes };
}

/** Where the d.ts in `outDir` imports `type` from: the store file when it exports it, or where the store file imports it from. */
function stateImport(program: SgNode, type: string, storePath: string, outDir: string): { from: string; isDefault: boolean } | null {
  const bare = type.replace(/<.*$/, "");
  for (const statement of program.children()) {
    if (statement.is("export_statement")) {
      const decl = statement.field("declaration");
      if (decl?.field("name")?.text() === bare) return { from: relative(outDir, storePath.replace(/\.(m?[jt]sx?)$/, "")), isDefault: false };
    }
    if (statement.is("import_statement") && statement.text().includes(bare)) {
      const source = statement.field("source")?.text().slice(1, -1) ?? "";
      const clause = statement.children().find((c) => c.is("import_clause"));
      const isDefault = clause?.children().some((c) => c.is("identifier") && c.text() === bare) ?? false;
      const from = source.startsWith(".") ? relative(outDir, normalize(`${dirname(storePath)}/${source}`)) : source;
      return { from, isDefault };
    }
  }
  return null;
}

function normalize(path: string): string {
  const parts: string[] = [];
  for (const part of path.split("/")) {
    if (part === "" || part === ".") continue;
    if (part === "..") parts.pop();
    else parts.push(part);
  }
  return parts.join("/");
}
