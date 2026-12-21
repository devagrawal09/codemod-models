import { dependencies } from "codemod/deps";
import { files } from "codemod/files";
import type { Flag } from "./assets.ts";

const MARKER = "server-only";
const RUNTIME_KINDS = ["prod", "optional", "peer"] as const;
const ROOT_LOCKFILES = [
  "npm-shrinkwrap.json", "package-lock.json", "pnpm-lock.yaml", "yarn.lock", "bun.lock", "bun.lockb",
];

type JsonObject = Record<string, unknown>;
const object = (value: unknown): JsonObject | undefined =>
  value && typeof value === "object" && !Array.isArray(value) ? value as JsonObject : undefined;

/** Read runtime edges from npm's package table (v2/v3) or nested installed tree (v1). */
function npmDependents(file: string): Map<string, Set<string>> {
  const lock = object(JSON.parse(files.read(file)));
  const reverse = new Map<string, Set<string>>();
  const add = (name: string, deps: unknown) => {
    for (const [dep, range] of Object.entries(object(deps) ?? {})) {
      const alias = typeof range === "string" ? /^npm:((?:@[^/]+\/)?[^@]+)@/.exec(range)?.[1] : undefined;
      for (const target of alias ? [dep, alias] : [dep]) {
        if (!reverse.has(target)) reverse.set(target, new Set());
        reverse.get(target)!.add(name);
      }
    }
  };
  const packages = object(lock?.packages);
  if ((lock?.lockfileVersion === 2 || lock?.lockfileVersion === 3) && packages) {
    for (const [path, value] of Object.entries(packages)) {
      const entry = object(value);
      if (!entry) throw new Error("invalid npm lockfile package entry");
      const name = /(?:^|\/)node_modules\/((?:@[^/]+\/)?[^/]+)$/.exec(path)?.[1] ??
        (typeof entry.name === "string" ? entry.name : undefined);
      if (!name) continue;
      const target = entry.link === true && typeof entry.resolved === "string" ? object(packages[entry.resolved]) : undefined;
      for (const field of ["dependencies", "optionalDependencies", "peerDependencies"])
        add(name, (target ?? entry)[field]);
    }
  } else if (lock?.lockfileVersion === 1 && (lock.dependencies === undefined || object(lock.dependencies))) {
    const trees = [lock.dependencies];
    for (const tree of trees) {
      for (const [name, value] of Object.entries(object(tree) ?? {})) {
        const entry = object(value);
        if (!entry) throw new Error("invalid npm lockfile dependency entry");
        add(name, entry.requires);
        if (entry.dependencies) trees.push(entry.dependencies);
      }
    }
  } else {
    throw new Error("unsupported npm lockfile structure");
  }
  return reverse;
}

/** The root lockfiles physically present, even if Git or the engine excludes them. */
export function getRootLockfiles(): string[] {
  return ROOT_LOCKFILES.filter(path => {
    try { return files.exists(path); }
    catch { return true; } // A path refused by the boundary is unreadable, not absent.
  });
}

/** The engine's graph skips ignored lockfiles on both 2.2.1 and 2.3.0, even with literal globs. */
export function boundaryLockfiles(manifest: string): { packages: Set<string>; flags: Flag[] } {
  const deps = dependencies();
  const present = getRootLockfiles();
  const graphFiles = new Set(deps.lockfiles);
  const fallbacks: Map<string, Set<string>>[] = [];
  const flags: Flag[] = [];
  if (!present.length) flags.push({
    file: manifest,
    why: "root lockfile missing: server-only transitive dependencies in browser boundaries could not be fully checked",
  });
  for (const file of present) {
    if (graphFiles.has(file)) continue;
    if (file === "package-lock.json" || file === "npm-shrinkwrap.json") {
      try {
        fallbacks.push(npmDependents(file));
        continue;
      } catch {
        // A physical file isn't proof that we could read a dependency graph.
      }
    }
    flags.push({
      file,
      why: "lockfile unreadable by the boundary scanner: server-only transitive dependencies in browser boundaries could not be fully checked",
    });
  }
  const packages = new Set([MARKER]);
  for (const marker of packages) {
    for (const reverse of fallbacks) {
      for (const name of reverse.get(marker) ?? []) packages.add(name);
    }
    for (const edge of deps.dependents(marker, { includeThirdParty: true, kinds: [...RUNTIME_KINDS] }))
      packages.add(edge.from.name);
  }
  return { packages, flags };
}
