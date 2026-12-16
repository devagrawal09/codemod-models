import type { RouterAdapter } from "@codemod-models/tanstack-router-1";

/**
 * One UI library's build of TanStack Start, as data: its package, and the router adapter it is
 * built on. The core model knows no library; an adapter model
 * (one per library) hands it one of these.
 */
export interface StartAdapter {
  /** The library's name as the package spells it: `<name>` in `@tanstack/<name>-start`. */
  name: string;
  /** The package apps import Start's API from. */
  packageName: string;
  /** Names the package had before, which apps on an old version still declare. */
  earlierPackageNames: readonly string[];
  /** The router adapter this Start renders routes with. */
  router: RouterAdapter;
}

/** Every adapter is published as `@tanstack/<library>-start`; the first releases were `@tanstack/start`. */
const ADAPTER_PACKAGE = /^@tanstack\/(?:[a-z0-9]+-)?start$/;
const API_ENTRY = /\/(server|api)$/;

/** Whether a module specifier is a Start adapter's package, whichever library it is for. */
export function isStartPackage(specifier: string): boolean {
  return ADAPTER_PACKAGE.test(specifier);
}

/** Whether apps import Start's API from a module: an adapter's package, or its `server` or `api` entry. */
export function isStartModule(specifier: string): boolean {
  return isStartPackage(specifier.replace(API_ENTRY, ""));
}
