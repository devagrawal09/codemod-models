import { dependencies } from "codemod/deps";

/** The oRPC 2 range packages move to unless the workflow is given `version`. */
export const DEFAULT_RANGE = "^2.0.0-beta.54";

/** Packages oRPC 2 renamed or merged into another. */
export const PACKAGE_MOVES: Readonly<Record<string, string>> = {
  "@orpc/openapi-client": "@orpc/openapi",
  "@orpc/react-query": "@orpc/tanstack-query",
  "@orpc/vue-query": "@orpc/tanstack-query",
  "@orpc/solid-query": "@orpc/tanstack-query",
  "@orpc/svelte-query": "@orpc/tanstack-query",
  "@orpc/vue-colada": "@orpc/pinia-colada",
  "@orpc/otel": "@orpc/opentelemetry",
};

/** Packages the migrated code needs, by a file of the package that needs them. */
export interface NeededPackages {
  file: string;
  packages: readonly string[];
}

/**
 * Moves every `@orpc/*` dependency to `range` (renaming the moved packages)
 * and adds the packages the migrated code imports where a file's package
 * doesn't declare them yet. Call it in a step after the code moved.
 * Returns what it left for a person.
 */
export function migrateDependencies(range: string = DEFAULT_RANGE, needed: readonly NeededPackages[] = []): string[] {
  const manual: string[] = [];
  const deps = dependencies();
  for (const pkg of deps.packages({ all: true })) {
    const declared = pkg.declarations().filter((d) => d.name.startsWith("@orpc/"));
    for (const d of declared) {
      if (d.name === "@orpc/react" || d.name.startsWith("@orpc/experimental-")) {
        manual.push(`${pkg.manifest}: ${d.name} has no oRPC 2 package of that name; replace it by hand${d.name === "@orpc/react" ? " (@orpc/next)" : ""}`);
        continue;
      }
      const to = PACKAGE_MOVES[d.name];
      if (to) pkg.rename(d.name, to, { range });
      else pkg.bump(d.name, range);
    }
    if (declared.some((d) => d.name === "@orpc/zod")) {
      const zod = pkg.declaration("zod");
      const min = zod?.minVersion();
      if (min && Number(min.split(".")[0]) < 4) manual.push(`${pkg.manifest}: @orpc/zod reads Zod 4 in oRPC 2; this package declares zod ${zod!.range}`);
    }
  }
  for (const { file, packages } of needed) {
    const pkg = deps.packageOf(file, { all: true });
    if (!pkg) continue;
    for (const name of packages) {
      if (!pkg.uses(name) && !movedInto(pkg, name)) pkg.add(name, range);
    }
  }
  return manual;
}

/** Whether `pkg` declared a package that the rename above turned into `name`. */
function movedInto(pkg: { uses(name: string): boolean }, name: string): boolean {
  return Object.entries(PACKAGE_MOVES).some(([from, to]) => to === name && pkg.uses(from));
}
