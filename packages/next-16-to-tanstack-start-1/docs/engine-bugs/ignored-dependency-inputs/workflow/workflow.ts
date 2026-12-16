import { dependencies, dependencyGraph } from "codemod/deps";
import { files } from "codemod/files";
import { step } from "codemod/workflow";

export default async function ({ params }: { params: { lock: string } }) {
  const { lock } = params;
  const graphLockfiles = await step("Standalone dependency graph", dependencyGraph(graph => [...graph.lockfiles]));
  const probes = await step("Compare physical inputs and dependency inventory", () => {
    const deps = dependencies();
    const manifest = "packages/site/package.json";
    const visible = deps.packages({ all: true }).map(pkg => pkg.manifest);
    const physical = (files.list as (glob: string, options: { includeIgnored: true }) => string[])("**/package.json", { includeIgnored: true });
    let explicit: string[] | string;
    try {
      explicit = [...dependencies({ lockfiles: lock }).lockfiles];
    } catch (error) {
      explicit = String(error).split(" under ")[0]!;
    }
    return {
      physical,
      reads: [lock, "package.json", manifest, "pnpm-workspace.yaml"].map(path => [path, files.exists(path) ? files.read(path).length : null]),
      managerLockfile: deps.packageManager?.lockfile ?? null,
      workspaceMembers: deps.packages().map(pkg => pkg.dir),
      visible,
      byDir: deps.package("packages/site")?.dir ?? null,
      byName: deps.package("fixture-site")?.dir ?? null,
      nextCatalogRange: deps.package("packages/site")?.declaration("next")?.resolved ?? null,
      defaultLockfiles: [...deps.lockfiles],
      skippedLockfiles: [...deps.skipped],
      markerDependents: deps.dependents("server-only", { includeThirdParty: true }).map(edge => edge.from.name),
      explicit,
    };
  });
  return { graphLockfiles, ...probes };
}
