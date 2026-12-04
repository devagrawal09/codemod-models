/**
 * Rules on the repository's shape, run in function steps.
 *
 * no-helper-files: a workflow package holds its `workflow.ts`, tests,
 * fixtures, README, package metadata, `codemod-models-check.json` and its
 * emitted assets. Any other source file is a helper that belongs in a model.
 *
 * no-model-cycles (manifest side): `@codemod-models/*` declarations in
 * package.json, as edges between package dirs (`codemod/deps`).
 *
 * model-knows-only-itself (manifest side): package.json declarations of
 * models a package may not import.
 */
import { files } from "codemod/files";
import { dependencies } from "codemod/deps";
import type { Finding } from "./common.ts";
import type { PackageEdge } from "./cycles.ts";
import { manifestFindings } from "./knows-itself.ts";
import { CONFIG_FILE, checkConfig, classify, isEmitted, type PackageConfig, type PackageInfo, type Packages } from "./packages.ts";

/** Extensions of files that hold code. */
const SOURCE = /\.(ts|tsx|mts|cts|js|jsx|mjs|cjs|py|rs|sh)$/;
/** Allowed at a workflow package's root besides tests and fixtures. */
const ROOT_FILES = /^(workflow\.ts|codemod-models-check\.json|README(\.[\w-]+)?\.md|[A-Z][A-Z_-]*\.md|package\.json|codemod\.ya?ml|tsconfig(\.[\w-]+)?\.json|\.gitignore|\.npmignore|LICENSE(\.\w+)?|CHANGELOG\.md)$/;

/** Every package under `packages/` (flat `packages/<name>` and `packages/<framework>/<version>`), classified. */
export function findPackages(): { packages: Record<string, PackageInfo>; configErrors: string[] } {
  const flat = files.list("packages/*/package.json").map((p) => p.slice(0, -"/package.json".length));
  const nested = files
    .list("packages/*/*/package.json")
    .map((p) => p.slice(0, -"/package.json".length))
    .filter((dir) => !flat.includes(dir.split("/").slice(0, 2).join("/")));
  const packages: Record<string, PackageInfo> = {};
  const configErrors: string[] = [];
  for (const dir of [...flat, ...nested].sort()) {
    let name: string | null = null;
    let realDeps: string[] = [];
    try {
      const manifest = JSON.parse(files.read(`${dir}/package.json`)) as { name?: unknown; dependencies?: object; peerDependencies?: object };
      name = typeof manifest.name === "string" ? manifest.name : null;
      realDeps = [...Object.keys(manifest.dependencies ?? {}), ...Object.keys(manifest.peerDependencies ?? {})].filter((d) => d !== "codemod" && !d.startsWith("@codemod-models/"));
    } catch (error) {
      configErrors.push(`${dir}/package.json: ${String(error)}`);
    }
    let config: PackageConfig | null = null;
    const configPath = `${dir}/${CONFIG_FILE}`;
    if (files.exists(configPath)) {
      try {
        const checked = checkConfig(JSON.parse(files.read(configPath)));
        config = checked.config;
        for (const e of checked.errors) configErrors.push(`${configPath}: ${e}`);
      } catch (error) {
        configErrors.push(`${configPath}: ${String(error)}`);
      }
    }
    packages[dir] = classify(dir, name, config, files.exists(`${dir}/workflow.ts`), realDeps);
  }
  return { packages, configErrors };
}

/** Source files outside a docker model whose name says they handle Docker: where Docker code lives today. */
export function dockerLogicElsewhere(packages: Packages): string[] {
  const docker = Object.values(packages).filter((p) => p.framework === "docker").map((p) => p.dir + "/");
  return files.list("packages/**/*ocker*.ts").filter((p) => !docker.some((d) => p.startsWith(d)) && !/\/(tests|fixtures|node_modules)\//.test(p));
}

/** no-helper-files for every workflow package. */
export function noHelperFiles(packages: Packages): Finding[] {
  const findings: Finding[] = [];
  const dirs = Object.values(packages).map((p) => p.dir);
  for (const pkg of Object.values(packages)) {
    if (pkg.kind !== "workflow") continue;
    for (const path of files.list(`${pkg.dir}/**`)) {
      if (dirs.some((d) => d !== pkg.dir && d.startsWith(pkg.dir + "/") && path.startsWith(d + "/"))) continue;
      const inner = path.slice(pkg.dir.length + 1).split("/");
      if (inner.some((part) => part === "node_modules")) continue;
      if (isEmitted(path, packages)) continue;
      if (["tests", "test", "__tests__", "fixtures"].includes(inner[0]!)) continue;
      if (inner.length === 1 && ROOT_FILES.test(inner[0]!)) continue;
      if (inner.length === 1 && !SOURCE.test(inner[0]!)) continue;
      if (inner.length > 1 && !SOURCE.test(path) && !["src", "lib", "support", "scripts"].includes(inner[0]!)) continue;
      findings.push({
        file: path,
        line: 1,
        rule: "no-helper-files",
        message: `helper file in a workflow package: move it into a model and import it as @codemod-models/*, or list it as emitted in ${CONFIG_FILE}`,
      });
    }
  }
  return findings;
}

/** package.json declarations of `@codemod-models/*`: cycle edges, and declarations a package may not have. */
export function manifestEdges(packages: Packages): { edges: PackageEdge[]; names: Record<string, string>; findings: Finding[] } {
  const deps = dependencies();
  const all = deps.packages({ all: true }).filter((p) => packages[p.dir] !== undefined);
  const names: Record<string, string> = {};
  for (const p of Object.values(packages)) if (p.name) names[p.name] = p.dir;
  const edges: PackageEdge[] = [];
  const findings: Finding[] = [];
  for (const p of all) {
    const text = files.read(p.manifest);
    const declared: string[] = [];
    for (const d of p.declarations()) {
      if (!d.name.startsWith("@codemod-models/")) continue;
      declared.push(d.name);
      if (!names[d.name] || names[d.name] === p.dir) continue;
      const line = text.split("\n").findIndex((l) => l.includes(`"${d.name}"`)) + 1;
      edges.push({ from: p.dir, to: names[d.name]!, file: p.manifest, line: line || 1, via: "package.json" });
    }
    findings.push(...manifestFindings(p.manifest, text, packages[p.dir]!, declared, packages));
  }
  return { edges, names, findings };
}
