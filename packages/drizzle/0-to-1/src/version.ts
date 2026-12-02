import { dependencies } from "codemod/deps";

/** Whether the nearest package.json declaring drizzle-orm at or above `file` declares a 0.x range (installed version first). */
export function declaresDrizzle0(file: string): boolean {
  const deps = dependencies();
  const declaration = deps.packageOf(file, { all: true })?.declaration("drizzle-orm");
  if (!declaration) return false;
  let version: string | null = null;
  try {
    const installed = declaration.installed()?.version ?? null;
    version = installed && declaration.accepts(installed) !== false ? installed : null;
  } catch {
    version = null;
  }
  version ??= declaration.minVersion();
  return version !== null && version.split(".")[0] === "0";
}
