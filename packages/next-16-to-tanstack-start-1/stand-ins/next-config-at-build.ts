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
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import type { Plugin } from "vite";

import type { NextConfig } from "./next/request";

const ID = "virtual:next-to-start/config";
const RESOLVED = `\0${ID}`;
/** What the server reads from the config: plain options, and the three functions Next.js calls at build. */
const OPTIONS = ["basePath", "trailingSlash", "skipTrailingSlashRedirect"] as const;
const FUNCTIONS = ["headers", "redirects", "rewrites"] as const;
/** The order Next.js's loadCustomRoutes calls them in: Promise.all([loadHeaders, loadRewrites, loadRedirects]). */
const CALL_ORDER = ["headers", "rewrites", "redirects"] as const;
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
    // As Next.js: a statusCode wins over permanent, which is required (a boolean) only without one. A falsy one
    // (0, null, "") is no statusCode: Next.js ignores it, and its getRedirectStatus falls back to permanent.
    if (record["statusCode"]) field("statusCode", (value) => typeof value === "number" && REDIRECT_STATUSES.includes(value), `one of ${REDIRECT_STATUSES.join(", ")}`);
    if (out["statusCode"] === undefined) field("permanent", (value) => typeof value === "boolean", "true or false", true);
    else if (typeof record["permanent"] === "boolean") out["permanent"] = record["permanent"];
  }
  checkPatterns(out);
  return out;
}

// path-to-regexp 6.3.0's parse and tokensToRegexp (MIT, © Blake Embrey), as Next.js vendors it in
// next/dist/compiled/path-to-regexp, with Next.js's tryToParsePath around them: the pattern checks its
// checkCustomRoutes makes of a rule's source and destination, so a pattern Next.js refuses fails this build too.
/*
The MIT License (MIT)

Copyright (c) 2014 Blake Embrey (hello@blakeembrey.com)
Copyright (c) 2025 Vercel, Inc.

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
*/
type PathToken = string | { name: string | number; prefix: string; suffix: string; pattern: string; modifier: string };
type LexToken = { type: "MODIFIER" | "ESCAPED_CHAR" | "OPEN" | "CLOSE" | "NAME" | "PATTERN" | "CHAR" | "END"; index: number; value: string };

function lexer(str: string): LexToken[] {
  const tokens: LexToken[] = [];
  let i = 0;
  while (i < str.length) {
    const char = str.charAt(i);
    if (char === "*" || char === "+" || char === "?") {
      tokens.push({ type: "MODIFIER", index: i, value: str.charAt(i++) });
      continue;
    }
    if (char === "\\") {
      tokens.push({ type: "ESCAPED_CHAR", index: i++, value: str.charAt(i++) });
      continue;
    }
    if (char === "{" || char === "}") {
      tokens.push({ type: char === "{" ? "OPEN" : "CLOSE", index: i, value: str.charAt(i++) });
      continue;
    }
    if (char === ":") {
      let name = "";
      let j = i + 1;
      while (j < str.length && /[0-9A-Za-z_]/.test(str.charAt(j))) name += str.charAt(j++);
      if (!name) throw new TypeError(`Missing parameter name at ${i}`);
      tokens.push({ type: "NAME", index: i, value: name });
      i = j;
      continue;
    }
    if (char === "(") {
      let count = 1;
      let pattern = "";
      let j = i + 1;
      if (str[j] === "?") throw new TypeError(`Pattern cannot start with "?" at ${j}`);
      while (j < str.length) {
        if (str[j] === "\\") {
          pattern += str.charAt(j++) + str.charAt(j++);
          continue;
        }
        if (str[j] === ")") {
          count--;
          if (count === 0) {
            j++;
            break;
          }
        } else if (str[j] === "(") {
          count++;
          if (str[j + 1] !== "?") throw new TypeError(`Capturing groups are not allowed at ${j}`);
        }
        pattern += str.charAt(j++);
      }
      if (count) throw new TypeError(`Unbalanced pattern at ${i}`);
      if (!pattern) throw new TypeError(`Missing pattern at ${i}`);
      tokens.push({ type: "PATTERN", index: i, value: pattern });
      i = j;
      continue;
    }
    tokens.push({ type: "CHAR", index: i, value: str.charAt(i++) });
  }
  tokens.push({ type: "END", index: i, value: "" });
  return tokens;
}

const escapeString = (value: string) => value.replace(/([.+*?=^!:${}()[\]|/\\])/g, "\\$1");
const DELIMITER = "/#?";

function parsePath(str: string): PathToken[] {
  const tokens = lexer(str);
  const result: PathToken[] = [];
  let key = 0;
  let i = 0;
  let path = "";
  const tryConsume = (type: LexToken["type"]) => (tokens[i]?.type === type ? tokens[i++]?.value : undefined);
  const mustConsume = (type: LexToken["type"]) => {
    const value = tryConsume(type);
    if (value !== undefined) return value;
    const next = tokens[i];
    throw new TypeError(`Unexpected ${next?.type} at ${next?.index}, expected ${type}`);
  };
  const consumeText = () => {
    let text = "";
    let value: string | undefined;
    while ((value = tryConsume("CHAR") || tryConsume("ESCAPED_CHAR"))) text += value;
    return text;
  };
  const isSafe = (value: string) => [...DELIMITER].some((char) => value.includes(char));
  const safePattern = (prefix: string) => {
    const prev = result[result.length - 1];
    const prevText = prefix || (prev && typeof prev === "string" ? prev : "");
    if (prev && !prevText) throw new TypeError(`Must have text between two parameters, missing text after "${(prev as { name: string | number }).name}"`);
    if (!prevText || isSafe(prevText)) return `[^${escapeString(DELIMITER)}]+?`;
    return `(?:(?!${escapeString(prevText)})[^${escapeString(DELIMITER)}])+?`;
  };
  while (i < tokens.length) {
    const char = tryConsume("CHAR");
    const name = tryConsume("NAME");
    const pattern = tryConsume("PATTERN");
    if (name || pattern) {
      let prefix = char || "";
      if (!"./".includes(prefix)) {
        path += prefix;
        prefix = "";
      }
      if (path) {
        result.push(path);
        path = "";
      }
      result.push({ name: name || key++, prefix, suffix: "", pattern: pattern || safePattern(prefix), modifier: tryConsume("MODIFIER") || "" });
      continue;
    }
    const value = char || tryConsume("ESCAPED_CHAR");
    if (value) {
      path += value;
      continue;
    }
    if (path) {
      result.push(path);
      path = "";
    }
    if (tryConsume("OPEN")) {
      const prefix = consumeText();
      const name = tryConsume("NAME") || "";
      const pattern = tryConsume("PATTERN") || "";
      const suffix = consumeText();
      mustConsume("CLOSE");
      result.push({ name: name || (pattern ? key++ : ""), pattern: name && !pattern ? safePattern(prefix) : pattern, prefix, suffix, modifier: tryConsume("MODIFIER") || "" });
      continue;
    }
    mustConsume("END");
  }
  return result;
}

/** tokensToRegexp with its defaults (start, end, not strict): the RegExp compiles, or the pattern is refused. */
function tokensToRegexp(tokens: PathToken[]): RegExp {
  let route = "^";
  for (const token of tokens) {
    if (typeof token === "string") {
      route += escapeString(token);
      continue;
    }
    const prefix = escapeString(token.prefix);
    const suffix = escapeString(token.suffix);
    if (!token.pattern) route += `(?:${prefix}${suffix})${token.modifier}`;
    else if (prefix || suffix) {
      if (token.modifier === "+" || token.modifier === "*")
        route += `(?:${prefix}((?:${token.pattern})(?:${suffix}${prefix}(?:${token.pattern}))*)${suffix})${token.modifier === "*" ? "?" : ""}`;
      else route += `(?:${prefix}(${token.pattern})${suffix})${token.modifier}`;
    } else {
      if (token.modifier === "+" || token.modifier === "*") throw new TypeError(`Can not repeat "${token.name}" without a prefix and suffix`);
      route += `(${token.pattern})${token.modifier}`;
    }
  }
  route += `[${escapeString(DELIMITER)}]?$`;
  return new RegExp(route, "i");
}

/** Next.js's tryToParsePath, with its safeTokensToRegexp: a repeated parameter with no prefix gets "/" on retry. */
function tryToParsePath(route: string, handleUrl = false): { tokens?: PathToken[]; regexStr?: string; error?: Error } {
  try {
    let path = route;
    if (handleUrl) {
      const parsed = new URL(route, "http://n");
      path = `${parsed.pathname}${parsed.hash || ""}`;
    }
    const tokens = parsePath(path);
    let regex: RegExp;
    try {
      regex = tokensToRegexp(tokens);
    } catch (error) {
      if (!(error instanceof Error)) throw error;
      regex = tokensToRegexp(tokens.map((token) => (typeof token === "object" && (token.modifier === "*" || token.modifier === "+") && token.prefix === "" && token.suffix === "" ? { ...token, prefix: "/" } : token)));
    }
    return { tokens, regexStr: regex.source };
  } catch (error) {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }
}

/** checkCustomRoutes's pattern checks: the source parses; a destination uses only named parts the source or has give. */
function checkPatterns(rule: Record<string, unknown>): void {
  const parsed = tryToParsePath(rule["source"] as string);
  if (parsed.error) throw new Error(`\`source\` parse failed (${parsed.error.message})`);
  if (parsed.regexStr && parsed.regexStr.length > 4096) throw new Error("`source` exceeds max built length of 4096");
  const sourceTokens = parsed.tokens ?? [];
  const hasSegments = new Set<string>();
  for (const item of (rule["has"] as { type: string; key?: string; value?: string }[] | undefined) ?? []) {
    if (!item.value && item.key) hasSegments.add(item.key);
    if (item.value) {
      for (const match of item.value.matchAll(/\(\?<([a-zA-Z][a-zA-Z0-9]*)>/g)) if (match[1]) hasSegments.add(match[1]);
      if (item.type === "host") hasSegments.add("host");
    }
  }
  const destination = rule["destination"];
  if (typeof destination !== "string" || !destination.startsWith("/")) return;
  const unnamed = sourceTokens.flatMap((token) => (typeof token === "object" && typeof token.name === "number" && new RegExp(`:${token.name}(?!\\d)`).test(destination) ? [`:${token.name}`] : []));
  if (unnamed.length) throw new Error(`\`destination\` has unnamed params ${unnamed.join(", ")}`);
  const target = tryToParsePath(destination, true);
  if (target.regexStr && target.regexStr.length > 4096) throw new Error("`destination` exceeds max built length of 4096");
  if (target.error) throw new Error(`\`destination\` parse failed (${target.error.message})`);
  // As Next.js: a source's names, filter(Boolean)'d.
  const sourceNames = new Set(sourceTokens.flatMap((token) => (typeof token === "object" && token.name ? [token.name] : [])));
  const missing = [...new Set((target.tokens ?? []).flatMap((token) => (typeof token === "object" && !sourceNames.has(token.name) && !hasSegments.has(token.name as string) ? [String(token.name)] : [])))];
  if (missing.length) throw new Error(`\`destination\` has segments not in \`source\` or \`has\` (${missing.join(", ")})`);
}

/** A list of rules, checked; errors name the function, the rule's index (and phase) and the field. */
function checkedList(name: string, kind: Kind, list: unknown, basePath: string, phase?: string): Record<string, unknown>[] {
  const where = `next.config's ${name}()${phase ? ` ${phase}` : ""}`;
  if (!Array.isArray(list)) throw new Error(`${where} must return an array (got ${typeOf(list)})`);
  return list.map((rule, index) => {
    try {
      const checked = checkedRule(kind, rule);
      // Next.js checks each rule again once it has put basePath in front (processRoutes): a pattern can only
      // grow past the limit there.
      if (basePath && checked["basePath"] !== false) {
        const source = checked["source"] as string;
        const destination = checked["destination"] as string | undefined;
        try {
          checkPatterns({
            ...checked,
            source: `${basePath}${source === "/" ? "" : source}`,
            ...(destination?.startsWith("/") ? { destination: `${basePath}${destination === "/" ? "" : destination}` } : {}),
          });
        } catch (error) {
          throw new Error(`${(error as Error).message}, with basePath ${JSON.stringify(basePath)} in front`, { cause: error });
        }
      }
      return checked;
    } catch (error) {
      throw new Error(`${where} rule ${index}: ${(error as Error).message}`, { cause: error });
    }
  });
}

/** A function's result as Next.js accepts it: rewrites() may also return { beforeFiles, afterFiles, fallback }. */
function checkedResult(name: (typeof FUNCTIONS)[number], result: unknown, basePath: string): unknown {
  if (name === "headers") return checkedList(name, "header", result, basePath);
  if (name === "redirects") return checkedList(name, "redirect", result, basePath);
  if (Array.isArray(result)) return checkedList(name, "rewrite", result, basePath);
  if (!result || typeof result !== "object") throw new Error(`next.config's rewrites() must return an array or { beforeFiles, afterFiles, fallback } (got ${typeOf(result)})`);
  const phases = result as Record<string, unknown>;
  const unknown = Object.keys(phases).filter((key) => !["beforeFiles", "afterFiles", "fallback"].includes(key));
  if (unknown.length) throw new Error(`next.config's rewrites() returned an object with invalid field${unknown.length > 1 ? "s" : ""}: ${unknown.map((key) => `\`${key}\``).join(", ")}`);
  // As Next.js (`rewrites.beforeFiles || []`): a phase that's null, undefined, false or otherwise falsy is empty.
  const out: Record<string, unknown> = {};
  for (const phase of ["beforeFiles", "afterFiles", "fallback"]) if (phases[phase]) out[phase] = checkedList(name, "rewrite", phases[phase], basePath, phase);
  return out;
}

/**
 * The config's runtime options as plain data, as Next.js's loadCustomRoutes gets them: the three functions called on
 * the config (`config.headers()`, so `this` is the config), in its order (headers, rewrites, redirects), all
 * started before any is awaited (one may wait on another), and the first to reject fails the build at once, named,
 * as its Promise.all does. A property that isn't a function is no such function (`typeof config.headers !==
 * "function"` there). Then each result is checked as Next.js checks it; every rule that fails is named.
 */
/**
 * Every header name and written value the headers() rules give, as a response can carry them (a name is RFC 9110's
 * token; a value is what Node.js sends: tab, visible ASCII, Latin-1); one that can't fails the build, naming the rule
 * and the key, never the value. A key with a param in it isn't sent at all (request.ts), so isn't checked; a value's
 * params are checked when they're filled (request.ts's HeaderRuleError fails that request).
 */
export function headerRuleProblems(rules: unknown): string[] {
  if (!Array.isArray(rules)) return [];
  const problems: string[] = [];
  for (const rule of rules as { source?: unknown; headers?: { key?: unknown; value?: unknown }[] }[])
    for (const { key, value } of Array.isArray(rule.headers) ? rule.headers : []) {
      if (typeof key !== "string" || typeof value !== "string") continue;
      // A key with a param in it, named or numeric (`x-:name`, `x-:0`): never sent (request.ts warns), so not checked.
      if (/:\w/.test(key)) continue;
      const name = /^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/.test(key);
      const written = !/[^\t\x20-\x7e\x80-\xff]/.test(value);
      if (!name || !written)
        problems.push(`next.config's headers(): the rule for ${JSON.stringify(rule.source)} has a header ${name ? `"${key}" whose value` : "whose name"} no response can carry`);
    }
  return problems;
}

export async function bakeNextConfig(config: NextConfig): Promise<Record<string, unknown>> {
  const out: Record<string, unknown> = {};
  for (const key of OPTIONS) if (config[key] !== undefined) out[key] = config[key];
  const present = CALL_ORDER.filter((name) => typeof config[name] === "function");
  const results = await Promise.all(
    present.map(async (name) => {
      try {
        return await (config[name] as (this: NextConfig) => unknown).call(config);
      } catch (error) {
        throw new Error(`next.config's ${name}() failed when the app builds: ${error instanceof Error ? error.message : String(error)}`, { cause: error });
      }
    }),
  );
  const failures: { message: string; cause: unknown }[] = [];
  const basePath = typeof config.basePath === "string" ? config.basePath : "";
  present.forEach((name, index) => {
    const result = results[index];
    try {
      out[name] = checkedResult(name, result, basePath);
      if (name === "headers") for (const problem of headerRuleProblems(out[name])) failures.push({ message: problem, cause: undefined });
    } catch (error) {
      failures.push({ message: (error as Error).message, cause: error });
    }
  });
  if (failures.length) throw new Error(failures.map((failure) => failure.message).join("\n"), { cause: failures[0]?.cause });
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
  // headerRules: the rules themselves, in hand when the server's plugins are set up and synchronously when a static
  // server writes a file's head (static-headers.ts); none means those plugins do nothing.
  return `const data = ${JSON.stringify(data)};\nexport const headerRules = data.headers ?? [];\nexport default { ...data${functions.map((fn) => `, ${fn}`).join("")} };\n`;
}

/** Whether a plugin hook runs for the browser's bundle: Vite's environment (Vite 6+), else the ssr flag. */
function forClient(context: unknown, options: { ssr?: boolean | undefined } | undefined): { client: boolean; name: string } {
  const environment = (context as { environment?: { name?: string; config?: { consumer?: string } } }).environment;
  if (environment?.config?.consumer) return { client: environment.config.consumer === "client", name: environment.name ?? environment.config.consumer };
  return { client: !options?.ssr, name: options?.ssr ? "ssr" : "client" };
}

/** The error for a client module that imports the baked config. */
export function clientImportError(importer: string | undefined, environment: string): string {
  return `${ID} holds next.config's evaluated headers(), redirects() and rewrites(), which are server-only, but ${importer ?? "a module"} imports it in the browser's bundle (Vite's ${JSON.stringify(environment)} environment). Import it from server code only.`;
}

/**
 * Nitro's static handler, the module itself (its runtime/internal/static, which Nitro registers by identity as a
 * global middleware when serveStatic is on): static-handler.ts finds that function in the server's middleware and
 * wraps it in place, for Range parity and for next.config headers(). Not one of nitro's package exports, so resolved
 * here from the app's nitro install; a build without the file fails, naming it.
 */
export const NITRO_STATIC_ID = "virtual:next-to-start/nitro-static";
/** The Nitro the migration pins, and its static handler's source: a tripwire, not the check (that's identity). */
export const NITRO_STATIC_PIN = { version: "3.0.261103-rc", sha256: "6c128a45209b01a6a8d86b3b48d493b363ed950626312694dc26aa2e3f053a1a" };

/** Where the app's nitro keeps its static handler, and whether it's the pinned one (a warning when it isn't). */
export function nitroStaticHandler(root: string): { file: string; warning?: string } {
  const pkg = createRequire(join(root, "package.json")).resolve("nitro/package.json");
  const file = join(dirname(pkg), "dist/runtime/internal/static.mjs");
  const version = (JSON.parse(readFileSync(pkg, "utf8")) as { version?: string }).version;
  const sha256 = createHash("sha256").update(readFileSync(file)).digest("hex");
  if (version === NITRO_STATIC_PIN.version && sha256 === NITRO_STATIC_PIN.sha256) return { file };
  return { file, warning: `nitro ${version ?? "?"} isn't the ${NITRO_STATIC_PIN.version} the migration was checked against (its static handler, ${file}, has changed): public-file Range answers and next.config headers() on public files still rely on that handler's success and fallthrough results being as before` };
}

/** The Vite plugin: `load` is app.config's runtime module (`() => import("./app.config")`), evaluated once. */
export function nextConfigAtBuild(load: () => Promise<{ default: NextConfig }>): Plugin {
  let baked: Promise<Record<string, unknown>> | undefined;
  const data = () => (baked ??= load().then(({ default: config }) => bakeNextConfig(config)));
  let warned = false;
  let root = process.cwd();
  let staticWarned = false;
  return {
    name: "next-to-start:next-config-at-build",
    configResolved(config) {
      root = config.root;
    },
    // The baked config as the server's module gives it, for the dev server's own plugins (static-headers-dev.ts):
    // the same evaluation, not a second one.
    api: {
      config: async (): Promise<NextConfig> => {
        const baked = await data();
        return { ...baked, headers: async () => (baked["headers"] as NonNullable<Awaited<ReturnType<NonNullable<NextConfig["headers"]>>>> | undefined) ?? [] };
      },
    },
    async buildStart() {
      const result = await data();
      if (!warned) for (const warning of bakeWarnings(result)) this.warn(warning);
      warned = true;
    },
    resolveId(id, importer, options) {
      if (id === NITRO_STATIC_ID) {
        // Always looked up: public-file Range answers and next.config headers() both wrap Nitro's own handler.
        let found: ReturnType<typeof nitroStaticHandler>;
        try {
          found = nitroStaticHandler(root);
        } catch (error) {
          return this.error(`public-file Range answers and next.config headers() need Nitro's static handler (nitro/dist/runtime/internal/static.mjs), which wasn't found: ${String(error)}`);
        }
        if (found.warning && !staticWarned) this.warn(found.warning);
        staticWarned = true;
        return found.file;
      }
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
