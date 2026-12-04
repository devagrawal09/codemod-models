// Server code that reads a font or an image (OG image routes give fonts and a
// background image to next/og). Next.js's build traces those files and ships
// them next to the server; Vite bundles the module and leaves the file behind, so the read fails
// once the server runs from its output alone (a Docker runner that copies only
// .output). The migration records each read it understands, and the app's
// vite.config inlines the file in its place at build time; the source is left
// as it is, so a package shared with other Next.js apps keeps working there.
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
  const dirs = codeDirs(app).filter((dir) => dir !== app && dir !== ".");
  if (!dirs.length) return [];
  const glob = dirs.length === 1 ? `${dirs[0]}/**/*` : `{${dirs.join(",")}}/**/*`;
  const inside = (path: string, dir: string) => dir === "." || path.startsWith(`${dir}/`);
  // The package that owns a file is the deepest one around it: a package nested in a reached one counts only when it is reached too.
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
function codeDirs(appDir: string): string[] {
  const packages = dependencies().packages();
  const dirs = new Set<string>();
  const visit = (dir: string) => {
    if (dirs.has(dir)) return;
    dirs.add(dir);
    const pkg = packages.find((p) => p.dir === dir);
    for (const declaration of pkg?.declarations() ?? []) {
      if (declaration.local) visit(declaration.local.dir);
    }
  };
  visit(appDir === "" ? "." : appDir);
  return [...dirs];
}

const join = (...parts: string[]) => {
  const out: string[] = [];
  for (const part of parts.join("/").split("/")) {
    if (part === "" || part === ".") continue;
    if (part === "..") out.pop();
    else out.push(part);
  }
  return out.join("/");
};

const stringValue = (node: SgNode): string | null => (node.kind() === "string" ? node.text().slice(1, -1) : null);

/** `path.dirname(fileURLToPath(import.meta.url))`, with or without the namespaces. */
const MODULE_DIR = /^(path\.)?dirname\(\s*(url\.)?fileURLToPath\(\s*import\.meta\.url\s*\)\s*\)$/;

/** Module-level `const <name> = path.dirname(fileURLToPath(import.meta.url))`. */
function moduleDirNames(root: SgNode): Set<string> {
  const names = new Set<string>();
  for (const declarator of root.findAll({ rule: { kind: "variable_declarator" } })) {
    const name = declarator.field("name");
    const value = declarator.field("value");
    if (name?.kind() === "identifier" && value && MODULE_DIR.test(value.text().replace(/\s+/g, ""))) names.add(name.text());
  }
  return names;
}

/**
 * The font or image a call reads, relative to the target, for the two shapes the
 * migration knows: `join(process.cwd(), "assets/font.ttf")` (Next.js's OG
 * docs; the working directory is the app's under next dev, build and start)
 * and `path.join(<module dir>, "fonts/font.ttf")`. Null for anything else.
 */
function assetPath(call: SgNode, module: string, appDir: string, moduleDirs: Set<string>): string | null {
  const args = call.field("arguments")?.children().filter((c) => c.isNamed() && c.kind() !== "comment") ?? [];
  if (args.length !== 1 || args[0]!.kind() !== "call_expression") return null;
  const joined = args[0]!;
  if (!/^(path\.)?join$/.test(joined.field("function")?.text() ?? "")) return null;
  const [base, ...rest] = joined.field("arguments")?.children().filter((c) => c.isNamed() && c.kind() !== "comment") ?? [];
  const tail = rest.map(stringValue);
  if (!base || !tail.length || tail.some((s) => s === null)) return null;
  const relative = (tail as string[]).join("/");
  if (!ASSET_FILE.test(relative)) return null;
  if (base.text().replace(/\s+/g, "") === "process.cwd()") return join(appDir, relative);
  if (base.kind() === "identifier" && moduleDirs.has(base.text())) return join(module.split("/").slice(0, -1).join("/"), relative);
  return null;
}

/**
 * Reads of fonts and images in the app and the workspace packages it uses: the
 * ones the build inlines, and every other read of such a file, flagged with its line.
 */
export function findAssetReads(appDir: string): { inlined: InlinedRead[]; flagged: Flag[] } {
  const inlined: InlinedRead[] = [];
  const flagged: Flag[] = [];
  // One glob: files.list walks the whole target each call.
  const dirs = codeDirs(appDir);
  const glob = dirs.includes(".") ? "**/*" : `{${dirs.join(",")}}/**/*`;
  for (const module of files.list(glob)) {
    if (!SOURCE.test(module) || SKIP.test(module) || /\.d\.[cm]?ts$/.test(module)) continue;
    const text = files.read(module);
    if (!/readFile(Sync)?\b|\bfetch\(\s*new URL\(/.test(text) || !new RegExp(`\\.(${ASSET})\\b`, "i").test(text)) continue;
    const root = parse({ text, path: module, language: module.endsWith(".ts") || module.endsWith(".mts") || module.endsWith(".cts") ? "typescript" : "tsx" }).root();
    const moduleDirs = moduleDirNames(root);
    for (const call of root.findAll({ rule: { kind: "call_expression" } })) {
      const callee = call.field("function")?.text() ?? "";
      if (callee === "fetch") {
        const asset = fetchedAsset(call, module);
        if (asset && files.exists(asset)) inlined.push({ module, text: call.text(), file: asset, sync: false, response: true });
        else if (asset) flagged.push({ file: module, line: call.range().start.line + 1, why: `fetches ${asset}, which doesn't exist` });
        continue;
      }
      const sync = /(^|\.)readFileSync$/.test(callee);
      if (!sync && !/(^|\.)readFile$/.test(callee)) continue;
      const asset = assetPath(call, module, appDir, moduleDirs);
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
  if (!relative || base?.text().replace(/\s+/g, "") !== "import.meta.url" || !ASSET_FILE.test(relative)) return null;
  return join(module.split("/").slice(0, -1).join("/"), relative);
}

/** A read whose path is a variable the module sets to a font or image file name (`const font = "x.ttf"`). */
function callUsesFontName(call: SgNode, root: SgNode): boolean {
  const names = new Set(call.findAll({ rule: { kind: "identifier" } }).map((n) => n.text()));
  return root
    .findAll({ rule: { kind: "variable_declarator" } })
    .some((d) => names.has(d.field("name")?.text() ?? "") && ASSET_IN_TEXT.test(d.field("value")?.text() ?? ""));
}
