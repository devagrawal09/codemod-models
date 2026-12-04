/**
 * Rules on the repository's shape, run in function steps.
 *
 * no-helper-files: a migration package holds its `workflow.ts`, tests,
 * fixtures, README and package metadata. Any other source file is a helper
 * that belongs in a model.
 *
 * no-model-cycles: the `@codemod-models/*` packages import each other
 * without a cycle, by their source imports and by their package.json
 * declarations (`codemod/deps`).
 */
import { files } from "codemod/files";
import { dependencies } from "codemod/deps";
import type { Finding } from "./common.ts";
import { CONFIG_FILE, DEFAULT_EMITTED, isEmitted } from "./emitted.ts";
import type { PackageEdge } from "./cycles.ts";

/** Extensions of files that hold code. */
const SOURCE = /\.(ts|tsx|mts|cts|js|jsx|mjs|cjs|py|rs|sh)$/;
/** Allowed at a migration's root besides tests and fixtures. */
const ROOT_FILES = /^(workflow\.ts|codemod-models-check\.json|README(\.[\w-]+)?\.md|[A-Z][A-Z_-]*\.md|package\.json|codemod\.ya?ml|tsconfig(\.[\w-]+)?\.json|\.gitignore|\.npmignore|LICENSE(\.\w+)?|CHANGELOG\.md)$/;

/** The package dirs (`packages/<framework>/<version>`), which are migrations, and each one's emitted globs. */
export function packageDirs(): { all: string[]; migrations: string[]; emitted: Record<string, string[]>; configErrors: string[] } {
  const all = [...new Set(files.list("packages/*/*/package.json").map((p) => p.split("/").slice(0, 3).join("/")))].sort();
  const migrations = all.filter((dir) => files.exists(`${dir}/workflow.ts`));
  const emitted: Record<string, string[]> = {};
  const configErrors: string[] = [];
  for (const dir of all) {
    const config = `${dir}/${CONFIG_FILE}`;
    if (files.exists(config)) {
      try {
        const globs = (JSON.parse(files.read(config)) as { emitted?: unknown }).emitted;
        if (Array.isArray(globs) && globs.every((g) => typeof g === "string")) emitted[dir] = globs;
        else configErrors.push(`${config}: "emitted" must be an array of globs`);
      } catch (error) {
        configErrors.push(`${config}: ${String(error)}`);
      }
    } else if (DEFAULT_EMITTED[dir]) emitted[dir] = [...DEFAULT_EMITTED[dir]!];
  }
  return { all, migrations, emitted, configErrors };
}

/** Source files outside a docker model whose name says they handle Docker: where the docker model's code lives today. */
export function dockerLogicElsewhere(): string[] {
  return files.list("packages/*/*/**/*ocker*.ts").filter((p) => !p.startsWith("packages/docker/") && !/\/(tests|fixtures|node_modules)\//.test(p));
}

/** no-helper-files for every migration package. */
export function noHelperFiles(migrations: readonly string[], emitted: Readonly<Record<string, readonly string[]>>): Finding[] {
  const findings: Finding[] = [];
  for (const dir of migrations) {
    for (const path of files.list(`${dir}/**`)) {
      const inner = path.slice(dir.length + 1).split("/");
      if (inner.some((part) => part === "node_modules")) continue;
      if (isEmitted(path, emitted)) continue;
      if (["tests", "test", "__tests__", "fixtures"].includes(inner[0]!)) continue;
      if (inner.length === 1 && ROOT_FILES.test(inner[0]!)) continue;
      if (inner.length === 1 && !SOURCE.test(inner[0]!)) continue;
      if (inner.length > 1 && !SOURCE.test(path) && !["src", "lib", "support", "scripts"].includes(inner[0]!)) continue;
      findings.push({
        file: path,
        line: 1,
        rule: "no-helper-files",
        message: `helper file in a migration package: move it into a model (packages/<framework>/<version>) and import it as @codemod-models/*`,
      });
    }
  }
  return findings;
}

/** package.json declarations of `@codemod-models/*`, as edges between package dirs (`codemod/deps`, manifests only). */
export function manifestEdges(): { edges: PackageEdge[]; names: Record<string, string> } {
  const deps = dependencies();
  const packages = deps.packages({ all: true }).filter((p) => /^packages\/[^/]+\/[^/]+$/.test(p.dir));
  const names: Record<string, string> = {};
  for (const p of packages) if (p.name) names[p.name] = p.dir;
  const edges: PackageEdge[] = [];
  for (const p of packages) {
    const text = files.read(p.manifest);
    for (const d of p.declarations()) {
      if (!d.name.startsWith("@codemod-models/") || !names[d.name] || names[d.name] === p.dir) continue;
      const line = text.split("\n").findIndex((l) => l.includes(`"${d.name}"`)) + 1;
      edges.push({ from: p.dir, to: names[d.name]!, file: p.manifest, line: line || 1, via: "package.json" });
    }
  }
  return { edges, names };
}
