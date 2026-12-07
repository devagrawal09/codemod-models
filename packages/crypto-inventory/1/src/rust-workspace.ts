import { parse, type SgNode } from "codemod/ast-grep";
import { files } from "codemod/files";
import { crateKey } from "./versions.ts";

const NAME = /^[A-Za-z_]\w*$/;
const join = (dir: string, part: string) => dir ? `${dir}/${part}` : part;
const dirname = (path: string) => path.slice(0, Math.max(0, path.lastIndexOf("/")));

type CargoLibrary = { package: string; crate: string; version?: string; dir: string };

/** Map a semantic declaration back to its Cargo library and Rust module, not to the caller's spelling. */
export function rustWorkspace() {
  const sources = new Map<string, string | null>();
  const read = (path: string) => {
    if (!sources.has(path)) {
      let text: string | null = null;
      try { if (files.exists(path)) text = files.read(path); } catch { /* unavailable: no proof */ }
      sources.set(path, text);
    }
    return sources.get(path) ?? null;
  };
  const libraries = new Map<string, CargoLibrary | null>();
  function library(file: string): CargoLibrary | null {
    if (file.startsWith("/") || file.split("/").includes("..")) return null;
    let dir = dirname(file);
    const visited: string[] = [];
    let found: CargoLibrary | null = null;
    for (;;) {
      if (libraries.has(dir)) { found = libraries.get(dir) ?? null; break; }
      visited.push(dir);
      const manifest = read(join(dir, "Cargo.toml"));
      const sections = manifest?.split(/^\s*\[/m).slice(1) ?? [];
      const pkg = sections.find((section) => /^package\]\s*(?:#.*)?\r?\n/.test(section));
      if (pkg) {
        const lib = sections.find((section) => /^lib\]\s*(?:#.*)?\r?\n/.test(section));
        const packageName = /^\s*name\s*=\s*["']([\w-]+)["']\s*(?:#.*)?$/m.exec(pkg)?.[1];
        const libName = lib && /^\s*name\s*=\s*["']([\w-]+)["']\s*(?:#.*)?$/m.exec(lib)?.[1];
        const version = /^\s*version\s*=\s*["']([^"']+)["']\s*(?:#.*)?$/m.exec(pkg)?.[1];
        // Only the default library source tree is attributed. Never label a package's
        // bin, tests, or a custom #[path]/[lib] path as its published library module.
        if (packageName && !/^\s*autolib\s*=\s*false\b/m.test(pkg) &&
            (!lib || !/^\s*path\s*=/m.test(lib) || /^\s*path\s*=\s*["']src\/lib\.rs["']\s*(?:#.*)?$/m.test(lib))) {
          found = { package: crateKey(packageName), crate: crateKey(libName || packageName), version, dir };
        }
        break;
      }
      if (!dir) break;
      dir = dirname(dir);
    }
    for (const path of visited) libraries.set(path, found);
    return found;
  }

  const parsed = new Map<string, SgNode>();
  const modules = new Map<string, { crate: string; path: string[] } | null>();
  function moduleInFile(file: string): { crate: string; path: string[] } | null {
    if (modules.has(file)) return modules.get(file) ?? null;
    const result = findModule(file);
    modules.set(file, result);
    return result;
  }
  function findModule(file: string) {
    const cargo = library(file);
    if (!cargo) return null;
    const src = join(cargo.dir, "src") + "/";
    if (!file.startsWith(src) || !file.endsWith(".rs")) return null;
    const relative = file.slice(src.length);
    if (relative === "lib.rs") return { crate: cargo.crate, path: [] };
    const segments = relative.replace(/\/mod\.rs$/, "").replace(/\.rs$/, "").split("/");
    if (segments[0] === "bin" || !segments.every((segment) => NAME.test(segment))) return null;
    let parent = src + "lib.rs";
    for (let i = 0; i < segments.length; i++) {
      const leaf = segments[i]!;
      const root = parsed.get(parent) ?? (() => {
        const text = read(parent);
        if (text === null) return null;
        try {
          const node = parse({ path: parent, text }).root();
          parsed.set(parent, node);
          return node;
        } catch { return null; }
      })();
      const declarations = root?.children().filter((node) => node.kind() === "mod_item" &&
        node.field("name")?.text() === leaf && !node.field("body")) ?? [];
      const declaration = declarations.length === 1 ? declarations[0] : null;
      if (!declaration) return null;
      // Outer attributes are siblings. Do not guess when the source file was remapped.
      for (let prev = declaration.prev(); prev; prev = prev.prev()) {
        if (String(prev.kind()).endsWith("comment")) continue;
        if (prev.kind() !== "attribute_item") break;
        if (/\bpath\s*=/.test(prev.text())) return null;
      }
      const base = src + segments.slice(0, i + 1).join("/");
      const candidates = [`${base}.rs`, `${base}/mod.rs`].filter((path) => read(path) !== null);
      if (candidates.length !== 1) return null;
      parent = candidates[0]!;
    }
    return parent === file ? { crate: cargo.crate, path: segments } : null;
  }

  function item(declaration: SgNode) {
    const name = declaration.field("name")?.text();
    if (!name || !NAME.test(name)) return null;
    const module = moduleInFile(declaration.getRoot().relativeFilename());
    if (!module) return null;
    const inline: string[] = [];
    for (const parent of declaration.ancestors()) {
      if (parent.kind() === "source_file" || parent.kind() === "declaration_list") continue;
      if (parent.kind() !== "mod_item") return null;
      const segment = parent.field("name")?.text();
      if (!segment || !NAME.test(segment)) return null;
      inline.unshift(segment);
    }
    return { crate: module.crate, path: [module.crate, ...module.path, ...inline, name] };
  }
  return { library, item };
}
