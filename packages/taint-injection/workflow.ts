import { axios } from "@codemod-models/axios-1";
import { betterSqlite3 } from "@codemod-models/better-sqlite3-13";
import { crossSpawn as crossSpawn7 } from "@codemod-models/cross-spawn-7";
import { crossSpawn as crossSpawn8 } from "@codemod-models/cross-spawn-8";
import { execa } from "@codemod-models/execa-10";
import { fastGlob } from "@codemod-models/fast-glob-3";
import { filenamify } from "@codemod-models/filenamify-7";
import { fsExtra } from "@codemod-models/fs-extra-11";
import { glob } from "@codemod-models/glob-15";
import { ip } from "@codemod-models/ip-2";
import { ipaddrJs } from "@codemod-models/ipaddr-js-2";
import { isPathInside } from "@codemod-models/is-path-inside-4";
import { knex } from "@codemod-models/knex-3";
import { mkdirp } from "@codemod-models/mkdirp-3";
import { mysql } from "@codemod-models/mysql-2";
import { mysql2 } from "@codemod-models/mysql2-3";
import { nodeFetch } from "@codemod-models/node-fetch-3";
import { open } from "@codemod-models/open-11";
import { pg } from "@codemod-models/pg-8";
import { postgres } from "@codemod-models/postgres-4";
import { prismaClient } from "@codemod-models/prisma-client-7";
import { rimraf } from "@codemod-models/rimraf-6";
import { sanitizeFilename } from "@codemod-models/sanitize-filename-1";
import { sequelize } from "@codemod-models/sequelize-6";
import { shellEscape } from "@codemod-models/shell-escape-0.2";
import { shellQuote } from "@codemod-models/shell-quote-1";
import { shelljs } from "@codemod-models/shelljs-0.10";
import { shlex } from "@codemod-models/shlex-3";
import { simpleGit } from "@codemod-models/simple-git-4";
import { superagent } from "@codemod-models/superagent-10";
import { typeorm } from "@codemod-models/typeorm-1";
import { undici } from "@codemod-models/undici-8";
import { validator } from "@codemod-models/validator-13";
import { ws } from "@codemod-models/ws-8";
import { parse } from "codemod/ast-grep";
import { files } from "codemod/files";
import { forEachFile, step } from "codemod/workflow";
import { ecmascript } from "@codemod-models/ecmascript-2025";
import { express as express4 } from "@codemod-models/express-4";
import { express as express5 } from "@codemod-models/express-5";
import { hono } from "@codemod-models/hono-4";
import { next } from "@codemod-models/next-16";
import { node } from "@codemod-models/node-24";
import { securityFacts, type Manifest, type AuditOutput, type FileCoverage, type Finding, type FrameworkSecurity, type JsLanguage, type LibrarySecurity } from "@codemod-models/security-facts-1";
import { taint, type Flow } from "@codemod-models/taint-1";
import { webPlatform } from "@codemod-models/web-platform-1";
import { drizzle as drizzle0 } from "@codemod-models/drizzle-0";
import { drizzle as drizzle1 } from "@codemod-models/drizzle-1";

type Params = { name?: string; unit?: string; rules?: string; include?: string | string[] };

/** The sink kinds this audit reports, and the rule each is reported under. */
const KINDS = ["sql", "command", "path", "url"] as const;

/** What one file gives the audit. */
type FileResult = { flows: Flow[]; coverage: FileCoverage };

const EXTENSIONS: Record<string, string> = { py: "Python", go: "Go", java: "Java", kt: "Kotlin", rb: "Ruby", php: "PHP", cs: "C#", rs: "Rust", swift: "Swift", scala: "Scala", vue: "Vue", svelte: "Svelte" };
const SCRIPT = /\.(ts|mts|cts|tsx|js|mjs|cjs|jsx)$/;
const IGNORED = /(^|\/)(node_modules|\.git|dist|build|out|\.next|\.turbo|vendor|coverage|\.venv|venv|target)\//;

/**
 * Injection audit: untrusted request input that reaches a SQL, command, file-path or
 * outbound-URL sink without a sanitizer. Read-only: the result is the workflow's output.
 *
 * ```sh
 * codemod workflow run -w workflow.ts --target <repo> --dry-run --no-interactive --format jsonl \
 *   --param name=<repo name>
 * ```
 *
 * Verdicts: `tainted` (reported), `needs_review` (reported: a check or an opaque call is on the
 * path), `sanitized` (cleared, with the reason), `unknown` (a value the analysis cannot follow).
 * No network, no AI, nothing written, no text of the target in the output.
 */
export default async function taintInjection({ params }: { params: Params }) {
  const name = params.name ?? "target";
  const listing = await step("List the target's files", () => {
    const all = files.list("**/*").filter((path) => !IGNORED.test(path)).sort();
    const manifestPaths = all.filter((path) => /(^|\/)package\.json$/.test(path));
    const manifests: Manifest[] = [];
    for (const manifest of manifestPaths) {
      const read = securityFacts().manifest(manifest, files.read(manifest));
      if (read) manifests.push(read);
    }
    return { all, manifests };
  });
  const exclude = ["**/node_modules/**", "**/dist/**", "**/build/**", "**/.next/**", "**/vendor/**", "**/coverage/**", "**/*.d.ts", "**/*.min.js"];

  const scanned = await step(
    "Scripts: sink calls and the request input that reaches them",
    forEachFile({ include: ["**/*.ts", "**/*.mts", "**/*.cts", "**/*.tsx", "**/*.js", "**/*.mjs", "**/*.cjs", "**/*.jsx"], exclude }, async (file): Promise<FileResult | undefined> => {
      const language: JsLanguage = /\.tsx$/.test(file.path) ? "tsx" : /\.[cm]?ts$/.test(file.path) ? "typescript" : "javascript";
      const versions = securityFacts().declaredFor(listing.manifests, file.path);
      const major = securityFacts().modeledMajor;
      const express = major(versions.express, ["4", "5"]) === "4" ? express4({ checkVersion: false, inferApps: true }) : express5({ checkVersion: false, inferApps: true });
      const frameworks: FrameworkSecurity[] = [express.security(), hono({ checkVersion: false }).security(), next({ checkVersion: false }).security()];
      const libraries: LibrarySecurity[] = [
        ...node().security(),
        ...ecmascript().security(),
        ...webPlatform().security(),
        ...pg().security(),
        ...betterSqlite3().security(),
        ...mysql2().security(),
        ...typeorm().security(),
        ...mysql().security(),
        ...sequelize().security(),
        ...prismaClient().security(),
        ...knex().security(),
        ...postgres().security(),
        ...execa().security(),
        ...open().security(),
        ...(major(versions["cross-spawn"], ["7", "8"]) === "7" ? crossSpawn7() : crossSpawn8()).security(),
        ...shelljs().security(),
        ...simpleGit().security(),
        ...shellQuote().security(),
        ...shellEscape().security(),
        ...shlex().security(),
        ...fsExtra().security(),
        ...glob().security(),
        ...rimraf().security(),
        ...mkdirp().security(),
        ...fastGlob().security(),
        ...isPathInside().security(),
        ...sanitizeFilename().security(),
        ...filenamify().security(),
        ...axios().security(),
        ...nodeFetch().security(),
        ...ws().security(),
        ...undici().security(),
        ...superagent().security(),
        ...validator().security(),
        ...ip().security(),
        ...ipaddrJs().security(),
        ...drizzle0({ checkVersion: false }).security(),
        ...drizzle1({ checkVersion: false }).security(),
        ...frameworks.flatMap((framework) => (framework.library ? [framework.library] : [])),
      ];
      const facts = securityFacts();
      const ctx = facts.context(libraries, language);
      const root = parse(file, { language }).root();
      const hits = await facts.apiCalls(root, ctx);
      const sinks = facts.sinkHits(hits, ctx, root, frameworks).filter((sink) => (KINDS as readonly string[]).includes(sink.kind));
      const flows = sinks.length ? await taint().flows(sinks, { ctx, frameworks }) : [];
      const notModeled = facts.unmodeled(root, ctx.index, frameworks.flatMap((framework) => framework.framework.modules));
      if (!flows.length && !notModeled.length && !sinks.length) return undefined;
      const tally: Record<string, number> = {};
      for (const flow of flows) tally[flow.verdict] = (tally[flow.verdict] ?? 0) + 1;
      return {
        flows,
        coverage: {
          file: file.path,
          models: [...new Set(hits.map((hit) => hit.library.library.name))],
          notModeled,
          notInApiTable: [],
          lookups: { "sink calls (symbols)": { found: sinks.length }, "dataflow from sink arguments": tally },
          limits: flows.filter((flow) => flow.why.includes("limit")).map((flow) => `${flow.file}:${flow.line}: ${flow.why}`),
        },
      };
    }),
  );

  return await step("Assemble the findings and the coverage ledger", (): AuditOutput => {
    const facts = securityFacts();
    const results = scanned.outputs;
    const failures = scanned.failures;
    const toFinding = (flow: Flow): Finding => ({
      id: facts.findingId(flow.rule, flow, flow.sink.kind),
      rule: flow.rule,
      verdict: flow.verdict,
      file: flow.file,
      line: flow.line,
      message: `${flow.sink.api}: ${flow.why}`,
      evidence: flow.evidence,
      library: flow.sink.library,
    });
    const flows = results.flatMap((result) => result.flows).sort(facts.byPlace);
    const skipped: Record<string, string[]> = {};
    const notCovered: Record<string, number> = {};
    let scripts = 0;
    for (const path of listing.all) {
      const extension = /\.([A-Za-z0-9]+)$/.exec(path)?.[1]?.toLowerCase() ?? "";
      if (SCRIPT.test(path)) scripts += 1;
      else if (EXTENSIONS[extension]) notCovered[EXTENSIONS[extension]] = (notCovered[EXTENSIONS[extension]] ?? 0) + 1;
      else (skipped["not source code this audit reads"] ??= []).push(path);
    }
    for (const failure of failures) (skipped["scan failed"] ??= []).push(JSON.stringify(failure).slice(0, 200));
    const coverage = facts.ledger({
      listed: listing.all,
      scanned: results.map((result) => result.coverage),
      skipped,
      covered: ["typescript", "tsx", "javascript"],
      notCovered,
      limits: ["sources: Express 4/5, Hono 4 and Next.js 16 request inputs only", "types are not used: a receiver known only by inference is not resolved", `script files listed: ${scripts}; files with a sink call or an unmodeled import: ${results.length}`],
    });
    return {
      schema: "security-audit/1",
      audit: "taint-injection",
      scope: { name, unit: params.unit ?? `repo/${name.toLowerCase()}` },
      findings: flows.filter((flow) => flow.verdict === "tainted" || flow.verdict === "needs_review").map(toFinding),
      cleared: flows.filter((flow) => flow.verdict === "sanitized").map(toFinding),
      unknown: flows.filter((flow) => flow.verdict === "unknown").map(toFinding),
      coverage,
    };
  });
}
