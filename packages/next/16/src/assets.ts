import { parse, type SgNode } from "codemod/ast-grep";
import { dependencies } from "codemod/deps";
import { files } from "codemod/files";

/** One read of a font or image the build replaces with the file's bytes. Paths are relative to the target. */
export interface InlinedRead {
  module: string;
  /** The call as written, which the build looks for and replaces. */
  text: string;
  file: string;
  /** readFileSync: the bytes; readFile: a promise of them. */
  sync: boolean;
  /** `fetch(new URL("./font.otf", import.meta.url))`: a promise of a Response with them. */
  response?: boolean;
}

export interface Flag {
  file: string;
  line?: number;
  why: string;
}

const ASSET = "ttf|otf|woff2?|png|jpe?g|gif|webp|avif|svg|ico";
const ASSET_FILE = new RegExp(`\\.(${ASSET})$`, "i");
const ASSET_IN_TEXT = new RegExp(`\\.(${ASSET})["'\`]`, "i");
const SOURCE = /\.(ts|tsx|js|jsx|mjs|cjs|mts|cts)$/;
const SKIP = /(^|\/)(node_modules|\.next|\.output|dist|build|coverage)\//;

/**
 * The source modules of the workspace packages the app depends on (directly or through another of
 * them), outside the app's own directory: no installed packages, build output or declaration files.
 */
export function workspacePackageSources(appDir: string): string[] {
  const app = appDir === "" ? "." : appDir;
  const dirs = codeDirs(app).dirs.filter((dir) => dir !== app && dir !== ".");
  if (!dirs.length) return [];
  const glob = dirs.length === 1 ? `${dirs[0]}/**/*` : `{${dirs.join(",")}}/**/*`;
  const inside = (path: string, dir: string) => dir === "." || path.startsWith(`${dir}/`);
  const packageDirs = dependencies()
    .packages({ all: true })
    .map((p) => p.dir)
    .sort((a, b) => b.length - a.length);
  const reached = new Set(dirs);
  return files.list(glob).filter((path) => {
    if (!SOURCE.test(path) || SKIP.test(path) || /\.d\.[cm]?ts$/.test(path)) return false;
    const owner = packageDirs.find((dir) => inside(path, dir));
    return owner !== undefined && reached.has(owner);
  });
}

/** The app's directory and the workspace packages it depends on, directly or through another of them. */
function codeDirs(appDir: string): { dirs: string[]; flagged: Flag[] } {
  const deps = dependencies();
  const dirs = new Set<string>();
  const flagged: Flag[] = [];
  const visit = (dir: string) => {
    if (dirs.has(dir)) return;
    dirs.add(dir);
    const pkg = deps.package(dir);
    for (const declaration of pkg?.declarations() ?? []) {
      if (declaration.local) visit(declaration.local.dir);
      else if (declaration.protocol === "workspace") flagged.push({
        file: pkg!.manifest,
        why: `workspace package ${declaration.name} could not be resolved; its font and asset reads are unknown`,
      });
    }
  };
  visit(appDir === "" ? "." : appDir);
  return { dirs: [...dirs], flagged };
}

export function unresolvedAssetWorkspaces(appDir: string): Flag[] {
  return codeDirs(appDir).flagged;
}

const join = (...parts: string[]): string | null => {
  const out: string[] = [];
  for (const part of parts.join("/").split("/")) {
    if (part === "" || part === ".") continue;
    if (part === "..") {
      if (!out.length) return null;
      out.pop();
    }
    else out.push(part);
  }
  return out.join("/");
};

const stringValue = (node: SgNode): string | null => (node.kind() === "string" && !node.text().includes("\\") ? node.text().slice(1, -1) : null);

/** Import bindings for Node built-ins. Keep unrecognized or possibly shadowed functions opaque. */
function nativeCalls(root: SgNode) {
  const bindings = new Map<string, { source: string; name: string }>();
  const shadows = new Set<string>();
  for (const statement of root.children()) {
    if (statement.kind() !== "import_statement" || /^import\s+type\b/.test(statement.text())) continue;
    const raw = statement.field("source");
    const source = raw && stringValue(raw)?.replace(/^node:/, "");
    if (!source) continue;
    const add = (local: string, name: string) => {
      if (["path", "url", "fs", "fs/promises", "process"].includes(source)) bindings.set(local, { source, name });
      else shadows.add(local);
    };
    const clause = statement.children().find(node => node.kind() === "import_clause");
    for (const imported of clause?.children() ?? []) {
      if (imported.kind() === "identifier") add(imported.text(), "*");
      if (imported.kind() === "namespace_import") {
        const local = imported.children().find(node => node.kind() === "identifier");
        if (local) add(local.text(), "*");
      }
      if (imported.kind() === "named_imports") {
        for (const spec of imported.children().filter(node => node.kind() === "import_specifier" && !/^type\s+/.test(node.text()))) {
          const name = spec.field("name")?.text();
          if (name) add(spec.field("alias")?.text() ?? name, name);
        }
      }
    }
  }
  for (const kind of ["variable_declarator", "function_declaration", "class_declaration", "required_parameter", "optional_parameter"]) {
    for (const node of root.findAll({ rule: { kind } })) {
      const pattern = node.field("name") ?? node.field("pattern");
      if (pattern?.kind() === "identifier") shadows.add(pattern.text());
      else if (pattern) for (const id of pattern.findAll({ rule: { any: [{ kind: "identifier" }, { kind: "shorthand_property_identifier_pattern" }] } })) shadows.add(id.text());
    }
  }
  for (const node of root.findAll({ rule: { kind: "arrow_function" } })) {
    const parameter = node.field("parameter");
    if (parameter?.kind() === "identifier") shadows.add(parameter.text());
  }
  const native = (node: SgNode | null) => {
    const [local, ...suffix] = (node?.text().replace(/\s+/g, "") ?? "").split(".");
    const binding = bindings.get(local!);
    if (!binding || shadows.has(local!)) return null;
    const names = [...(binding.name === "*" ? [] : [binding.name]), ...suffix];
    return [binding.source, ...names].join("/");
  };
  return { native, global: (name: string) => !shadows.has(name) && !bindings.has(name) };
}

/** Module-level `const <name> = path.dirname(fileURLToPath(import.meta.url))`. */
function moduleDirNames(root: SgNode, native: ReturnType<typeof nativeCalls>["native"]): Set<string> {
  const names = new Set<string>();
  for (const declarator of root.findAll({ rule: { kind: "variable_declarator" } })) {
    const name = declarator.field("name");
    const value = declarator.field("value");
    if (name?.kind() !== "identifier" || value?.kind() !== "call_expression") continue;
    const statement = declarator.parent();
    if (statement?.kind() !== "lexical_declaration" || !/^const\b/.test(statement.text()) || statement.parent()?.kind() !== "program") continue;
    const inner = value.field("arguments")?.children().find(node => node.isNamed());
    if (native(value.field("function")) === "path/dirname" && inner?.kind() === "call_expression" &&
      native(inner.field("function")) === "url/fileURLToPath" &&
      inner.field("arguments")?.text().replace(/\s+/g, "") === "(import.meta.url)") names.add(name.text());
  }
  return names;
}

/**
 * The font or image a call reads, relative to the target, for the two shapes the
 * migration knows: `join(process.cwd(), "assets/font.ttf")` (Next.js's OG
 * docs; the working directory is the app's under next dev, build and start)
 * and `path.join(<module dir>, "fonts/font.ttf")`. Null for anything else.
 */
function assetPath(call: SgNode, module: string, appDir: string, moduleDirs: Set<string>, bindings: ReturnType<typeof nativeCalls>): string | null {
  const args = call.field("arguments")?.children().filter((c) => c.isNamed() && c.kind() !== "comment") ?? [];
  if (args.length !== 1 || args[0]!.kind() !== "call_expression") return null;
  const joined = args[0]!;
  if (bindings.native(joined.field("function")) !== "path/join") return null;
  const [base, ...rest] = joined.field("arguments")?.children().filter((c) => c.isNamed() && c.kind() !== "comment") ?? [];
  const tail = rest.map(stringValue);
  if (!base || !tail.length || tail.some((s) => s === null)) return null;
  const relative = (tail as string[]).join("/");
  if (!ASSET_FILE.test(relative)) return null;
  if (base.text().replace(/\s+/g, "") === "process.cwd()" && bindings.global("process")) return join(appDir, relative);
  if (base.kind() === "identifier" && moduleDirs.has(base.text())) return join(module.split("/").slice(0, -1).join("/"), relative);
  return null;
}

/**
 * Reads of fonts and images in the app and the workspace packages it uses: the
 * ones the build inlines, and every other read of such a file, flagged with its line.
 */
export function findAssetReads(appDir: string): { inlined: InlinedRead[]; flagged: Flag[] } {
  const inlined: InlinedRead[] = [];
  const { dirs, flagged } = codeDirs(appDir);
  const reached = new Set(dirs);
  const packages = dependencies().packages({ all: true }).sort((a, b) => b.dir.length - a.dir.length);
  const modules = new Set(dirs.flatMap(dir => files.list(dir === "." ? "**/*" : `${dir}/**/*`)));
  for (const module of modules) {
    if (!SOURCE.test(module) || SKIP.test(module) || /\.d\.[cm]?ts$/.test(module)) continue;
    const owner = packages.find(p => p.dir === "." || module.startsWith(`${p.dir}/`));
    if (!owner || !reached.has(owner.dir)) continue;
    const text = files.read(module);
    if (!/readFile(Sync)?\b|\bfetch\(\s*new URL\(/.test(text) || !new RegExp(`\\.(${ASSET})\\b`, "i").test(text)) continue;
    const root = parse({ text, path: module, language: module.endsWith(".ts") || module.endsWith(".mts") || module.endsWith(".cts") ? "typescript" : "tsx" }).root();
    const bindings = nativeCalls(root);
    const moduleDirs = moduleDirNames(root, bindings.native);
    for (const call of root.findAll({ rule: { kind: "call_expression" } })) {
      const callee = call.field("function")?.text() ?? "";
      if (callee === "fetch" && bindings.global("fetch") && bindings.global("URL")) {
        const asset = fetchedAsset(call, module);
        if (asset && files.exists(asset)) inlined.push({ module, text: call.text(), file: asset, sync: false, response: true });
        else if (asset) flagged.push({ file: module, line: call.range().start.line + 1, why: `fetches ${asset}, which doesn't exist` });
        continue;
      }
      const native = bindings.native(call.field("function"));
      const sync = native === "fs/readFileSync";
      const promise = native === "fs/promises/readFile";
      if (!sync && !promise && !/(^|\.)(readFile|readFileSync)$/.test(callee)) continue;
      const asset = sync || promise ? assetPath(call, module, appDir, moduleDirs, bindings) : null;
      const line = call.range().start.line + 1;
      if (asset && files.exists(asset)) {
        inlined.push({ module, text: call.text(), file: asset, sync });
      } else if (asset) {
        flagged.push({ file: module, line, why: `reads ${asset}, which doesn't exist` });
      } else if (ASSET_IN_TEXT.test(call.text()) || callUsesFontName(call, root)) {
        flagged.push({ file: module, line, why: "reads a font or image in a way the migration doesn't follow; ship the file with the server or inline it" });
      }
    }
  }
  return { inlined, flagged };
}

/**
 * The font or image `fetch(new URL("./font.otf", import.meta.url))` loads (the edge runtime's way, in
 * Next.js's OG examples), relative to the target; null for any other fetch. Node's fetch can't load file: URLs.
 */
function fetchedAsset(call: SgNode, module: string): string | null {
  const [arg, ...rest] = call.field("arguments")?.children().filter((c) => c.isNamed() && c.kind() !== "comment") ?? [];
  if (!arg || rest.length || arg.kind() !== "new_expression" || arg.field("constructor")?.text() !== "URL") return null;
  const [path, base] = arg.field("arguments")?.children().filter((c) => c.isNamed() && c.kind() !== "comment") ?? [];
  const relative = path ? stringValue(path) : null;
  if (!relative || /^(?:\/|[A-Za-z][A-Za-z0-9+.-]*:)/.test(relative) ||
      base?.text().replace(/\s+/g, "") !== "import.meta.url" || !ASSET_FILE.test(relative)) return null;
  return join(module.split("/").slice(0, -1).join("/"), relative);
}

/** A read whose path is a variable the module sets to a font or image file name (`const font = "x.ttf"`). */
function callUsesFontName(call: SgNode, root: SgNode): boolean {
  const names = new Set(call.findAll({ rule: { kind: "identifier" } }).map((n) => n.text()));
  return root
    .findAll({ rule: { kind: "variable_declarator" } })
    .some((d) => names.has(d.field("name")?.text() ?? "") && ASSET_IN_TEXT.test(d.field("value")?.text() ?? ""));
}
