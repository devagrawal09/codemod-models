// Written by the Next.js to TanStack Start codemod from next.config.
// First: next.config's own imports (now app.config.ts's) read the .env files' values, as they did under Next.js.
import "./src/start/load-env";
import { existsSync, readFileSync, constants as fsConstants, copyFileSync, mkdirSync, realpathSync, statSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { createRequire as buildRequire } from "node:module";
import { globSync } from "tinyglobby";
import * as nodePath from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { defineConfig, type Plugin, type PluginOption } from "vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import rsc from "@vitejs/plugin-rsc";
import { nitro } from "nitro/vite";
import appConfig from "./app.config";
import { clientStylesheetNames } from "./src/start/client-stylesheets";
import { actionReferenceEnvironments, devServer, flightControlDigests } from "./src/start/dev-server";
import { lazyRequireExternals, optionalRequiresInDeps } from "./src/start/server-externals";
import { serverFunctionPages } from "./src/start/server-function-pages";
import { staticProxyDev } from "./src/start/static-proxy-dev";
import { nextConfigAtBuild } from "./src/start/next-config-at-build";
// The server functions' list of other origins, checked as the app builds: an entry that could never match fails
// the build, named, rather than every request of the built server (which loads it lazily).
import "./src/start/allowed-origins";



// next.config's turbopack.resolveAlias: plugins such as next-intl's put their module aliases there.
// Relative targets are the app's files.
function turbopackAliases(): { find: RegExp; replacement: string }[] {
  const config = appConfig as { turbopack?: { resolveAlias?: Record<string, unknown> }; experimental?: { turbo?: { resolveAlias?: Record<string, unknown> } } };
  return Object.entries({ ...config.experimental?.turbo?.resolveAlias, ...config.turbopack?.resolveAlias }).flatMap(([find, target]) => {
    const value = typeof target === "string" ? target : Array.isArray(target) ? target[0] : (target as { default?: unknown } | null)?.default;
    if (typeof value !== "string" || find.includes("*")) return [];
    const replacement = value.startsWith(".") ? fileURLToPath(new URL(value, import.meta.url)) : value;
    return [{ find: new RegExp(`^${find.replace(/[.+?^${}()|[\]\\/]/g, "\\$&")}$`), replacement }];
  });
}

// Modules Next.js provided that another package replaces. A plugin, not resolve.alias, so it runs before
// @vitejs/plugin-rsc, which would otherwise reject server-only in server functions and server routes.
const replacedModules: Record<string, string> = {
  "next/og": "@vercel/og",
  "server-only": "@tanstack/react-start/server-only",
  "client-only": "@tanstack/react-start/client-only"
};

function packageAliases(): Plugin {
  return {
    name: "next-to-start:replaced-modules",
    enforce: "pre",
    resolveId: {
      order: "pre",
      handler(source, importer, options) {
        const specifier = source.replace(/\.js$/, "");
        // Next.js renders client components on the server too, so "client-only" only rejects server components.
        if (specifier === "client-only" && this.environment.name === "ssr") return EMPTY_MODULE;
        const target = replacedModules[source] ?? replacedModules[specifier];
        // Start's marker exports are import-only; CommonJS packages may require Next's markers.
        // Keep Start's environment protection but resolve the replacement under import conditions.
        const marker = specifier === "server-only" || specifier === "client-only";
        return target ? this.resolve(target, importer, { ...options, kind: marker && options.kind === "require-call" ? "import-statement" : options.kind, skipSelf: true }) : null;
      },
    },
    load: (id) => (id === EMPTY_MODULE ? "export {};" : null),
  };
}

const EMPTY_MODULE = "\0next-to-start:empty";


// Reads the migration planned, found by their syntax rather than their text: the app's formatter may have
// changed a module's quotes, spacing, line breaks or parentheses since the migration read it.
type SyntaxNode = { type: string; start: number; end: number; arguments?: unknown; callee?: unknown; expression?: unknown; [key: string]: unknown };
type SyntaxParse = (code: string, options: { lang: "js" | "jsx" | "ts" | "tsx" }) => unknown;
type SyntaxEdit = { start: number; end: number; text: string };
const syntaxLang = (file: string) => (file.endsWith(".tsx") ? "tsx" : /\.[cm]?ts$/.test(file) ? "ts" : file.endsWith(".jsx") ? "jsx" : "js");
const unparenthesized = (node: SyntaxNode): SyntaxNode =>
  node.type === "ParenthesizedExpression" ? unparenthesized(node.expression as SyntaxNode) : node;
function syntaxKey(node: SyntaxNode): string {
  return JSON.stringify(unparenthesized(node), (key, value) => {
    if (key === "start" || key === "end" || key === "range" || key === "loc" || key === "raw" || key === "extra") return undefined;
    if (typeof value === "bigint") return String(value) + "n";
    return value && typeof value === "object" && (value as SyntaxNode).type === "ParenthesizedExpression" ? unparenthesized(value as SyntaxNode) : value;
  });
}
function syntaxExpression(parse: SyntaxParse, snippet: string, file: string): SyntaxNode | null {
  try {
    const body = (parse(snippet, { lang: syntaxLang(file) }) as { body?: SyntaxNode[] }).body ?? [];
    const only = body.length === 1 ? body[0] : undefined;
    return only?.type === "ExpressionStatement" ? unparenthesized(only.expression as SyntaxNode) : null;
  } catch {
    return null;
  }
}
/** For each snippet, the nodes of the module that are the same expression. */
function syntaxMatches(parse: SyntaxParse, code: string, file: string, snippets: readonly string[]): SyntaxNode[][] {
  const wanted = snippets.map((snippet) => {
    const node = syntaxExpression(parse, snippet, file);
    return node ? { type: node.type, key: syntaxKey(node) } : null;
  });
  const found = snippets.map((): SyntaxNode[] => []);
  const visit = (node: unknown): void => {
    if (Array.isArray(node)) return node.forEach(visit);
    if (!node || typeof node !== "object") return;
    const n = node as SyntaxNode;
    if (typeof n.type === "string")
      wanted.forEach((want, i) => {
        if (want && n.type === want.type && syntaxKey(n) === want.key) found[i]?.push(n);
      });
    for (const key of Object.keys(n)) if (key !== "parent") visit(n[key]);
  };
  visit(parse(code, { lang: syntaxLang(file) }));
  return found;
}
/** Which argument of the call (snippet) is the expression (argument), or -1. */
function syntaxArgumentIndex(parse: SyntaxParse, snippet: string, argument: string, file: string): number {
  const call = syntaxExpression(parse, snippet, file);
  const target = syntaxExpression(parse, argument, file);
  if (!call || !target) return -1;
  return ((call.arguments as SyntaxNode[] | undefined) ?? []).findIndex((arg) => syntaxKey(arg) === syntaxKey(target));
}
function applySyntaxEdits(code: string, edits: SyntaxEdit[]): string {
  let out = code;
  let last = Infinity;
  for (const edit of [...edits].sort((a, b) => b.start - a.start)) {
    if (edit.end > last) continue; // Inside a read already rewritten.
    out = out.slice(0, edit.start) + edit.text + out.slice(edit.end);
    last = edit.start;
  }
  return out;
}
// Select server inputs at build time, not at migration time.
// Only raise the inference limit after reviewing the directory. Use include for intentional extra data.
const runtimeFiles = { maxFilesPerDirectory: 256, include: [] as string[], onLimit: "error" as "error" | "warn" };
type RuntimeRead = { module: string; call: string; argument: string; file?: string; directory?: string; extension?: string;
  glob?: "cwd" | "pattern"; listing?: string; moduleRelative?: boolean; packagePrefix?: string; packageDirectory?: string; require?: boolean };
const runtimeReads: RuntimeRead[] = [{"module":"./app/api/data/route.ts","call":"readFileSync(join(process.cwd(), \"content\", \"a.txt\"), \"utf8\")","argument":"join(process.cwd(), \"content\", \"a.txt\")","file":"content/a.txt","moduleRelative":false}];
const traceRoutes: string[] = ["/api/data","/form","/"];
type RuntimeCopy = { from: string; to: string; bytes: number };
const runtimeBudget = { files: 5000, bytes: 50_000_000 };
const inferContentExtension = /\.(?:mdx?|html|[ct]sv|txt|json|ya?ml|xml)$/i;
const withinRuntimeRoot = (root: string, path: string) => {
  const rel = nodePath.relative(root, path);
  return rel !== ".." && !rel.startsWith(".." + nodePath.sep) && !nodePath.isAbsolute(rel);
};
const runtimeSegments = (path: string) => path.split(nodePath.sep);
const forbiddenRuntimePath = (path: string) => /(?:^|\/)(?:\.git|\.env[^/]*|\.npmrc|\.netrc|\.pypirc|\.ssh|\.aws|\.htpasswd|\.dockercfg|\.docker\/config\.json|id_[^/]*|[^/]*\.(?:pem|key|p12|pfx)|(?:credentials|service-account)[^/]*\.json)(?:\/|$)/i.test(runtimeSegments(path).join("/"));
let runtimePlan: ReturnType<typeof planRuntimeFiles> | undefined;
function planRuntimeFiles() {
  const appDir = realpathSync(fileURLToPath(new URL(".", import.meta.url)));
  const workspace = nodePath.resolve(appDir, ".");
  const req = buildRequire(import.meta.url);
  const matchGlob = req("picomatch") as (patterns: string | string[], options: { dot: boolean; contains?: boolean }) => (path: string) => boolean;
  const ignore = req("ignore") as () => { add(text: string): void; test(path: string): { ignored: boolean; unignored: boolean } };
  // The application workspace can be nested inside the actual repository.
  let ignoreRoot = workspace;
  while (!existsSync(nodePath.join(ignoreRoot, ".git"))) {
    const parent = nodePath.dirname(ignoreRoot);
    if (parent === ignoreRoot) break;
    ignoreRoot = parent;
  }
  let useGit = existsSync(nodePath.join(ignoreRoot, ".git"));
  const rules = new Map<string, ReturnType<typeof ignore>>();
  const ignoredByFiles = (from: string) => {
    const parts = runtimeSegments(nodePath.relative(ignoreRoot, from));
    // A negation can't unignore an entry beneath an ignored directory.
    const inherited: { root: string; matcher: ReturnType<typeof ignore> }[] = [];
    for (let index = 0; index < parts.length; index++) {
      const dir = nodePath.join(ignoreRoot, ...parts.slice(0, index));
      let matcher = rules.get(dir);
      if (!matcher) {
        matcher = ignore();
        const file = nodePath.join(dir, ".gitignore");
        if (existsSync(file) && realpathSync(file) === file && statSync(file).isFile()) matcher.add(readFileSync(file, "utf8"));
        rules.set(dir, matcher);
      }
      inherited.push({ root: dir, matcher });
      const path = nodePath.join(dir, parts[index] ?? "");
      let ignored = false;
      for (const rule of inherited) {
        const result = rule.matcher.test(nodePath.relative(rule.root, path).split(nodePath.sep).join("/") + (index < parts.length - 1 ? "/" : ""));
        if (result.ignored || result.unignored) ignored = result.ignored;
      }
      if (ignored) return true;
    }
    return false;
  };
  const ignoredPaths = (paths: string[]) => {
    if (!paths.length) return new Set<string>();
    if (!useGit) return new Set(paths.filter(ignoredByFiles));
    // --no-index also tests paths tracked before being ignored; this keeps the
    // result consistent with the Docker build stage, which has no index.
    // Prefix ./ so names starting with : are not interpreted as pathspec magic.
    const relative = paths.map(path => "./" + nodePath.relative(ignoreRoot, path).split(nodePath.sep).join("/"));
    const result = spawnSync("git", ["check-ignore", "--no-index", "-z", "--stdin"], {
      cwd: ignoreRoot, encoding: "utf8", input: relative.join("\0") + "\0", maxBuffer: 16 * 1024 * 1024,
    });
    if (result.error || (result.status !== 0 && result.status !== 1)) {
      useGit = false;
      console.warn("[runtime files] git check-ignore failed (" + (result.error?.message ?? result.stderr.trim()) +
        "); using .gitignore files only");
      return new Set(paths.filter(ignoredByFiles));
    }
    return new Set(result.stdout.split("\0").filter(Boolean).map(path => nodePath.join(ignoreRoot, path)));
  };
  const copies = new Map<string, RuntimeCopy>();
  let total = 0;
  const overLimit = (message: string) => {
    const details = "[runtime files] not copied " + message +
      '; set runtimeFiles.onLimit: "warn" in vite.config to build without this group';
    if (runtimeFiles.onLimit !== "warn") throw new Error(details);
    console.warn(details);
    return false;
  };
  const entry = (from: string, to: string, explicit = false): RuntimeCopy | undefined => {
    if (!withinRuntimeRoot(workspace, from) || forbiddenRuntimePath(nodePath.relative(workspace, from))) return;
    try {
      const resolved = realpathSync(from);
      if (!withinRuntimeRoot(workspace, resolved) || forbiddenRuntimePath(nodePath.relative(workspace, resolved))) return;
      if (!explicit && (from !== resolved || runtimeSegments(nodePath.relative(workspace, resolved)).some(part =>
          part.startsWith(".") || ["node_modules", "dist", "build", "coverage"].includes(part)))) return;
      const stat = statSync(resolved);
      if (stat.isFile()) return { from: resolved, to, bytes: stat.size };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
    return undefined;
  };
  const add = (label: string, entries: Iterable<RuntimeCopy>, inferred = false) => {
    const group = new Map<string, RuntimeCopy>();
    for (const item of entries) group.set(item.to, item);
    const bytes = [...group.values()].reduce((sum, item) => sum + item.bytes, 0);
    const newFiles = [...group.values()].filter(item => !copies.has(item.to));
    const newBytes = newFiles.reduce((sum, item) => sum + item.bytes, 0);
    const directoryLimit = Math.max(0, Math.min(runtimeFiles.maxFilesPerDirectory, runtimeBudget.files));
    const description = label + ": " + group.size + " files, " + bytes + " bytes";
    if (group.size > runtimeBudget.files || bytes > runtimeBudget.bytes ||
        copies.size + newFiles.length > runtimeBudget.files || total + newBytes > runtimeBudget.bytes) {
      return overLimit(description + "; hard total limit is " + runtimeBudget.files + " files / " + runtimeBudget.bytes +
        " bytes (artifact would reach " + (copies.size + newFiles.length) + " files / " + (total + newBytes) + " bytes)");
    }
    if (inferred && newFiles.length > directoryLimit) {
      return overLimit(description + "; runtimeFiles.maxFilesPerDirectory is " + directoryLimit +
        " (review and raise it in vite.config or add an explicit include)");
    }
    if (!group.size) return false;
    for (const item of newFiles) copies.set(item.to, item);
    total += newBytes;
    console.log("[runtime files] " + label + ": " + group.size + " files, " + bytes + " bytes");
    return true;
  };
  const trace = appConfig as { outputFileTracingRoot?: string; outputFileTracingIncludes?: Record<string, string[]>; outputFileTracingExcludes?: Record<string, string[]> };
  const traceRoot = trace.outputFileTracingRoot ? nodePath.resolve(appDir, trace.outputFileTracingRoot) : workspace;
  const explicit = new Map<string, RuntimeCopy>();
  const keys = (table: Record<string, string[]> | undefined, route: string) => Object.entries(table ?? {})
    .flatMap(([key, patterns]) => Array.isArray(patterns) && matchGlob(key, { dot: true, contains: true })(route)
      ? patterns.filter(pattern => typeof pattern === "string") : []);
  const byPattern = new Map<string, RuntimeCopy[]>();
  const traceGlob = (pattern: string) => {
    const absolute = nodePath.resolve(appDir, pattern);
    const relative = nodePath.relative(workspace, absolute);
    const parts = runtimeSegments(relative);
    const magic = (part: string) => /[*?[\]{}()!]/.test(part);
    const firstMagic = parts.findIndex(magic);
    const anchor = nodePath.join(workspace, ...parts.slice(0, firstMagic === -1 ? parts.length : firstMagic));
    // Allow specifically named dependencies (including pnpm store entries), never node_modules/**.
    const namedModules = parts.flatMap((part, i) => part === "node_modules" ? [i] : []);
    const namesDependency = (i: number) => {
      const next = parts[i + 1] ?? "";
      if (next === ".pnpm") return /^[\w@+-]+.*?@/.test(parts[i + 2] ?? "") && !magic((parts[i + 2] ?? "").split("@").slice(0, -1).join("@"));
      const name = next.startsWith("@") ? parts[i + 2] : next;
      return name !== undefined && name !== "" && !magic(next) && !magic(name);
    };
    if (nodePath.isAbsolute(pattern) || !withinRuntimeRoot(workspace, absolute) || !withinRuntimeRoot(workspace, traceRoot) ||
        !withinRuntimeRoot(traceRoot, anchor) || forbiddenRuntimePath(relative) ||
        /(?:^|\/)\.\.(?:\/|$)/.test(pattern.slice(pattern.search(/[*?[\]{}()!]/) < 0 ? pattern.length : pattern.search(/[*?[\]{}()!]/))) ||
        !namedModules.every(namesDependency)) {
      console.warn("[runtime files] refused trace include " + pattern);
      return [];
    }
    if (existsSync(anchor) && !withinRuntimeRoot(traceRoot, realpathSync(anchor))) {
      console.warn("[runtime files] refused trace include symlink " + pattern);
      return [];
    }
    // Literal paths can opt into a hidden file, but a glob cannot, even with a literal
    // dot segment. Keep the explicitly named pnpm store directory for Next's dependency traces.
    const hiddenGlobMatch = (path: string) => firstMagic !== -1 && runtimeSegments(path).some((part, i) =>
      part.startsWith(".") && !(part === ".pnpm" && i < firstMagic && namedModules.includes(i - 1) && parts[i] === part));
    const candidates = firstMagic === -1 ? (existsSync(absolute) ? [relative] : []) :
      globSync(relative, { cwd: workspace, dot: true, followSymbolicLinks: false });
    return candidates.flatMap(path => {
      const refuse = (why: string) => {
        console.warn("[runtime files] refused trace match " + JSON.stringify(path) + " (" + why + "; include " + JSON.stringify(pattern) + ")");
        return [];
      };
      if (forbiddenRuntimePath(path)) return refuse("credential or protected path");
      if (hiddenGlobMatch(path)) return refuse("hidden path requires an exact include");
      if (runtimeSegments(path).filter(part => part === "node_modules").length > namedModules.length) return refuse("unnamed dependency");
      const from = nodePath.join(workspace, path);
      const resolved = realpathSync(from);
      if (!withinRuntimeRoot(traceRoot, resolved)) return refuse("symlink outside trace root");
      const target = nodePath.relative(workspace, resolved);
      if (forbiddenRuntimePath(target) || (from !== resolved &&
          // Named dependency symlinks may resolve into the internal pnpm store.
          !runtimeSegments(target).every((part, i, segments) => !part.startsWith(".") ||
            (part === ".pnpm" && segments[i - 1] === "node_modules" && namedModules.length > 0))))
        return refuse("protected symlink target");
      const dest = withinRuntimeRoot(appDir, from) ? nodePath.relative(appDir, from) : nodePath.join(".workspace", path);
      const item = entry(from, dest, true);
      return item ? [item] : [];
    });
  };
  const excluded = (patterns: string[], from: string) => patterns.length > 0 &&
    matchGlob(patterns.map(pattern => nodePath.resolve(appDir, pattern)), { dot: true, contains: true })(from);
  const routeExcludes = traceRoutes.map(route => keys(trace.outputFileTracingExcludes, route));
  for (const pattern of runtimeFiles.include) {
    for (const item of traceGlob(pattern)) explicit.set(item.to, item);
  }
  for (const [i, route] of traceRoutes.entries()) {
    for (const pattern of keys(trace.outputFileTracingIncludes, route)) {
      let items = byPattern.get(pattern);
      if (!items) byPattern.set(pattern, (items = traceGlob(pattern)));
      for (const item of items) {
        // Use the logical path here, not the real target of an explicitly allowed symlink.
        const path = item.to.startsWith(".workspace/") ? nodePath.join(workspace, item.to.slice(11)) : nodePath.join(appDir, item.to);
        if (!excluded(routeExcludes[i] ?? [], path)) explicit.set(item.to, item);
      }
    }
  }
  add("Next trace includes (union across routes, after excludes)", explicit.values());
  const groups = new Map<string, RuntimeRead[]>();
  for (const read of runtimeReads) {
    const key = read.packageDirectory ?? read.directory ?? read.file;
    if (!key) continue;
    const group = groups.get(key) ?? [];
    group.push(read);
    groups.set(key, group);
  }
  const active = new Set<RuntimeRead>();
  const cwdDirs = new Set<string>();
  const packageMembers = new Map<string, string[]>();
  const listDirectory = (root: string, path: string) => {
    const absolute = nodePath.join(root, path);
    if (!withinRuntimeRoot(root, absolute) || !existsSync(absolute) || realpathSync(absolute) !== absolute ||
        !statSync(absolute).isDirectory()) return [];
    return globSync(path + "/**/*", {
      cwd: root,
      followSymbolicLinks: false,
      ignore: ["**/node_modules/**", "**/.git/**", "**/.next/**", "**/.output/**", "**/dist/**", "**/build/**", "**/coverage/**"],
    });
  };
  for (const [key, group] of groups) {
    const first = group[0];
    if (!first) continue;
    const pkg = Boolean(first.packageDirectory);
    const root = pkg ? workspace : appDir;
    const paths = first.file ? [key] : listDirectory(root, key);
    const candidates = paths.flatMap(path => {
      const from = nodePath.join(root, path);
      const to = pkg ? nodePath.join(".packages", path) : path;
      if (!copies.has(to) && (!inferContentExtension.test(path) || !group.some(read => !read.extension || path.endsWith("." + read.extension)))) return [];
      const item = copies.get(to) ?? entry(from, to);
      if (!item || (routeExcludes.length && routeExcludes.every(patterns => excluded(patterns, from)))) return [];
      return [item];
    });
    const ignored = ignoredPaths(candidates.filter(item => !copies.has(item.to)).map(item => item.from));
    const entries = candidates.filter(item => copies.has(item.to) || !ignored.has(item.from));
    if (!add(key, entries, true)) continue;
    if (pkg) packageMembers.set(key, entries.map(item => item.to.slice(".packages/".length)));
    for (const read of group) {
      active.add(read);
      if (read.directory && !read.moduleRelative) cwdDirs.add(read.directory);
    }
  }
  console.log("[runtime files] total: " + copies.size + " files, " + total + " bytes");
  const json = [...copies.keys()].filter(path => /\.json$/i.test(path));
  if (json.length) console.warn("[runtime files] review JSON being shipped: " + json.join(", "));
  return { copies, active, cwdDirs, appDir, packageMembers };
}
function copyRuntimeFiles(output: string) {
  const { copies } = runtimePlan ??= planRuntimeFiles();
  const root = nodePath.join(realpathSync(output), "runtime-files");
  mkdirSync(root, { recursive: true });
  if (realpathSync(root) !== root) throw new Error("Refusing a symlinked runtime-files destination");
  writeFileSync(nodePath.join(root, ".next-to-start-runtime"), "", { flag: "wx" });
  for (const copy of copies.values()) {
    const to = nodePath.join(root, copy.to);
    mkdirSync(nodePath.dirname(to), { recursive: true });
    if (realpathSync(nodePath.dirname(to)) !== nodePath.dirname(to) || existsSync(to))
      throw new Error("Refusing an existing or symlinked runtime file destination: " + to);
    if (realpathSync(copy.from) !== copy.from || statSync(copy.from).size > copy.bytes)
      throw new Error("Runtime input changed during build; rebuild to recheck its path and size: " + copy.from);
    copyFileSync(copy.from, to, fsConstants.COPYFILE_EXCL);
    console.log("[runtime files] copied " + copy.to);
  }
}
function runtimeFileReads(): Plugin {
  const helper = "virtual:next-to-start/runtime-files";
  return {
    name: "next-to-start:runtime-file-reads",
    apply: "build",
    enforce: "pre",
    applyToEnvironment: (environment) => environment.config.consumer === "server",
    buildStart() { runtimePlan ??= planRuntimeFiles(); },
    resolveId(id) { return id === helper ? "\0" + helper : null; },
    load(id) { return id === "\0" + helper ? runtimeFileHelpers() : null; },
    transform(code, id) {
      const file = id.split("?")[0] ?? id;
      const reads = runtimeReads.filter(read => fileURLToPath(new URL(read.module, import.meta.url)) === file);
      if (!reads.length) return null;
      const { active, cwdDirs, appDir, packageMembers } = runtimePlan ??= planRuntimeFiles();
      const planned = reads.filter(read => active.has(read) || (read.glob === "cwd" && !read.directory && cwdDirs.size));
      if (!planned.length) return null;
      // Each read is found by its syntax: the module may have been reformatted since the migration read it.
      const parse = this.parse.bind(this) as SyntaxParse;
      const found = syntaxMatches(parse, code, file, planned.map(read => read.call));
      const edits: SyntaxEdit[] = [];
      planned.forEach((read, i) => {
        const matches = found[i] ?? [];
        if (!matches.length)
          this.error("[runtime files] " + read.module + " no longer has the read " + read.call + " (compared by syntax, not layout): update or remove it in runtimeReads in vite.config.ts");
        const argument = read.listing ? -1 : syntaxArgumentIndex(parse, read.call, read.argument, file);
        if (!read.listing && argument < 0)
          this.error("[runtime files] " + read.argument + " isn't an argument of " + read.call + " in runtimeReads in vite.config.ts");
        for (const node of matches) {
          const text = code.slice(node.start, node.end);
          const arg = argument >= 0 ? (node.arguments as SyntaxNode[] | undefined)?.[argument] : undefined;
          const argText = arg ? code.slice(arg.start, arg.end) : "";
          let replacement: string;
          if (read.packagePrefix && read.packageDirectory) {
            const packageDirectory = read.packageDirectory;
            const lookup = Object.fromEntries((packageMembers.get(packageDirectory) ?? []).map(path =>
              [read.packagePrefix + path.slice(packageDirectory.length + 1), nodePath.join(".packages", path)]));
            replacement = "__nextToStartLoadPackage(" + argText + ", " + JSON.stringify(lookup) + ", " + Boolean(read.require) + ")";
          } else {
            const base = read.moduleRelative ? JSON.stringify(appDir) : "process.cwd()";
            const liveModule = read.moduleRelative ? JSON.stringify(file) : "null";
            if (read.listing) {
              const callee = node.callee as SyntaxNode;
              const open = code.indexOf("(", callee.end);
              const dirs = read.glob === "cwd" && !read.moduleRelative ? [...cwdDirs] : [read.file ?? read.directory];
              const params = [read.listing, read.glob ?? null, dirs].map(value => JSON.stringify(value)).join(", ");
              replacement = "__nextToStartListing(" + params + ", " + base + ", " + liveModule +
                ", " + code.slice(open + 1, node.end);
            } else {
              const path = "__nextToStartContentPath(" + argText + ", " + JSON.stringify(read.file ?? read.directory) +
                ", " + base + ", " + liveModule + ")";
              if (!arg) this.error("[runtime files] " + read.call + " in " + read.module + " has no argument " + read.argument + " (compared by syntax): update or remove it in runtimeReads in vite.config.ts");
              replacement = text.slice(0, arg.start - node.start) + path + text.slice(arg.end - node.start);
            }
          }
          edits.push({ start: node.start, end: node.end, text: replacement });
        }
      });
      if (!edits.length) return null;
      // Keep directives at the top. Module-scope and function-scope reads both use this resolver.
      return applySyntaxEdits(code, edits) + "\nimport { __nextToStartContentPath, __nextToStartListing, __nextToStartLoadPackage } from " +
        JSON.stringify(helper) + ";";
    },
  };
}

function runtimeFileHelpers() {
  return `import * as __nextToStartContentPaths from "node:path";
import * as __nextToStartFs from "node:fs";
import * as __nextToStartFsPromises from "node:fs/promises";
import { createRequire as __nextToStartCreateRequire } from "node:module";
import { fileURLToPath as __nextToStartFilePath, pathToFileURL as __nextToStartFileUrl } from "node:url";
let __nextToStartRuntimeRoot;
function __nextToStartRuntimeFile(path) {
  if (!__nextToStartRuntimeRoot) {
    // Bracket access leaves this URL alone in the source-module URL compatibility transform.
    for (let dir = __nextToStartContentPaths.dirname(__nextToStartFilePath(import.meta["url"]));;) {
      const root = __nextToStartContentPaths.join(dir, "runtime-files");
      if (__nextToStartFs.existsSync(__nextToStartContentPaths.join(root, ".next-to-start-runtime"))) {
        __nextToStartRuntimeRoot = root;
        break;
      }
      const parent = __nextToStartContentPaths.dirname(dir);
      if (parent === dir) throw new Error("Missing built runtime-files directory");
      dir = parent;
    }
  }
  return __nextToStartContentPaths.join(__nextToStartRuntimeRoot, path);
}
function __nextToStartRelative(path, base) {
  if (path instanceof URL) path = __nextToStartFilePath(path);
  return __nextToStartContentPaths.relative(base, __nextToStartContentPaths.resolve(base, path));
}
function __nextToStartUnder(relative, directory) {
  return relative === directory || relative.startsWith(directory + __nextToStartContentPaths.sep);
}
function __nextToStartCanReadLive(module) {
  return module === null || __nextToStartFs.existsSync(module);
}
function __nextToStartSelectPath(path, relative, module) {
  if (__nextToStartCanReadLive(module) && __nextToStartFs.existsSync(path)) return path;
  const copied = __nextToStartRuntimeFile(relative);
  return __nextToStartFs.existsSync(copied) ? copied : path;
}
export function __nextToStartContentPath(path, directory, base, module) {
  if (typeof path !== "string" && !(path instanceof URL)) return path;
  const relative = __nextToStartRelative(path, base);
  return __nextToStartUnder(relative, directory) ? __nextToStartSelectPath(path, relative, module) : path;
}
const __nextToStartSortNames = ([a], [b]) => a < b ? -1 : a > b ? 1 : 0;
function __nextToStartMissing(error) {
  return error?.code === "ENOENT";
}
function __nextToStartKey(root, entry) {
  if (typeof entry === "string") return __nextToStartContentPaths.normalize(entry);
  return __nextToStartContentPaths.join(
    __nextToStartContentPaths.relative(root, entry.parentPath), entry.name.toString());
}
function __nextToStartMerge(live, copy, liveRoot, copyRoot) {
  const entries = new Map();
  const blocked = new Set();
  for (const entry of live) {
    const key = __nextToStartKey(liveRoot, entry);
    entries.set(key, entry);
    if (typeof entry !== "string" && !entry.isDirectory()) blocked.add(key);
  }
  for (const entry of copy) {
    const key = __nextToStartKey(copyRoot, entry);
    if (entries.has(key)) continue;
    let parent = __nextToStartContentPaths.dirname(key);
    while (parent !== "." && !blocked.has(parent)) {
      const next = __nextToStartContentPaths.dirname(parent);
      if (next === parent) break;
      parent = next;
    }
    if (!blocked.has(parent)) entries.set(key, entry);
  }
  return [...entries].sort(__nextToStartSortNames);
}
function __nextToStartEntry([, entry]) {
  // Older Node exposed this as path; parentPath is the native name on current Node.
  if (typeof entry !== "string" && !("path" in entry))
    Object.defineProperty(entry, "path", { configurable: true, get() { return this.parentPath; } });
  return entry;
}
// A merged opendir has no single OS handle. Keep the Dir read/close and async iteration
// contracts, retaining the real parentPath/path on each Dirent for direct filesystem reads.
function __nextToStartMergedDir(path, entries) {
  let cursor = 0, closed = false;
  const check = () => {
    if (closed) throw Object.assign(new Error("Directory handle was closed"), { code: "ERR_DIR_CLOSED" });
  };
  const readSync = () => { check(); return entries[cursor++] ?? null; };
  const closeSync = () => { check(); closed = true; };
  const callbackOrPromise = (action, callback) => {
    const pending = Promise.resolve().then(action);
    if (callback === undefined) return pending;
    pending.then(value => callback(null, value), error => callback(error));
  };
  return {
    path, readSync, closeSync,
    read: callback => callbackOrPromise(readSync, callback),
    close: callback => callbackOrPromise(closeSync, callback),
    async *[Symbol.asyncIterator]() {
      try { for (let entry; (entry = readSync()) !== null;) yield entry; }
      finally { if (!closed) closeSync(); }
    },
  };
}
export function __nextToStartListing(operation, glob, dirs, base, module, ...args) {
  const slash = operation.lastIndexOf("/");
  const method = operation.slice(slash + 1);
  const promise = operation.startsWith("fs/promises/");
  const sync = method.endsWith("Sync");
  const callback = !promise && !sync ? args.at(-1) : null;
  const native = (promise ? __nextToStartFsPromises : __nextToStartFs)[method];
  if (!promise && !sync && typeof callback !== "function") return native(...args);
  const input = args[0];
  const options = args[1] === callback ? undefined : args[1];
  const root = glob === "pattern" ? base : glob ? options?.cwd : input;
  if (typeof root !== "string" && !(root instanceof URL)) return native(...args);
  const relative = __nextToStartRelative(root, base);
  if (glob !== "pattern" && !dirs.some(dir => __nextToStartUnder(relative, dir))) return native(...args);
  const copyRoot = __nextToStartRuntimeFile(relative);
  const liveRoot = __nextToStartContentPaths.resolve(base, root instanceof URL ? __nextToStartFilePath(root) : root);
  const useLive = __nextToStartCanReadLive(module);
  const supplied = typeof options === "string" ? { encoding: options } : options;
  if (glob) {
    if (!__nextToStartFs.existsSync(glob === "pattern" ? __nextToStartRuntimeFile(dirs[0]) : copyRoot)) return native(...args);
    const globOptions = cwd => ({ ...supplied, cwd });
    const combine = (live, copy) => __nextToStartMerge(live, copy, liveRoot, copyRoot).map(__nextToStartEntry);
    if (sync) return combine(useLive ? native(input, globOptions(liveRoot)) : [], native(input, globOptions(copyRoot)));
    const list = async function* () {
      const run = cwd => Array.fromAsync(__nextToStartFsPromises.glob(input, globOptions(cwd)));
      const [live, copy] = await Promise.all([useLive ? run(liveRoot) : [], run(copyRoot)]);
      yield* combine(live, copy);
    };
    if (promise) return list();
    Array.fromAsync(list()).then(entries => callback(null, entries), error => callback(error));
    return;
  }
  if (!__nextToStartFs.existsSync(copyRoot)) return native(...args);
  const open = method.startsWith("opendir");
  const dirOptions = { ...supplied, withFileTypes: true };
  function combine(live, copy) {
    const merged = __nextToStartMerge(live, copy, liveRoot, copyRoot);
    if (open) return __nextToStartMergedDir(root instanceof URL ? __nextToStartFilePath(root) : root, merged.map(__nextToStartEntry));
    if (supplied?.withFileTypes) return merged.map(__nextToStartEntry);
    return merged.map(([key, entry]) => supplied?.encoding === "buffer"
      ? dirOptions.recursive ? Buffer.from(key) : entry.name
      : key);
  }
  const missing = error => { if (__nextToStartMissing(error)) return []; throw error; };
  if (sync) {
    let live = [];
    if (useLive) {
      try { live = __nextToStartFs.readdirSync(liveRoot, dirOptions); }
      catch (error) { live = missing(error); }
    }
    return combine(live, __nextToStartFs.readdirSync(copyRoot, dirOptions));
  }
  const pending = Promise.all([
    useLive ? __nextToStartFsPromises.readdir(liveRoot, dirOptions).catch(missing) : [],
    __nextToStartFsPromises.readdir(copyRoot, dirOptions),
  ]).then(([live, copy]) => combine(live, copy));
  if (promise) return pending;
  pending.then(entries => callback(null, entries), error => callback(error));
}
export function __nextToStartLoadPackage(request, files, sync) {
  if (!Object.hasOwn(files, request)) {
    if (!sync) return import(request);
    return __nextToStartCreateRequire(import.meta["url"])(request);
  }
  const path = __nextToStartRuntimeFile(files[request]);
  if (sync) return __nextToStartCreateRequire(path)(path);
  const url = __nextToStartFileUrl(path).href;
  return path.endsWith(".json") ? import(url, { with: { type: "json" } }) : import(url);
}`;
}

// webpack gives server modules their source file as import.meta.url, so packages that read files next to
// their source (fonts, images, with outputFileTracingIncludes) keep working. Vite gives the chunk's URL.
function sourceModuleUrls(): Plugin {
  return {
    name: "next-to-start:source-module-urls",
    applyToEnvironment: (environment) => environment.config.consumer === "server",
    transform(code, id) {
      const file = id.split("?")[0] ?? id;
      if (id.includes("/node_modules/") || !code.includes("import.meta.url") || !/\.[cm]?[jt]sx?$/.test(file)) return null;
      return code.replaceAll("import.meta.url", JSON.stringify(pathToFileURL(file).href));
    },
  };
}

// Next.js keeps these packages external on the server by default (native addons, packages that read
// their own files at runtime), plus the app's serverExternalPackages; transpilePackages are bundled.
// @vercel/og replaces next/og and reads its own font/wasm.
const nextServerExternals = ["@alinea/generated", "@appsignal/nodejs", "@aws-sdk/client-s3", "@aws-sdk/s3-presigned-post", "@blockfrost/blockfrost-js", "@highlight-run/node", "@huggingface/transformers", "@jpg-store/lucid-cardano", "@libsql/client", "@mikro-orm/core", "@mikro-orm/knex", "@next/safe-image-optimization", "@node-rs/argon2", "@node-rs/bcrypt", "@prisma/client", "@react-pdf/renderer", "@sentry/profiling-node", "@sparticuz/chromium", "@sparticuz/chromium-min", "@statsig/statsig-node-core", "@swc/core", "@xenova/transformers", "@zenstackhq/runtime", "argon2", "autoprefixer", "aws-crt", "bcrypt", "better-sqlite3", "canvas", "chromadb-default-embed", "config", "cpu-features", "cypress", "dd-trace", "eslint", "express", "firebase-admin", "htmlrewriter", "import-in-the-middle", "isolated-vm", "jest", "jsdom", "keyv", "libsql", "mdx-bundler", "mongodb", "mongoose", "newrelic", "next-mdx-remote", "next-seo", "node-cron", "node-pty", "node-web-audio-api", "onnxruntime-node", "oslo", "pg", "pino", "pino-pretty", "pino-roll", "playwright", "playwright-core", "postcss", "prettier", "prisma", "puppeteer", "puppeteer-core", "ravendb", "require-in-the-middle", "rimraf", "sharp", "shiki", "sqlite3", "thread-stream", "ts-morph", "ts-node", "typescript", "vscode-oniguruma", "webpack", "websocket", "zeromq", "@vercel/og"];
const transpilePackages = (appConfig as { transpilePackages?: string[] }).transpilePackages ?? [];
// An external import keeps its bare name, which the server resolves from the app's directory; a package
// only a workspace package depends on (pnpm doesn't hoist it) is bundled instead.
const resolvableFromApp = (name: string) => {
  for (let dir = fileURLToPath(new URL(".", import.meta.url)); ; dir = nodePath.dirname(dir)) {
    if (existsSync(nodePath.join(dir, "node_modules", name, "package.json"))) return true;
    if (nodePath.dirname(dir) === dir) return false;
  }
};
const serverResolve = {
  external: [...nextServerExternals, ...((appConfig as { serverExternalPackages?: string[] }).serverExternalPackages ?? [])].filter((p) => !transpilePackages.includes(p) && resolvableFromApp(p)),
  noExternal: transpilePackages,
};
// These dependencies resolve workers or runtime assets from their original install. Do not
// force Nitro to trace every Vite external: it can bundle ordinary dependencies
// and choose their correct runtime entry points itself.
const serverFileAssets = new Set(["@sparticuz/chromium","@sparticuz/chromium-min","jsdom","pino","pino-pretty","playwright-core","thread-stream"]);
const workerPackageTraces = serverResolve.external.filter((p) => serverFileAssets.has(p));

// Next.js inlines NEXT_PUBLIC_ variables into browser code at build time.
const publicEnv = Object.fromEntries(
  Object.entries(process.env)
    .filter(([key]) => key.startsWith("NEXT_PUBLIC_"))
    .map(([key, value]) => [`process.env.${key}`, JSON.stringify(value)]),
);

// The SSR build imports the RSC build as index.js; in a package that isn't "type": "module", Vite would name it index.mjs.
const serverBuild = { rolldownOptions: { output: { entryFileNames: "[name].js", chunkFileNames: "assets/[name]-[hash].js" } } };
const basePath = (appConfig as { basePath?: string }).basePath || "";

export default defineConfig({
  // Start derives its router and server function base paths from Vite's base.
  base: basePath || "/",
  define: { "process.env.NEXT_TO_START_HAS_BASE_PATH": JSON.stringify(Boolean(basePath)) },
  server: { port: 3000, allowedHosts: (appConfig as { allowedDevOrigins?: string[] }).allowedDevOrigins ?? [] },
  resolve: {
    tsconfigPaths: true,
    // Workspace packages still import Next.js modules; these resolve to the app's support modules.
    alias: [
      ...turbopackAliases(),
      { find: /^next(\.js)?$/, replacement: fileURLToPath(new URL("./src/start/metadata.ts", import.meta.url)) },
      { find: /^next\/headers(\.js)?$/, replacement: fileURLToPath(new URL("./src/start/next/headers.ts", import.meta.url)) },
      { find: /^next\/server(\.js)?$/, replacement: fileURLToPath(new URL("./src/start/next/server.ts", import.meta.url)) },
      { find: /^next\/dynamic(\.js)?$/, replacement: fileURLToPath(new URL("./src/start/next/dynamic.tsx", import.meta.url)) },
      { find: /^next\/image(\.js)?$/, replacement: fileURLToPath(new URL("./src/start/next/image.tsx", import.meta.url)) },
      { find: /^next\/script(\.js)?$/, replacement: fileURLToPath(new URL("./src/start/next/script.tsx", import.meta.url)) },
      { find: /^next\/error(\.js)?$/, replacement: fileURLToPath(new URL("./src/start/next/error.tsx", import.meta.url)) },
      { find: /^next\/font\/local(\.js)?$/, replacement: fileURLToPath(new URL("./src/start/next/font.ts", import.meta.url)) },
      { find: /^next\/font\/google(\.js)?$/, replacement: fileURLToPath(new URL("./src/start/next/font-google.ts", import.meta.url)) },
      { find: /^next\/form(\.js)?$/, replacement: fileURLToPath(new URL("./src/start/next/form.tsx", import.meta.url)) },
      { find: /^next\/cache(\.js)?$/, replacement: fileURLToPath(new URL("./src/start/next/cache.ts", import.meta.url)) },
      { find: /^next\/constants(\.js)?$/, replacement: fileURLToPath(new URL("./src/start/next/constants.ts", import.meta.url)) },
      { find: /^geist\/font\/mono(\.js)?$/, replacement: fileURLToPath(new URL("./src/start/geist/font.ts", import.meta.url)) },
      { find: /^geist\/font\/sans(\.js)?$/, replacement: fileURLToPath(new URL("./src/start/geist/font.ts", import.meta.url)) },
    ],
  },
  environments: {
    client: { define: { ...publicEnv, "process.env": "{}" } },
    ssr: { resolve: serverResolve, build: serverBuild },
    rsc: { resolve: serverResolve, build: serverBuild },
  },
  // webpack only warns when a package imports a name its dependency doesn't export (peer version
  // mismatches); Rolldown fails the build. Shimmed names are undefined, as they were under Next.js.
  // vite dev's dependency optimizer bundles with Rolldown too, and its failure stops the dev server.
  build: { rolldownOptions: { shimMissingExports: true } },
  optimizeDeps: { rolldownOptions: { shimMissingExports: true, plugins: [optionalRequiresInDeps()] } },
  // A plugin package may resolve another installed copy of Vite (a monorepo's lockfile can keep one per
  // minor), and its types then don't match this one's.
  plugins: [
    staticProxyDev(basePath),
    runtimeFileReads(),
    packageAliases(),
    nextConfigAtBuild(() => import("./app.config")),
    sourceModuleUrls(),
    clientStylesheetNames(),
    serverFunctionPages(),
    tanstackStart({ rsc: { enabled: true }, start: { entry: "start/next-page-request" } }),
    rsc(),
    actionReferenceEnvironments(fileURLToPath(new URL("./src/start/action-references.ts", import.meta.url))),
    flightControlDigests(fileURLToPath(new URL("./src/start/flight-control.ts", import.meta.url))),
    ...devServer({ appDir: fileURLToPath(new URL(".", import.meta.url)), replacedModules: Object.keys(replacedModules), nextPeers: [] }),
    lazyRequireExternals(),
    nitro({ wasm: false, buildAssetsDir: "_next/static", traceDeps: workerPackageTraces, hooks: { compiled: (nitro) => copyRuntimeFiles(nitro.options.output.dir) }, features: { fastResponse: false }, handlers: basePath ? [{ route: "", handler: "./src/start/base-path-middleware.ts", middleware: true }] : [], plugins: ["./src/start/static-proxy-entry.ts","./src/start/runtime-env.ts","./src/start/exit-on-signal.ts","./src/start/server-function-pages-runtime.ts","./instrumentation.ts"] }),
    viteReact(),
  ] as unknown as PluginOption[],
});
