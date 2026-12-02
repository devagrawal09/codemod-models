import { dependencies } from "codemod/deps";
import type { SgNode } from "codemod/ast-grep";
import { fileOf } from "./bindings.ts";

/**
 * Which router API a file is written for. `1` is the component API of Solid 1
 * (`<Router>`, `<Route>`, `<A>`), shipped as 0.10–0.15 and 1.x. `2` is the
 * `createRouter` API of Solid 2.
 */
export type Major = 1 | 2;

/**
 * The router API `node`'s file is written for, from the version the lockfile
 * installs for the nearest package.json that declares `@solidjs/router`, else
 * the lowest version its range accepts.
 *
 * @throws when no package.json declares @solidjs/router, or for a version
 * before 0.10 (the older `<Routes>` API) or after 2.x.
 */
export function detectMajor(node: SgNode): Major {
  const file = fileOf(node);
  const deps = dependencies();
  const pkg = deps.packageOf(file, { all: true });
  const declaration = pkg?.declaration("@solidjs/router") ?? deps.declarations("@solidjs/router")[0];
  if (!declaration) {
    throw new Error(
      `${file}: no package.json declares @solidjs/router, so its version is unknown; pass solidRouter({ version: 1 }) or solidRouter({ version: 2 })`,
    );
  }
  let version: string | null = null;
  try {
    version = declaration.installed()?.version ?? null;
  } catch {
    version = null;
  }
  version ??= declaration.minVersion();
  const [major, minor] = (version ?? "").split(".").map(Number);
  if (major === 2) return 2;
  if (major === 1 || (major === 0 && minor! >= 10)) return 1;
  throw new Error(
    `${declaration.package.manifest}: @solidjs/router ${declaration.range} is neither the component API (0.10 to 1.x) nor 2.x; pass solidRouter({ version }) to read it as one`,
  );
}
