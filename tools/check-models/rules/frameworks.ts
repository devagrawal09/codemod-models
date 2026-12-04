/**
 * What belongs to each framework: the module specifiers its apps import, the
 * words that name it, and the frameworks it is built on. Pure data plus
 * matching; model-knows-only-itself reads it.
 *
 * A framework with no entry here (one a model's config names) owns its own
 * name as a specifier (`x`, `x/…`) and as a word.
 */

/** Specifier globs by framework (`*` stays inside one path part, `**` crosses them). */
export const SPECIFIERS: Readonly<Record<string, readonly string[]>> = {
  next: ["next", "next/**", "@next/**"],
  remix: ["remix", "@remix-run/**"],
  "react-router": ["react-router", "react-router/**", "react-router-dom", "react-router-dom/**", "@react-router/**"],
  "tanstack-router": ["@tanstack/*-router", "@tanstack/*-router/**", "@tanstack/router-*", "@tanstack/router-*/**"],
  "tanstack-start": ["@tanstack/*-start", "@tanstack/*-start/**", "@tanstack/start", "@tanstack/start-*", "@tanstack/start/**"],
  "tanstack-query": ["@tanstack/*-query", "@tanstack/*-query/**", "@tanstack/query-*", "react-query"],
  react: ["react", "react/**", "react-dom", "react-dom/**"],
  vue: ["vue", "vue/**", "@vue/**"],
  "vue-router": ["vue-router", "vue-router/**"],
  vuex: ["vuex", "vuex/**"],
  solid: ["solid-js", "solid-js/**"],
  "solid-router": ["@solidjs/router", "@solidjs/router/**"],
  nuqs: ["nuqs", "nuqs/**"],
  zod: ["zod", "zod/**"],
  zustand: ["zustand", "zustand/**"],
  express: ["express", "express/**"],
  hono: ["hono", "hono/**"],
  drizzle: ["drizzle-orm", "drizzle-orm/**", "drizzle-kit"],
  orpc: ["@orpc/**"],
  "better-auth": ["better-auth", "better-auth/**"],
  axum: ["axum", "axum::**"],
  pydantic: ["pydantic", "pydantic.**"],
  sqlalchemy: ["sqlalchemy", "sqlalchemy.**"],
};

/** Extra words that name a framework, besides its id's words (`tanstack-router` → tanstack, router). */
export const WORDS: Readonly<Record<string, readonly string[][]>> = {
  next: [["nextjs"]],
  solid: [["solidjs"]],
  vue: [["vuejs"]],
};

/**
 * The package each framework's apps install, with its required dependencies
 * and peers: npm registry, latest versions, read 2026-12-04. Optional peers
 * are left out: they are integrations (nuqs's adapters, better-auth's
 * clients), and cross-framework knowledge belongs in workflows.
 * `builtOnFromSubject` turns these into frameworks.
 */
export const SUBJECT_PACKAGES: Readonly<Record<string, { package: string; requires: readonly string[] }>> = {
  next: { package: "next@16.5.0", requires: ["@next/env", "react", "react-dom"] },
  remix: { package: "@remix-run/react@2.17.5", requires: ["react-router", "react-router-dom", "@remix-run/router", "@remix-run/server-runtime", "react", "react-dom"] },
  "react-router": { package: "react-router@8.5.3", requires: ["react"] },
  "tanstack-router": { package: "@tanstack/react-router@1.170.46", requires: ["@tanstack/history", "@tanstack/react-store", "@tanstack/router-core", "react", "react-dom"] },
  "tanstack-start": {
    package: "@tanstack/react-start@1.170.0",
    requires: ["@tanstack/react-router", "@tanstack/router-utils", "@tanstack/start-client-core", "@tanstack/start-plugin-core", "@tanstack/start-server-core", "react", "react-dom"],
  },
  "tanstack-query": { package: "@tanstack/react-query@5.108.4", requires: ["@tanstack/query-core", "react"] },
  nuqs: { package: "nuqs@2.10.3", requires: ["react"] },
  zustand: { package: "zustand@5.1.0", requires: [] },
  "vue-router": { package: "vue-router@5.6.1", requires: ["vue"] },
  vuex: { package: "vuex@4.1.0", requires: ["vue"] },
  "solid-router": { package: "@solidjs/router@2.0.1", requires: ["solid-js", "@solidjs/web"] },
  "better-auth": { package: "better-auth@1.7.29", requires: ["zod"] },
  drizzle: { package: "drizzle-orm@0.45.4", requires: [] },
  orpc: { package: "@orpc/server@1.17.3", requires: [] },
  hono: { package: "hono@4.13.23", requires: [] },
  express: { package: "express@5.3.0", requires: [] },
  zod: { package: "zod@4.6.7", requires: [] },
  vue: { package: "vue@3.5.47", requires: [] },
  react: { package: "react@19.3.1", requires: [] },
  solid: { package: "solid-js@2.0.4", requires: [] },
};

/**
 * The frameworks a framework is built on: those its subject package requires
 * (`SUBJECT_PACKAGES`), and those of `extra` specifiers (a model's own
 * package.json dependencies and peers on real packages). Its own framework
 * is left out.
 */
export function builtOnFromSubject(framework: string, extra: readonly string[] = []): string[] {
  const specifiers = [...(SUBJECT_PACKAGES[framework]?.requires ?? []), ...extra];
  const known = Object.keys(SPECIFIERS);
  const out = new Set<string>();
  for (const s of specifiers) {
    const fw = frameworkOfSpecifier(s, known);
    if (fw && fw !== framework) out.add(fw);
  }
  return [...out].sort();
}

/** Framework words that are also plain English: a name holding only one of these is weak evidence. */
export const AMBIGUOUS_WORDS: ReadonlySet<string> = new Set(["next", "express", "solid", "remix", "start", "query"]);

/** Words of a name: camelCase, PascalCase, snake, kebab and path parts, lower-cased. */
export function words(name: string): string[] {
  return name
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
    .map((w) => w.toLowerCase());
}

/** The word sequences that name a framework. */
export function frameworkWords(framework: string, aliases: readonly string[] = []): string[][] {
  return [words(framework), ...(WORDS[framework] ?? []), ...aliases.map(words)].filter((w) => w.length > 0);
}

/** Where `seq` occurs in `ws` as a run, or -1. */
function indexOfRun(ws: readonly string[], seq: readonly string[]): number {
  for (let i = 0; i + seq.length <= ws.length; i++) if (seq.every((s, j) => ws[i + j] === s)) return i;
  return -1;
}

/**
 * The other framework a name's words name, or null. A run that is also one
 * of the own framework's word runs does not count (`tanstackRouter` in the
 * tanstack-router model names itself, not `router`).
 */
export function namesFramework(name: string, others: readonly string[], own: readonly string[][]): { framework: string; ambiguous: boolean } | null {
  const ws = words(name);
  const covered = new Set<number>();
  for (const seq of own) {
    const at = indexOfRun(ws, seq);
    if (at >= 0) for (let j = 0; j < seq.length; j++) covered.add(at + j);
  }
  for (const other of others) {
    for (const seq of frameworkWords(other)) {
      const at = indexOfRun(ws, seq);
      if (at >= 0 && !seq.every((_, j) => covered.has(at + j))) return { framework: other, ambiguous: seq.length === 1 && AMBIGUOUS_WORDS.has(seq[0]!) };
    }
  }
  return null;
}

/** A specifier glob as a regular expression; `.` and `::` separators count as `/`. */
function specifierRegExp(glob: string): RegExp {
  let out = "";
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i]!;
    if (c === "*" && glob[i + 1] === "*") {
      out += ".*";
      i++;
    } else if (c === "*") out += "[^/]*";
    else out += c.replace(/[.+^${}()|[\]\\]/g, "\\$&");
  }
  return new RegExp(`^${out}$`);
}

/** Specifier globs of a framework: `extra` (a library's `modules`), else its entry, else its own name. */
export function specifiersOf(framework: string, extra?: Readonly<Record<string, readonly string[]>>): readonly string[] {
  if (extra?.[framework]?.length) return extra[framework]!;
  return SPECIFIERS[framework] ?? [framework, `${framework}/**`];
}

/** Which of `frameworks` a module specifier belongs to, or null. */
export function frameworkOfSpecifier(specifier: string, frameworks: readonly string[], extra?: Readonly<Record<string, readonly string[]>>): string | null {
  for (const fw of frameworks) if (specifiersOf(fw, extra).some((g) => specifierRegExp(g).test(specifier))) return fw;
  return null;
}

/**
 * Module specifiers a string holds: the whole string when it looks like one
 * (no spaces), and those inside code it embeds (`from "x"`, `import("x")`,
 * `require("x")`, `import "x"`).
 */
export function specifiersIn(text: string): string[] {
  const out: string[] = [];
  const whole = text.trim();
  if (whole && !/\s/.test(whole) && /^[@\w]/.test(whole)) out.push(whole);
  for (const m of text.matchAll(/(?:\bfrom\s*|\bimport\s*\(\s*|\brequire\s*\(\s*|\bimport\s+)["'`]([^"'`\s]+)["'`]/g)) out.push(m[1]!);
  return [...new Set(out)];
}
