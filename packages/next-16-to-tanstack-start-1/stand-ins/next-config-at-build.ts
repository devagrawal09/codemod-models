// next.config, as the built server uses it, fixed when the app builds. Written by the Next.js to TanStack Start
// codemod. Next.js runs headers(), redirects() and rewrites() at `next build` and bakes their results into its routes
// manifest; its standalone server never evaluates the config again. This plugin does the same for the migrated
// app: when the build (or the dev server) starts, it evaluates app.config's runtime options once, checks their
// rules as Next.js does, keeps their plain data, and serves it as the module `virtual:next-to-start/config`, which
// src/server.ts and the base-path middleware import. No config code runs in the built server, and a config
// function that throws or returns a rule Next.js would refuse fails the build, named.
//
// The module is server-only: the rules can carry values the config computed from server-side env (a rewrite's
// destination, a header's value). The browser's bundle never gets it; a client module that imports it fails the
// build, naming the importer. The client gets what it needs of the config (whether there's a basePath) from
// Vite's define, not from here.
import type { Plugin } from "vite";

import type { NextConfig } from "./next/request";

const ID = "virtual:next-to-start/config";
const RESOLVED = `\0${ID}`;
/** What the server reads from the config: plain options, and the three functions Next.js calls at build. */
const OPTIONS = ["basePath", "trailingSlash", "skipTrailingSlashRedirect"] as const;
const FUNCTIONS = ["headers", "redirects", "rewrites"] as const;
type Kind = "header" | "redirect" | "rewrite";

/** A value's type, for an error: `a RegExp`, `undefined`, `a bigint`. */
function typeOf(value: unknown): string {
  if (value === null) return "null";
  if (value === undefined) return "undefined";
  if (Array.isArray(value)) return "an array";
  if (typeof value === "object") return `a ${(value as object).constructor?.name ?? "null-prototype object"}`;
  return `a ${typeof value}`;
}

/** Next.js's allowed fields per rule (next/dist/lib/load-custom-routes, checkCustomRoutes). */
const FIELDS: Record<Kind, readonly string[]> = {
  header: ["source", "headers", "basePath", "locale", "has", "missing"],
  redirect: ["source", "destination", "basePath", "locale", "has", "missing", "statusCode", "permanent"],
  rewrite: ["source", "destination", "basePath", "locale", "has", "missing"],
};
const REDIRECT_STATUSES = [301, 302, 303, 307, 308];
const HAS_TYPES = ["header", "cookie", "query", "host"];

/**
 * One rule, checked as Next.js checks it and rebuilt from its allowed fields as plain data (a field that is
 * undefined is left out, as Next.js ignores it). Throws naming the field.
 */
function checkedRule(kind: Kind, rule: unknown): Record<string, unknown> {
  if (!rule || typeof rule !== "object" || Array.isArray(rule)) throw new Error(`it's ${typeof rule === "object" && rule ? "an array" : typeOf(rule)}, not an object`);
  const record = rule as Record<string, unknown>;
  const unknown = Object.keys(record).filter((key) => !FIELDS[kind].includes(key));
  if (unknown.length) throw new Error(`invalid field${unknown.length > 1 ? "s" : ""}: ${unknown.map((key) => `\`${key}\``).join(", ")}`);
  const field = (name: string, ok: (value: unknown) => boolean, expected: string, required = false) => {
    const value = record[name];
    if (value === undefined) {
      if (required) throw new Error(`\`${name}\` is missing (${expected})`);
      return;
    }
    if (!ok(value)) throw new Error(`\`${name}\` must be ${expected} (got ${typeOf(value)})`);
    out[name] = value;
  };
  const out: Record<string, unknown> = {};
  const string = (value: unknown) => typeof value === "string";
  field("source", (value) => string(value) && (value as string).startsWith("/"), "a string starting with /", true);
  if (kind !== "header") field("destination", (value) => string(value) && value !== "", "a non-empty string", true);
  if (kind === "rewrite" && !/^(?:\/|https:\/\/|http:\/\/)/.test(out["destination"] as string)) throw new Error("`destination` does not start with `/`, `http://`, or `https://`");
  field("basePath", (value) => value === false, "false");
  if (kind === "rewrite" && out["basePath"] === false && !/^https?:\/\//.test(out["destination"] as string))
    throw new Error("`basePath: false` rewrites outside the basePath, so `destination` must start with `http://` or `https://`");
  field("locale", (value) => value === false, "false");
  for (const name of ["has", "missing"]) {
    const list = record[name];
    if (list === undefined) continue;
    if (!Array.isArray(list)) throw new Error(`\`${name}\` must be an array (got ${typeOf(list)})`);
    out[name] = list.map((item, index) => {
      const at = `\`${name}[${index}]\``;
      if (!item || typeof item !== "object") throw new Error(`${at} must be an object (got ${typeOf(item)})`);
      const { type, key, value } = item as Record<string, unknown>;
      if (typeof type !== "string" || !HAS_TYPES.includes(type)) throw new Error(`${at}.type must be one of ${HAS_TYPES.join(", ")} (got ${typeof type === "string" ? JSON.stringify(type) : typeOf(type)})`);
      if (type !== "host" && typeof key !== "string") throw new Error(`${at}.key must be a string (got ${typeOf(key)})`);
      if (value !== undefined && typeof value !== "string") throw new Error(`${at}.value must be a string (got ${typeOf(value)})`);
      if (value === undefined && type === "host") throw new Error(`${at}.value is required for the host type`);
      return { type, ...(key === undefined ? {} : { key }), ...(value === undefined ? {} : { value }) };
    });
  }
  if (kind === "header") {
    const headers = record["headers"];
    if (!Array.isArray(headers)) throw new Error(`\`headers\` must be an array (got ${typeOf(headers)})`);
    if (!headers.length) throw new Error("`headers` can't be empty");
    out["headers"] = headers.map((header, index) => {
      const at = `\`headers[${index}]\``;
      if (!header || typeof header !== "object") throw new Error(`${at} must be an object (got ${typeOf(header)})`);
      const { key, value } = header as Record<string, unknown>;
      if (typeof key !== "string") throw new Error(`${at}.key must be a string (got ${typeOf(key)})`);
      if (typeof value !== "string") throw new Error(`${at}.value must be a string (got ${typeOf(value)})`);
      return { key, value };
    });
  }
  if (kind === "redirect") {
    // As Next.js: a statusCode wins over permanent, which is required (a boolean) only without one.
    field("statusCode", (value) => typeof value === "number" && REDIRECT_STATUSES.includes(value), `one of ${REDIRECT_STATUSES.join(", ")}`);
    if (out["statusCode"] === undefined) field("permanent", (value) => typeof value === "boolean", "true or false", true);
    else if (typeof record["permanent"] === "boolean") out["permanent"] = record["permanent"];
  }
  return out;
}

/** A list of rules, checked; errors name the function, the rule's index (and phase) and the field. */
function checkedList(name: string, kind: Kind, list: unknown, phase?: string): Record<string, unknown>[] {
  const where = `next.config's ${name}()${phase ? ` ${phase}` : ""}`;
  if (!Array.isArray(list)) throw new Error(`${where} must return an array (got ${typeOf(list)})`);
  return list.map((rule, index) => {
    try {
      return checkedRule(kind, rule);
    } catch (error) {
      throw new Error(`${where} rule ${index}: ${(error as Error).message}`);
    }
  });
}

/** A function's result as Next.js accepts it: rewrites() may also return { beforeFiles, afterFiles, fallback }. */
function checkedResult(name: (typeof FUNCTIONS)[number], result: unknown): unknown {
  if (name === "headers") return checkedList(name, "header", result);
  if (name === "redirects") return checkedList(name, "redirect", result);
  if (Array.isArray(result)) return checkedList(name, "rewrite", result);
  if (!result || typeof result !== "object") throw new Error(`next.config's rewrites() must return an array or { beforeFiles, afterFiles, fallback } (got ${typeOf(result)})`);
  const phases = result as Record<string, unknown>;
  const unknown = Object.keys(phases).filter((key) => !["beforeFiles", "afterFiles", "fallback"].includes(key));
  if (unknown.length) throw new Error(`next.config's rewrites() returned an object with invalid field${unknown.length > 1 ? "s" : ""}: ${unknown.map((key) => `\`${key}\``).join(", ")}`);
  const out: Record<string, unknown> = {};
  for (const phase of ["beforeFiles", "afterFiles", "fallback"]) if (phases[phase] !== undefined) out[phase] = checkedList(name, "rewrite", phases[phase], phase);
  return out;
}

/**
 * The config's runtime options as plain data: the three functions called on the config, as Next.js calls them
 * (`config.headers()`, so `this` is the config), their results checked as Next.js checks them.
 */
export async function bakeNextConfig(config: NextConfig): Promise<Record<string, unknown>> {
  const out: Record<string, unknown> = {};
  for (const key of OPTIONS) if (config[key] !== undefined) out[key] = config[key];
  for (const name of FUNCTIONS) {
    const fn: unknown = config[name];
    if (fn === undefined) continue;
    if (typeof fn !== "function") throw new Error(`next.config's ${name} isn't a function (Next.js calls it when the app builds)`);
    let result: unknown;
    try {
      result = await (fn as (this: NextConfig) => unknown).call(config);
    } catch (error) {
      throw new Error(`next.config's ${name}() failed when the app builds: ${error instanceof Error ? error.message : String(error)}`, { cause: error });
    }
    out[name] = checkedResult(name, result);
  }
  // Plain data, as Next.js's routes manifest holds it: every value is now a string, number, boolean, array or record.
  return JSON.parse(JSON.stringify(out)) as Record<string, unknown>;
}

/** What the app loses at build: rewrites() fallback rules, which the request pipeline doesn't apply yet. */
export function bakeWarnings(data: Record<string, unknown>): string[] {
  const rewrites = data["rewrites"] as { fallback?: { source: string; destination: string }[] } | undefined;
  const fallback = !Array.isArray(rewrites) ? (rewrites?.fallback ?? []) : [];
  return fallback.length
    ? [`next.config's rewrites() returned ${fallback.length} fallback rule${fallback.length > 1 ? "s" : ""}, which the migrated app doesn't apply yet (those URLs answer 404): ${fallback.map((rule) => `${rule.source} -> ${rule.destination}`).join(", ")}`]
    : [];
}

/** The module the server imports: the baked data, with the three functions returning it as Next.js's would. */
export function bakedModule(data: Record<string, unknown>): string {
  const functions = FUNCTIONS.filter((name) => name in data).map((name) => `${name}: async () => data[${JSON.stringify(name)}]`);
  return `const data = ${JSON.stringify(data)};\nexport default { ...data${functions.map((fn) => `, ${fn}`).join("")} };\n`;
}

/** Whether a plugin hook runs for the browser's bundle: Vite's environment (Vite 6+), else the ssr flag. */
function forClient(context: unknown, options: { ssr?: boolean } | undefined): { client: boolean; name: string } {
  const environment = (context as { environment?: { name?: string; config?: { consumer?: string } } }).environment;
  if (environment?.config?.consumer) return { client: environment.config.consumer === "client", name: environment.name ?? environment.config.consumer };
  return { client: !options?.ssr, name: options?.ssr ? "ssr" : "client" };
}

/** The error for a client module that imports the baked config. */
export function clientImportError(importer: string | undefined, environment: string): string {
  return `${ID} holds next.config's evaluated headers(), redirects() and rewrites(), which are server-only, but ${importer ?? "a module"} imports it in the browser's bundle (Vite's ${JSON.stringify(environment)} environment). Import it from server code only.`;
}

/** The Vite plugin: `load` is app.config's runtime module (`() => import("./app.config")`), evaluated once. */
export function nextConfigAtBuild(load: () => Promise<{ default: NextConfig }>): Plugin {
  let baked: Promise<Record<string, unknown>> | undefined;
  const data = () => (baked ??= load().then(({ default: config }) => bakeNextConfig(config)));
  let warned = false;
  return {
    name: "next-to-start:next-config-at-build",
    async buildStart() {
      const result = await data();
      if (!warned) for (const warning of bakeWarnings(result)) this.warn(warning);
      warned = true;
    },
    resolveId(id, importer, options) {
      if (id !== ID) return undefined;
      // The dependency optimizer's scan reads imports without building anything: nothing to bundle there.
      if ((options as { scan?: boolean } | undefined)?.scan) return { id: ID, external: true };
      const { client, name } = forClient(this, options);
      if (client) this.error(clientImportError(importer, name));
      return RESOLVED;
    },
    async load(id, options) {
      if (id !== RESOLVED) return undefined;
      const { client, name } = forClient(this, options);
      if (client) this.error(clientImportError(undefined, name));
      return bakedModule(await data());
    },
  };
}
