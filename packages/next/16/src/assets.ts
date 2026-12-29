import { parse, type SgNode } from "codemod/ast-grep";
import { dependencies } from "codemod/deps";
import { files } from "codemod/files";
import { symbols } from "codemod/semantic";
import { fileOf, languageOf } from "./syntax.ts";
import { runtimeIgnoredPaths } from "./runtime-ignore.ts";
import { FORBIDDEN_RUNTIME_PATH } from "./runtime-path-policy.ts";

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

export interface RuntimeAssetRead {
  module: string;
  call: string;
  /** The first argument as written. Only the parsed file-system call is rewritten. */
  argument: string;
  files: string[];
  /** Exact file within the app, or a cwd-relative directory with a known data file extension. */
  file?: string;
  directory?: string;
  /** Paths are relative to the workspace instead of the app for package assets. */
  packagePrefix?: string;
  packageDirectory?: string;
  require?: boolean;
  glob?: "cwd" | "pattern";
  /** Native operation, including whether the call returns a promise, takes a callback, or is sync. */
  listing?: string;
  moduleRelative?: boolean;
  extension?: string;
}

const ASSET = "ttf|otf|woff2?|png|jpe?g|gif|webp|avif|svg|ico";
const ASSET_FILE = new RegExp(`\\.(${ASSET})$`, "i");
const ASSET_IN_TEXT = new RegExp(`\\.(${ASSET})["'\`]`, "i");
const SOURCE = /\.(ts|tsx|js|jsx|mjs|cjs|mts|cts)$/;
const SKIP = /(^|\/)(node_modules|\.next|\.output|dist|build|coverage)\//;
const FS_READ = /^(?:fs|fs\/promises)\/(?:readFile(?:Sync)?|readdir(?:Sync)?|createReadStream|opendir(?:Sync)?|open(?:Sync)?|readlink(?:Sync)?|realpath(?:Sync)?|stat(?:Sync)?|lstat(?:Sync)?|access(?:Sync)?|existsSync)$/;
const LOCAL_SCHEMA = /(?:fumadocs-openapi|@fumadocs\/(?:asyncapi|graphql))\/server/;
const READ_TEXT = /\b(?:readFile(?:Sync)?|readdir(?:Sync)?|createReadStream|opendir(?:Sync)?|open(?:Sync)?|readlink(?:Sync)?|realpath(?:Sync)?|stat(?:Sync)?|lstat(?:Sync)?|access(?:Sync)?|existsSync|createRequire|twoslash|glob(?:Sync)?)\b|\brequire\s*\.\s*resolve\b|\b(?:import|require|fetch)\(\s*(?:`|new URL\()/;

/**
 * The source modules of the workspace packages the app depends on (directly or through another of
 * them), outside the app's own directory: no installed packages, build output or declaration files.
 */
export function workspacePackageSources(appDir: string, { mdx = false } = {}): string[] {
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
    if (!(SOURCE.test(path) || mdx && /\.mdx$/i.test(path)) || SKIP.test(path) || /\.d\.[cm]?ts$/.test(path)) return false;
    const owner = packageDirs.find((dir) => inside(path, dir));
    return owner !== undefined && reached.has(owner);
  });
}

/** The app's directory and the workspace packages it depends on, directly or through another of them. */
function codeDirs(appDir: string, checkInstalled = false): { dirs: string[]; flagged: Flag[] } {
  const deps = dependencies();
  const dirs = new Set<string>();
  const flagged: Flag[] = [];
  // npm, Yarn and Bun link a workspace member for a plain range its version satisfies ("msgs": "*");
  // pnpm links only workspace:* (by default), which the declaration resolves itself.
  const linksRanges = deps.packageManager !== null && deps.packageManager.name !== "pnpm";
  const members = new Map(linksRanges || checkInstalled
    ? deps.packages().filter((p) => p.dir !== "." && p.name).map((p) => [p.name, p])
    : []);
  const memberFor = (declaration: { name: string; protocol: string; accepts(version: string): boolean | null }) => {
    const member = linksRanges && declaration.protocol === "registry" ? members.get(declaration.name) : undefined;
    return member && (member.version === null || declaration.accepts(member.version) !== false) ? member : undefined;
  };
  const visit = (dir: string) => {
    if (dirs.has(dir)) return;
    dirs.add(dir);
    const pkg = deps.package(dir);
    for (const declaration of pkg?.declarations() ?? []) {
      const installed = checkInstalled && (members.has(declaration.name) || /^(file|link|portal):/.test(declaration.range))
        ? (() => { try { return declaration.installed(); } catch { return null; } })() : null;
      const localDir = installed ? installed.dir : (declaration.local ?? memberFor(declaration))?.dir;
      if (localDir !== null && localDir !== undefined) visit(localDir);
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

/** Direct and transitive local package directories, including the selected app. */
export function getWorkspaceDependencyDirs(appDir: string): string[] {
  return codeDirs(appDir, true).dirs;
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
      if (["path", "url", "fs", "fs/promises", "process", "module", "fumadocs-openapi/server", "@fumadocs/asyncapi/server", "@fumadocs/graphql/server"].includes(source)) bindings.set(local, { source, name });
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

const argsOf = (call: SgNode) => call.field("arguments")?.children().filter((c) => c.isNamed() && c.kind() !== "comment") ?? [];
const bare = (node: SgNode | null | undefined) => node?.text().replace(/\s+/g, "") ?? "";
const relative = (path: string) => !/^(?:\/|\\|[A-Za-z][A-Za-z0-9+.-]*:)/.test(path);
const parentDir = (file: string) => file.split("/").slice(0, -1).join("/");

type ReadPath = { origin: "cwd" | "module"; prefix: string; dynamic: boolean; extension?: string };
type RuntimeRead = { file: string; line: number; callers: Set<string>; path: ReadPath; manual: boolean };

/** Only unwind unique, earlier `const`s. Do not evaluate arbitrary expressions or function calls. */
function localConstants(root: SgNode) {
  const found = new Map<string, SgNode | null>();
  for (const kind of ["variable_declarator", "required_parameter", "optional_parameter"]) {
    for (const decl of root.findAll({ rule: { kind } })) {
      const name = decl.field("name") ?? decl.field("pattern");
      if (name?.kind() !== "identifier") continue;
      const parent = decl.parent();
      found.set(name.text(), !found.has(name.text()) && parent?.kind() === "lexical_declaration" &&
        /^const\b/.test(parent.text()) ? decl.field("value") : null);
    }
  }
  return found;
}

function readPath(arg: SgNode | undefined, constants: ReturnType<typeof localConstants>,
  moduleDirs: ReadonlySet<string>, bindings: ReturnType<typeof nativeCalls>, depth = 0): ReadPath | null {
  if (!arg || depth > 5) return null;
  const child = (node: SgNode | undefined) => readPath(node, constants, moduleDirs, bindings, depth + 1);
  const text = stringValue(arg);
  if (text !== null) return relative(text) ? { origin: "cwd", prefix: text, dynamic: false } : null;
  if (arg.kind() === "template_string") {
    const head = arg.text().slice(1).split("${", 1)[0]!;
    const dynamic = arg.children().some((node) => node.kind() === "template_substitution");
    const prefix = dynamic ? head.slice(0, head.lastIndexOf("/") + 1) : head.slice(0, -1);
    const extension = /\.([a-z0-9]+)`$/i.exec(arg.text())?.[1];
    if (!head && dynamic) {
      const parts = arg.children();
      const substitution = parts.findIndex((node) => node.kind() === "template_substitution");
      const base = child(parts[substitution]?.children().find((node) => node.isNamed()));
      const suffix = parts[substitution + 1];
      // `${pagesDirectory}/${locale}/${file}` retains the proven directory, not the opaque name.
      if (base && suffix?.kind() === "string_fragment" && suffix.text().startsWith("/"))
        return { ...base, dynamic: true, extension };
    }
    return !head.includes("\\") && relative(prefix) ? { origin: "cwd", prefix, dynamic, extension } : null;
  }
  const written = bare(arg);
  if (((written === "__dirname" && bindings.global("__dirname")) || written === "import.meta.dirname") ||
    (arg.kind() === "identifier" && moduleDirs.has(arg.text()))) return { origin: "module", prefix: "", dynamic: false };
  if (arg.kind() === "identifier") {
    const value = constants.get(arg.text());
    const scope = value?.parent()?.parent()?.parent()?.range();
    return value && scope && scope.start.index <= arg.range().start.index && arg.range().end.index <= scope.end.index &&
      value.range().end.index <= arg.range().start.index ? child(value) : null;
  }
  if (arg.kind() === "binary_expression" && arg.field("operator")?.text() === "+") {
    const left = arg.field("left");
    const right = arg.field("right");
    const base = child(left ?? undefined);
    const tail = right && stringValue(right);
    if (!base) return null;
    if (base.dynamic) return base;
    if (tail === null || tail === undefined) return { ...base, dynamic: true, extension: undefined };
    if (!base.prefix && !tail.startsWith("/")) return null;
    const prefix = base.prefix + tail;
    return { ...base, prefix, extension: /\.([a-z0-9]+)$/i.exec(prefix)?.[1] };
  }
  if (arg.kind() === "new_expression" && arg.field("constructor")?.text() === "URL" && bindings.global("URL")) {
    const [path, base] = argsOf(arg);
    if (bare(base) !== "import.meta.url" || !path || !["string", "template_string"].includes(path.kind())) return null;
    const value = child(path);
    return value && { ...value, origin: "module" };
  }
  if (arg.kind() !== "call_expression") return null;
  const native = bindings.native(arg.field("function"));
  const args = argsOf(arg);
  if ((written === "process.cwd()" && bindings.global("process")) || (native === "process/cwd" && !args.length))
    return { origin: "cwd", prefix: "", dynamic: false };
  if ((native === "url/fileURLToPath" || native === "path/normalize") && args.length === 1) return child(args[0]);
  if (native !== "path/join" && native !== "path/resolve") return null;
  const root = child(args[0]);
  if (!root) return null;
  let { prefix, dynamic, extension } = root;
  for (const part of args.slice(1)) {
    const next = stringValue(part);
    if (next !== null && !relative(next)) return null;
    const tail = next === null && part.kind() === "template_string" ? child(part) : null;
    if (!dynamic && (next !== null || tail?.prefix)) prefix = [prefix, next ?? tail!.prefix].filter(Boolean).join("/");
    extension = next === null ? tail?.extension : /\.([a-z0-9]+)$/i.exec(next)?.[1];
    if (next === null) dynamic ||= tail?.dynamic ?? true;
  }
  return { origin: root.origin, prefix, dynamic, extension };
}

const PORTABLE_CONTENT = /\.(?:mdx?|html|[ct]sv|txt|json|ya?ml|xml|graphql)$/i;
const CONTENT_PATH = /^(?:[\w(\[)-][\w.()\[\]-]*\/)*[\w(\[)-][\w.()\[\]-]*$/;

function packageRead(
  appDir: string, module: string, call: SgNode, arg: SgNode, path: ReadPath, candidates: Map<string, string[]>,
  ignored: (file: string) => boolean, directoryRead = false,
): RuntimeAssetRead | null {
  if (path.prefix.split("/").includes("..")) return null;
  const root = path.origin === "cwd" ? appDir : parentDir(module);
  const target = join(root, path.prefix);
  if (!target || (appDir && appDir !== "." && !target.startsWith(`${appDir}/`))) return null;
  const trimmed = appDir && appDir !== "." ? target.slice(appDir.length + 1) : target;
  if (!CONTENT_PATH.test(trimmed) || SKIP.test(trimmed) || FORBIDDEN_RUNTIME_PATH.test(target)) return null;
  const argument = arg.text();
  if (!path.dynamic && !directoryRead) {
    return PORTABLE_CONTENT.test(trimmed) && files.exists(target)
      ? { module, call: call.text(), argument, file: trimmed, files: ignored(target) ? [] : [trimmed], moduleRelative: path.origin === "module" } : null;
  }
  const extension = !directoryRead ? path.extension : undefined;
  const visible = eligibleFiles(target, candidates, ignored);
  const matches = visible.filter(file => PORTABLE_CONTENT.test(file) && (!extension || file.endsWith(`.${extension}`)))
    .map(file => `${trimmed}/${file.slice(target.length + 1)}`);
  return visible.length || (path.dynamic && extension && PORTABLE_CONTENT.test(`file.${extension}`))
    ? { module, call: call.text(), argument, directory: trimmed, files: matches, ...(extension ? { extension } : {}), moduleRelative: path.origin === "module" } : null;
}

function eligibleFiles(target: string, candidates: Map<string, string[]>, ignored: (file: string) => boolean): string[] {
  // Routing groups and segment names such as `(docs)/[lang]` are physical paths, not glob syntax.
  // Enumerate only their safe common ancestor, then enforce the exact literal directory boundary.
  const firstMeta = target.split("/").findIndex(segment => /[()\[\]]/.test(segment));
  const ancestor = firstMeta < 0 ? target : target.split("/").slice(0, firstMeta).join("/");
  if (!candidates.has(ancestor)) {
    const physical = files.list as (glob: string, options: { includeIgnored: boolean }) => string[];
    candidates.set(ancestor, physical(ancestor ? `${ancestor}/**/*` : "**/*", { includeIgnored: true }).filter(file =>
      CONTENT_PATH.test(file) && !SKIP.test(file) && !FORBIDDEN_RUNTIME_PATH.test(file) && !ignored(file),
    ).sort());
  }
  return candidates.get(ancestor)!.filter(file => file.startsWith(`${target}/`));
}

function readerCallers(call: SgNode): string[] {
  // Follow one function binding, not its transitive call graph. This is a diagnostic:
  // a parser failure (e.g. JSX in .mjs on older engines) still leaves the reader location.
  let fn = call.parent();
  while (fn && !["function_declaration", "function_expression", "arrow_function", "method_definition"].includes(fn.kind())) fn = fn.parent();
  const name = fn?.kind() === "function_declaration" ? fn.field("name")
    : fn?.parent()?.kind() === "variable_declarator" ? fn.parent()!.field("name") : null;
  if (name?.kind() !== "identifier") return [];
  try {
    return (symbols(languageOf(name)).references.get(name) ?? []).flatMap(({ node }) => {
      const parent = node.parent();
      return parent?.kind() === "call_expression" && parent.field("function")?.range().start.index === node.range().start.index
        ? [fileOf(node)] : [];
    });
  } catch {
    return [];
  }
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
  if (args.length !== 1) return null;
  const literal = stringValue(args[0]!);
  if (literal !== null && relative(literal) && !literal.split("/").includes("..") && ASSET_FILE.test(literal)) {
    const file = join(appDir, literal);
    return file && !FORBIDDEN_RUNTIME_PATH.test(file) ? file : null;
  }
  if (args[0]!.kind() !== "call_expression") return null;
  const joined = args[0]!;
  if (bindings.native(joined.field("function")) !== "path/join") return null;
  const [base, ...rest] = joined.field("arguments")?.children().filter((c) => c.isNamed() && c.kind() !== "comment") ?? [];
  const tail = rest.map(stringValue);
  if (!base || !tail.length || tail.some((s) => s === null)) return null;
  const assetRelative = (tail as string[]).join("/");
  if (!ASSET_FILE.test(assetRelative)) return null;
  if (base.text().replace(/\s+/g, "") === "process.cwd()" && bindings.global("process")) return join(appDir, assetRelative);
  if (base.kind() === "identifier" && moduleDirs.has(base.text())) return join(module.split("/").slice(0, -1).join("/"), assetRelative);
  return null;
}

/** Explicit local-file contracts. Never chase referenced URLs, schema refs, or opaque loader callbacks. */
function localSchemaPaths(call: SgNode, binding: string | null): SgNode[] {
  if (binding !== "fumadocs-openapi/server/createOpenAPI" && binding !== "@fumadocs/asyncapi/server/createAsyncAPI" &&
      binding !== "@fumadocs/graphql/server/createGraphQL") return [];
  const pairs = (object: SgNode | undefined) => {
    const members = object?.kind() === "object" ? object.children().filter(node => node.isNamed() && node.kind() !== "comment") : null;
    if (!members || members.some(node => node.kind() !== "pair")) return null;
    const values = new Map<string, SgNode>();
    for (const node of members) {
      const key = node.field("key");
      const value = node.field("value");
      const name = key ? stringValue(key) ?? (/^[\w$]+$/.test(key.text()) ? key.text() : null) : null;
      if (!name || !value || values.has(name)) return null;
      values.set(name, value);
    }
    return values;
  };
  const [argument, ...rest] = argsOf(call);
  const options = rest.length ? null : pairs(argument);
  if (!options) return [];
  const input = options.get("input");
  const examples = binding === "@fumadocs/graphql/server/createGraphQL" ? options.get("examples") : undefined;
  return [
    ...(input?.kind() === "object" ? pairs(input)?.values() ?? [] : input ? [input] : []),
    ...(examples?.kind() === "array" ? examples.children().filter(node => node.isNamed() && node.kind() !== "comment") : []),
  ];
}

/**
 * Runtime reads from the app and its workspace dependencies. Keep byte inlining limited to the
 * known font/image calls; review or package separately any other recognizable on-disk reads.
 */
export function findAssetReads(appDir: string): {
  inlined: InlinedRead[]; flagged: Flag[]; runtimeFlags: Flag[]; runtimePackages: string[]; runtimeAssets: RuntimeAssetRead[];
} {
  const inlined: InlinedRead[] = [];
  const { dirs, flagged } = codeDirs(appDir);
  const runtimeReads = new Map<string, RuntimeRead>();
  const packageFlags = new Map<string, Flag>();
  const runtimePackages = new Set<string>();
  const runtimeAssets: RuntimeAssetRead[] = [];
  const deferredGlobs: RuntimeAssetRead[] = [];
  const contentCandidates = new Map<string, string[]>();
  const ignored = runtimeIgnoredPaths();
  const reached = new Set(dirs);
  const packages = dependencies().packages({ all: true }).sort((a, b) => b.dir.length - a.dir.length);
  const modules = new Set(dirs.flatMap(dir => files.list(dir === "." ? "**/*" : `${dir}/**/*`)));
  for (const module of [...modules].sort()) {
    if (!SOURCE.test(module) || SKIP.test(module) || /\.d\.[cm]?ts$/.test(module)) continue;
    const owner = packages.find(p => p.dir === "." || module.startsWith(`${p.dir}/`));
    if (!owner || !reached.has(owner.dir)) continue;
    const text = files.read(module);
    if (!READ_TEXT.test(text) && !LOCAL_SCHEMA.test(text)) continue;
    const root = parse({ text, path: module, language: module.endsWith(".ts") || module.endsWith(".mts") || module.endsWith(".cts") ? "typescript" : "tsx" }).root();
    const bindings = nativeCalls(root);
    const moduleDirs = moduleDirNames(root, bindings.native);
    const constants = localConstants(root);
    const review = !/(?:^|\/)(?:__tests__|tests|scripts)\//.test(module) &&
      !/(?:^|\/)[^/]*(?:\.(?:test|spec|config)\.|\bnext\.config\.)/.test(module) &&
      !root.children().some((node) => node.kind() === "expression_statement" && /^["']use client["'];?$/.test(node.text()));
    const flagPackage = (name: string, line: number, why: string) => {
      if (!packageFlags.has(name)) packageFlags.set(name, { file: module, line, why });
    };
    if (review) for (const statement of root.children()) {
      if (statement.kind() !== "import_statement") continue;
      const source = statement.field("source");
      const pkg = source && stringValue(source);
      if (pkg === "twoslash" || pkg === "@shikijs/twoslash") {
        runtimePackages.add("typescript");
        flagPackage("typescript", statement.range().start.line + 1,
          `runtime package files: ${pkg} can resolve typescript and read its compiler lib/*.d.ts from disk; include the TypeScript package and its libraries in the Nitro server output, and verify from .output alone`);
      }
    }
    const calls = root.findAll({ rule: { kind: "call_expression" } });
    const scope = (call: SgNode) => {
      let node = call.parent();
      while (node && !["arrow_function", "function_declaration", "function_expression", "method_definition", "program"].includes(node.kind())) node = node.parent();
      return node?.range().start.index;
    };
    const creates = calls.flatMap(call => {
      const name = bindings.native(call.field("function"));
      if (!name || !/^fs(?:\/promises)?\/(?:mkdir(?:Sync)?|writeFile(?:Sync)?|appendFile(?:Sync)?|createWriteStream)$/.test(name)) return [];
      const path = readPath(argsOf(call)[0], constants, moduleDirs, bindings);
      return path ? [{ path, scope: scope(call), start: call.range().start.index }] : [];
    });
    for (const call of calls) {
      const callee = call.field("function")?.text() ?? "";
      if (callee === "fetch" && bindings.global("fetch") && bindings.global("URL")) {
        const asset = fetchedAsset(call, module);
        if (asset && files.exists(asset)) inlined.push({ module, text: call.text(), file: asset, sync: false, response: true });
        else if (asset) flagged.push({ file: module, line: call.range().start.line + 1, why: `fetches ${asset}, which doesn't exist` });
        continue;
      }
      const native = bindings.native(call.field("function"));
      if (review) for (const input of localSchemaPaths(call, native)) {
        // Rewrite the unique path.resolve call's argument, not a generic string or every same-looking call.
        if (input.kind() !== "call_expression" || bindings.native(input.field("function")) !== "path/resolve") continue;
        const [arg, ...rest] = argsOf(input);
        const literal = arg && stringValue(arg);
        if (!arg || rest.length || !literal || !relative(literal) || !/\.(?:json|ya?ml|graphql)$/i.test(literal)) continue;
        const matches = calls.filter(candidate => bindings.native(candidate.field("function")) === "path/resolve" &&
          bare(candidate.field("function")) === bare(input.field("function")) && argsOf(candidate).length === 1 &&
          stringValue(argsOf(candidate)[0]!) === literal);
        if (matches.length !== 1) continue;
        const found = packageRead(appDir, module, input, arg, { origin: "cwd", prefix: literal, dynamic: false }, contentCandidates, ignored);
        if (found?.files.length) runtimeAssets.push(found);
      }
      const sync = native === "fs/readFileSync";
      const promise = native === "fs/promises/readFile";
      const fsRead = native !== null && FS_READ.test(native);
      const globRead = native === "fs/promises/glob" || native === "fs/glob" || native === "fs/globSync";
      const args = argsOf(call);
      const line = call.range().start.line + 1;
      if (review && bare(call.field("function")).endsWith(".resolve")) {
        const receiver = call.field("function")?.field("object");
        const creator = receiver && constants.get(receiver.text());
        const nodeRequire = receiver?.text() === "require" && bindings.global("require") ||
          creator?.kind() === "call_expression" && bindings.native(creator.field("function")) === "module/createRequire";
        const request = args[0] && stringValue(args[0]);
        if (nodeRequire && request && /^(?:@[A-Za-z0-9_-]+\/)?[A-Za-z0-9_-][\w./-]*$/.test(request)) {
          const pkg = request.split("/").slice(0, request.startsWith("@") ? 2 : 1).join("/");
          flagPackage(pkg, line, `runtime package files: resolves ${JSON.stringify(request)} on disk with require.resolve(); if used at runtime, keep that package and its data files in the Nitro server output, and verify from .output alone`);
        }
      }
      const factory = constants.get(callee);
      const isRequire = callee === "require" && bindings.global("require") ||
        factory?.kind() === "call_expression" && bindings.native(factory.field("function")) === "module/createRequire";
      if (review && (callee === "import" || isRequire) &&
        args.length === 1 && args[0]?.kind() === "template_string") {
        const request = args[0].text().slice(1).split("${", 1)[0]!;
        const pkg = /^(?:@[\w-]+\/)?[\w-]+(?=\/)/.exec(request)?.[0];
        if (pkg) {
          const prefix = request.slice(pkg.length + 1);
          const local = packages.find(p => p.name === pkg && p.dir !== "." && reached.has(p.dir));
          const suffix = args[0].text().slice(args[0].text().lastIndexOf("}") + 1, -1);
          let matched: string[] = [], directory = "";
          if (local && prefix.endsWith("/") && CONTENT_PATH.test(prefix.slice(0, -1))) {
            const exports = JSON.parse(files.read(local.manifest)).exports;
            const requestKey = `./${prefix}`;
            const exportEntries = exports === undefined ? [["./*", "./*"]] : Object.entries(exports ?? {});
            const mappings = exportEntries
              .filter(([key]) => typeof key === "string" && key.endsWith("*") && requestKey.startsWith(key.slice(0, -1)))
              .sort(([a], [b]) => String(b).length - String(a).length)[0];
            if (mappings) {
              const [key, value] = mappings;
              for (const mapping of Array.isArray(value) ? value : [value]) {
                if (typeof mapping !== "string" || !mapping.startsWith("./") || !mapping.endsWith("*")) continue;
                const candidate = mapping.slice(2, -1) + requestKey.slice(String(key).length - 1);
                if (!CONTENT_PATH.test(candidate.replace(/\/$/, ""))) continue;
                const target = join(local.dir, candidate);
                if (!target || !target.startsWith(`${local.dir}/`)) continue;
                const members = eligibleFiles(target, contentCandidates, ignored).filter(file => PORTABLE_CONTENT.test(file));
                if (members.some(file => file.endsWith(suffix))) {
                  matched = members;
                  directory = target;
                  break;
                }
              }
            }
          }
          if (matched.length) runtimeAssets.push({
            module, call: call.text(), argument: args[0].text(), files: matched, packagePrefix: request,
            packageDirectory: directory, require: isRequire,
          });
          flagPackage(request, line, matched.length
            ? `runtime package files: ${request} maps to ${directory}/; the build checks ${matched.length} currently matched files for .output subject to the runtimeFiles budget${matched.some(file => file.endsWith(".json")) ? `; review JSON being shipped: ${matched.filter(file => file.endsWith(".json")).join(", ")}` : ""}`
            : `runtime package files: dynamic ${isRequire ? "require" : "import"} under ${request} has no statically known file; bundle an explicit import map or ship the package and its runtime data in .output`);
        }
      }
      if (!fsRead && !globRead && !/(^|\.)(readFile|readFileSync)$/.test(callee)) continue;
      const asset = sync || promise ? assetPath(call, module, appDir, moduleDirs, bindings) : null;
      if (asset && files.exists(asset)) {
        inlined.push({ module, text: call.text(), file: asset, sync });
      } else if (asset) {
        flagged.push({ file: module, line, why: `reads ${asset}, which doesn't exist` });
      } else if (ASSET_IN_TEXT.test(call.text()) || callUsesFontName(call, root)) {
        flagged.push({ file: module, line, why: "reads a font or image in a way the migration doesn't follow; ship the file with the server or inline it" });
      } else if (review && (fsRead || globRead)) {
        const options = native === "fs/glob" && args.length === 2 ? undefined : args[1];
        const cwdProperty = globRead && options?.kind() === "object" ? options.children().find(prop =>
          prop.kind() === "shorthand_property_identifier" && prop.text() === "cwd" ||
          prop.kind() === "pair" && ["cwd", "'cwd'", '"cwd"'].includes(prop.field("key")?.text() ?? "")) : undefined;
        const cwd = cwdProperty?.field("value");
        const pattern = globRead && args[0] && (stringValue(args[0]) ??
          (args[0].kind() === "template_string" ? args[0].text().slice(1).split("${", 1)[0] : ""));
        const patternDir = !cwdProperty && pattern ? /^(?:\.\/)?((?:[\w-][\w.-]*\/)+)/.exec(pattern)?.[1] : undefined;
        const path = patternDir ? { origin: "cwd" as const, prefix: patternDir, dynamic: true }
          : readPath(globRead ? cwd ?? undefined : args[0], constants, moduleDirs, bindings);
        const safeGlob = globRead && (!options || options.kind() === "object");
        const directoryRead = globRead || /\/(?:readdir|opendir|stat|lstat|access)(?:Sync)?$|\/existsSync$/.test(native ?? "");
        const globArg = options ?? args[0];
        const portable = path && (safeGlob && globArg
          ? packageRead(appDir, module, call, globArg, path, contentCandidates, ignored, true)
          : !globRead && args[0] && (directoryRead || /\/(?:readFile(?:Sync)?|createReadStream)$/.test(native ?? ""))
            ? directoryRead
              ? packageRead(appDir, module, call, args[0], path, contentCandidates, ignored) ??
                packageRead(appDir, module, call, args[0], path, contentCandidates, ignored, true)
              : packageRead(appDir, module, call, args[0], path, contentCandidates, ignored) : null);
        if (path && /\/(?:stat|lstat|access)(?:Sync)?$|\/existsSync$/.test(native ?? "") && (
          path.prefix.split("/").some(part => part.startsWith(".") && part !== ".") ||
          creates.some(create => create.start > call.range().start.index && create.scope === scope(call) &&
            create.path.origin === path.origin && create.path.prefix === path.prefix && !create.path.dynamic && !path.dynamic)
        )) continue;
        if (safeGlob && globArg && (cwdProperty || patternDir)) {
          const glob = patternDir ? "pattern" : "cwd";
          if (portable) {
            portable.glob = glob;
            portable.listing = native!;
          }
          else if (!path && cwdProperty) deferredGlobs.push({ module, call: call.text(), argument: globArg.text(), files: [], glob, listing: native! });
        }
        if (portable && /\/(?:readdir|opendir)(?:Sync)?$/.test(native ?? "")) portable.listing = native!;
        if (portable) runtimeAssets.push(portable);
        if (!path) {
          const key = `unknown:${module}:${line}`;
          runtimeReads.set(key, { file: module, line, path: { prefix: "?", origin: "cwd", dynamic: true }, callers: new Set(), manual: true });
          continue;
        }
        const prefix = join(path.origin === "module" ? parentDir(module) : "", path.prefix);
        const key = `${path.origin}:${prefix ?? path.prefix}:${path.dynamic}`;
        let result = runtimeReads.get(key);
        if (!result) {
          result = { file: module, line, path: { ...path, prefix: prefix ?? path.prefix }, callers: new Set(), manual: false };
          runtimeReads.set(key, result);
        }
        result.manual ||= !portable;
        for (const caller of readerCallers(call)) if (caller !== result.file) result.callers.add(caller);
      }
    }
  }
  const runtimeFlags = [...runtimeReads.values()].map<Flag>(({ file, line, path, callers, manual }) => {
    if (path.prefix === "?")
      return { file, line, why: "runtime file read: the directory cannot be determined; review the runtime input and ship any additional files explicitly" };
    if (path.origin === "cwd" && (!path.prefix || path.prefix === "."))
      return { file, line, why: "runtime file read: this reads from the app root at runtime; decide which files the deployment needs" };
    if (path.prefix.split("/").some(part => part.startsWith(".") && part !== "."))
      return { file, line, why: "runtime file read: a hidden path was not copied; review the read and configure it separately without packaging secrets" };
    if (FORBIDDEN_RUNTIME_PATH.test(path.prefix))
      return { file, line, why: "runtime file read: a credential path was not copied; use a runtime secret mount" };
    const prefix = path.prefix || ".";
    const label = path.dynamic && !prefix.endsWith("/") ? `${prefix}/` : prefix;
    const readers = [...callers].sort();
    const via = readers.length ? ` (called from ${readers.slice(0, 6).join(", ")}${readers.length > 6 ? ` and ${readers.length - 6} more` : ""})` : "";
    const appPrefix = path.origin === "cwd" || appDir === "." ? path.prefix : path.prefix.slice(appDir.length + 1);
    const selected = [...new Set(runtimeAssets.filter(asset => asset.directory === appPrefix || asset.file === appPrefix).flatMap(asset => asset.files))];
    const json = selected.filter(file => file.endsWith(".json"));
    const preview = selected.length ? ` (${selected.slice(0, 5).join(", ")}${selected.length > 5 ? "; full list in build log" : ""})` : "";
    const example = `${label.replace(/\/$/, "")}/extra.txt`;
    const advice = !manual ? `the build copies ${selected.length} currently matched files into .output${preview} subject to runtimeFiles.maxFilesPerDirectory in vite.config (256, or twice the largest directory when one already holds more); for more data, set runtimeFiles.include to ["${example}"] in vite.config${json.length ? `; review JSON being shipped: ${json.join(", ")}` : ""}${path.dynamic ? "; writes use the application's paths, not the shipped copy" : ""}`
      : path.origin === "cwd"
      ? `ship ${label} in the server's working directory next to .output, or make the read use bundled server assets`
      : "ship these files as server assets and adjust the read; the deployed bundle is not next to the source module";
    return { file, line, why: `runtime file read: ${label} relative to ${path.origin === "cwd" ? "process.cwd()" : "the source module tree"}${via}; ${advice}` };
  }).concat([...packageFlags.values()]);
  if (runtimeAssets.some(asset => asset.directory && !asset.moduleRelative)) runtimeAssets.push(...deferredGlobs);
  return { inlined, flagged, runtimeFlags, runtimePackages: [...runtimePackages].sort(), runtimeAssets };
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
