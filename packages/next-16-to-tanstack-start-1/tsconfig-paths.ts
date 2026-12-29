type Config = { extends?: unknown; files?: unknown; include?: unknown; compilerOptions?: Record<string, unknown> };
type ReadConfig = (path: string) => Config | undefined;

const absolute = (path: string) => /^(?:\/|[a-z]:\/)/i.test(path);
const slash = (path: string) => path.replaceAll("\\", "/");
const dirname = (path: string) => path.includes("/") ? path.slice(0, path.lastIndexOf("/")) || "/" : ".";

function normalize(path: string) {
  const prefix = /^([a-z]:\/|\/)/i.exec(path)?.[0] ?? "";
  const parts: string[] = [];
  for (const part of path.slice(prefix.length).split("/")) {
    if (part === "." || !part) continue;
    if (part === ".." && parts.length && parts.at(-1) !== "..") parts.pop();
    else if (part !== ".." || !prefix) parts.push(part);
  }
  return prefix + parts.join("/") || ".";
}

function join(base: string, path: string) {
  return normalize(absolute(path) ? path : `${base}/${path}`);
}

/** From one directory to a target, retaining a leading dot for TS `paths`. */
export function tsconfigRelative(base: string, target: string) {
  if (absolute(base) !== absolute(target) || (/^[a-z]:/i.exec(base)?.[0] ?? "").toLowerCase() !== (/^[a-z]:/i.exec(target)?.[0] ?? "").toLowerCase())
    return target;
  const parts = (path: string) => path === "." ? [] : path.split("/");
  const from = parts(base);
  const to = parts(target);
  while (from.length && to.length && from[0] === to[0]) {
    from.shift();
    to.shift();
  }
  return from.length ? "../".repeat(from.length) + to.join("/") : to.length ? `./${to.join("/")}` : ".";
}

type ReadPackage = (path: string) => Record<string, unknown> | undefined;
type PhysicalPackages = (dir: string, name: string) => string[];
type ExtendsResolution = string | { reason: string; kind: "unsafe-target" | "ambiguous-store" } | undefined;

function resolveExtends(from: string, value: string, exists: (path: string) => boolean, packageJson: ReadPackage, physicalPackages: PhysicalPackages): ExtendsResolution {
  const candidate = (path: string) => [path, ...(path.endsWith(".json") ? [] : [`${path}.json`])].find(exists);
  if (absolute(value) || value.startsWith("./") || value.startsWith("../")) {
    const path = join(from, value);
    return !absolute(path) && path !== ".." && !path.startsWith("../") ? candidate(path) : undefined;
  }
  const match = /^(@[\w.-]+\/[\w.-]+|[\w.-]+)(?:\/(.+))?$/.exec(value);
  if (!match || value.split("/").some(part => part === ".." || part === ".")) return;
  const name = match[1]!;
  const subpath = match[2];
  const configIn = (base: string): ExtendsResolution => {
    const inPackage = (target: string, origin: "exports" | "tsconfig" | "subpath", directory: boolean): ExtendsResolution => {
      const path = join(base, slash(target));
      const relative = tsconfigRelative(base, path);
      if (/^(?:[a-z]:|\/)/i.test(slash(target)) || (relative !== "." && !relative.startsWith("./"))) {
        return { kind: "unsafe-target", reason: `${base}/package.json ${origin} target ${JSON.stringify(target)} escapes the package` };
      }
      if (origin === "exports" && !target.startsWith("./")) return;
      return (relative === "." ? undefined : candidate(path)) ?? (directory ? candidate(join(path, "tsconfig.json")) : undefined);
    };
    const manifest = packageJson(`${base}/package.json`);
    // TypeScript resolves package configs in require mode. Respect a package's
    // exact export (including conditional branches); otherwise use its config
    // setting, subpath, or conventional tsconfig.json.
    const exported = manifest?.exports;
    if (exported != null) {
      const key = subpath ? `./${subpath}` : ".";
      const map = exported && typeof exported === "object" && !Array.isArray(exported) ? exported as Record<string, unknown> : null;
      let entry = map && Object.keys(map).some(item => item.startsWith(".")) ? map[key] : subpath ? undefined : exported;
      while (entry && typeof entry === "object" && !Array.isArray(entry)) {
        entry = Object.entries(entry).find(([condition]) => /^(?:node|require|types|default)$/.test(condition))?.[1];
      }
      return typeof entry === "string" ? inPackage(entry, "exports", false) : undefined;
    }
    const target = subpath || (typeof manifest?.tsconfig === "string" ? manifest.tsconfig : "tsconfig.json");
    return inPackage(target, subpath ? "subpath" : "tsconfig", true);
  };
  for (let dir = from; ; dir = dirname(dir)) {
    const installed = configIn(join(dir, `node_modules/${name}`));
    if (installed) return installed;
    // The workflow can't follow symlinks. A local dependency's declaration
    // names its actual directory, and pnpm's physical store has the files.
    const owner = packageJson(join(dir, "package.json"));
    for (const field of ["dependencies", "devDependencies", "optionalDependencies"]) {
      const specifier = (owner?.[field] as Record<string, unknown> | undefined)?.[name];
      if (typeof specifier !== "string" || !/^(file|link):/.test(specifier)) continue;
      const local = join(dir, slash(specifier.slice(specifier.indexOf(":") + 1)));
      if (absolute(local) || local === ".." || local.startsWith("../")) continue;
      const found = configIn(local);
      if (found) return found;
    }
    const physical = physicalPackages(dir, name);
    if (physical.length > 1) return { kind: "ambiguous-store", reason: `ambiguous pnpm store for ${name} under ${dir}: ${physical.length} matches` };
    if (physical.length === 1) {
      const found = configIn(physical[0]!);
      if (found) return found;
    }
    if (dir === ".") return;
  }
}

export function effectiveTsconfig(file: string, read: ReadConfig, exists: (path: string) => boolean, packageJson: ReadPackage, physicalPackages: PhysicalPackages = () => []) {
  const appDir = dirname(file);
  const unresolved = new Set<string>();
  let ambiguousStore = false;
  const stack = new Set<string>();
  type Options = Record<string, unknown> & { baseUrl?: string; paths?: Record<string, string[]> };
  type Effective = { options: Options; pathsBase?: string; rootFiles?: string[]; hasInclude?: boolean };
  const resolvePath = (dir: string, value: string) => {
    const path = slash(value);
    return path === "${configDir}" || path.startsWith("${configDir}/")
      ? join(appDir, path.slice("${configDir}".length).replace(/^\//, "") || ".")
      : join(dir, path);
  };
  function visit(path: string): Effective {
    if (stack.has(path)) {
      unresolved.add(`circular extends at ${path}`);
      return { options: {} };
    }
    const config = read(path);
    if (!config) {
      unresolved.add(`can't read ${path}`);
      return { options: {} };
    }
    stack.add(path);
    const dir = dirname(path);
    let result: Effective = { options: {} };
    // Compiler options merge shallowly. A later `paths` replaces the whole
    // map, while its declaring directory remains relevant without baseUrl.
    for (const base of Array.isArray(config.extends) ? config.extends : config.extends === undefined ? [] : [config.extends]) {
      const found = typeof base === "string" && resolveExtends(dir, slash(base), exists, packageJson, physicalPackages);
      if (typeof found !== "string") {
        if (found && found.kind === "ambiguous-store") ambiguousStore = true;
        unresolved.add(`${path}: can't resolve ${JSON.stringify(base)}${found ? ` (${found.reason})` : ""}`);
        continue;
      }
      const parent = visit(found);
      result = { ...result, ...parent, options: { ...result.options, ...parent.options } };
    }
    if (Array.isArray(config.files) && config.files.every(item => typeof item === "string"))
      result.rootFiles = config.files.map(item => tsconfigRelative(appDir, resolvePath(dir, item)));
    if (Array.isArray(config.include)) result.hasInclude = true;
    const own = { ...config.compilerOptions } as Options;
    if (typeof own.baseUrl === "string") own.baseUrl = resolvePath(dir, own.baseUrl);
    if (own.paths && typeof own.paths === "object" && !Array.isArray(own.paths)) result.pathsBase = dir;
    result.options = { ...result.options, ...own };
    stack.delete(path);
    return result;
  }
  const { options, pathsBase, rootFiles, hasInclude } = visit(file);
  const baseUrl = typeof options.baseUrl === "string" ? options.baseUrl : undefined;
  const base = baseUrl ?? appDir;
  const resolved = Object.entries(options.paths ?? {}).flatMap(([key, targets]) =>
    Array.isArray(targets) && targets.every(target => typeof target === "string")
      ? [[key, targets.map(target => resolvePath(baseUrl ?? pathsBase ?? appDir, target))] as const] : []);
  return {
    options,
    ...(rootFiles ? { rootFiles } : {}),
    hasInclude: Boolean(hasInclude),
    base,
    appDir,
    /** Relative to the effective baseUrl (or the app when there isn't one). */
    compilerPaths: Object.fromEntries(resolved.map(([key, targets]) => [key, targets.map(target => tsconfigRelative(base, target))])),
    /** Relative to the app, for Vite and Jest. */
    appPaths: Object.fromEntries(resolved.map(([key, targets]) => [key, targets.map(target => tsconfigRelative(appDir, target))])),
    unresolved: [...unresolved],
    ambiguousStore,
  };
}
