const LEGACY = "@tanstack/start";

/**
 * Start 1.x changed its app structure twice inside the major:
 * - `vinxi` (to 1.120): `app.config.ts`, an `app/` directory, `createAPIFileRoute`.
 * - `vite-beta` (1.121 to 1.131): the Vite plugin, `src/`, `createServerFileRoute`.
 * - `v1` (1.132 on): server handlers in `createFileRoute`, `getRouter`, `start.ts`.
 */
export type Era = "vinxi" | "vite-beta" | "v1";

/** The API shapes the installed version expects, for codemods that write Start code. */
export interface StartApis {
  serverRoutes: "createAPIFileRoute" | "createServerFileRoute" | "server.handlers";
  /** The builder method a server function or middleware takes its validator with. */
  validator: "validator" | "inputValidator";
  /** What `createMiddleware()` makes without a `type`: function middleware to 1.131, request middleware from 1.132. */
  middlewareDefault: "function" | "request";
}

export function parseVersion(version: string): [number, number, number] {
  const [major, minor, patch] = version.split(/[.-]/).map((n) => Number(n));
  return [major ?? NaN, minor ?? 0, patch ?? 0];
}

export function eraOf(packageName: string, version: string): Era {
  if (packageName === LEGACY) return "vinxi";
  const [, minor] = parseVersion(version);
  if (minor < 121) return "vinxi";
  if (minor < 132) return "vite-beta";
  return "v1";
}

/**
 * The validator method is `@tanstack/start-client-core`'s: `.inputValidator()` from 1.132, and
 * `.validator()` again from 1.170.15 (`inputValidator` is gone at 1.170.37). The adapter pins its
 * own core, and their versions differ: `@tanstack/react-start` 1.170.0 ships core 1.170.39. So
 * `coreVersion`, the core the lockfile installs, decides when it is known; without it every
 * adapter from 1.170.0 on takes `.validator()`.
 */
export function apisOf(era: Era, version: string, coreVersion?: string | null): StartApis {
  const [, minor] = parseVersion(version);
  const serverRoutes = era === "vinxi" ? "createAPIFileRoute" : era === "vite-beta" ? "createServerFileRoute" : "server.handlers";
  const [, coreMinor, corePatch] = coreVersion ? parseVersion(coreVersion) : [NaN, NaN, NaN];
  const renamedBack = Number.isNaN(coreMinor) ? minor >= 170 : coreMinor > 170 || (coreMinor === 170 && corePatch >= 15);
  return {
    serverRoutes,
    validator: era === "v1" && !renamedBack ? "inputValidator" : "validator",
    middlewareDefault: era === "v1" ? "request" : "function",
  };
}

