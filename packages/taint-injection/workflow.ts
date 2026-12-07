import { axios } from "@codemod-models/axios-1";
import { betterSqlite3 as betterSqlite312 } from "@codemod-models/better-sqlite3-12";
import { betterSqlite3 as betterSqlite313 } from "@codemod-models/better-sqlite3-13";
import { crossSpawn as crossSpawn7 } from "@codemod-models/cross-spawn-7";
import { crossSpawn as crossSpawn8 } from "@codemod-models/cross-spawn-8";
import { execa as execa10 } from "@codemod-models/execa-10";
import { execa as execa5 } from "@codemod-models/execa-5";
import { execa as execa9 } from "@codemod-models/execa-9";
import { fastGlob } from "@codemod-models/fast-glob-3";
import { filenamify } from "@codemod-models/filenamify-7";
import { fsExtra } from "@codemod-models/fs-extra-11";
import { glob as glob15 } from "@codemod-models/glob-15";
import { glob as glob7 } from "@codemod-models/glob-7";
import { ip as ip1 } from "@codemod-models/ip-1";
import { ip as ip2 } from "@codemod-models/ip-2";
import { ipaddrJs as ipaddrJs1 } from "@codemod-models/ipaddr-js-1";
import { ipaddrJs as ipaddrJs2 } from "@codemod-models/ipaddr-js-2";
import { isPathInside as isPathInside3 } from "@codemod-models/is-path-inside-3";
import { isPathInside as isPathInside4 } from "@codemod-models/is-path-inside-4";
import { knex } from "@codemod-models/knex-3";
import { mkdirp as mkdirp0_5 } from "@codemod-models/mkdirp-0.5";
import { mkdirp as mkdirp3 } from "@codemod-models/mkdirp-3";
import { multer as multer2 } from "@codemod-models/multer-2";
import { mysql } from "@codemod-models/mysql-2";
import { mysql2 } from "@codemod-models/mysql2-3";
import { nodeFetch as nodeFetch2 } from "@codemod-models/node-fetch-2";
import { nodeFetch as nodeFetch3 } from "@codemod-models/node-fetch-3";
import { open as open11 } from "@codemod-models/open-11";
import { open as open8 } from "@codemod-models/open-8";
import { pg } from "@codemod-models/pg-8";
import { postgres as postgres3 } from "@codemod-models/postgres-3";
import { postgres as postgres4 } from "@codemod-models/postgres-4";
import { prismaClient } from "@codemod-models/prisma-client-7";
import { rimraf as rimraf3 } from "@codemod-models/rimraf-3";
import { rimraf as rimraf6 } from "@codemod-models/rimraf-6";
import { sanitizeFilename } from "@codemod-models/sanitize-filename-1";
import { sequelize } from "@codemod-models/sequelize-6";
import { shellEscape } from "@codemod-models/shell-escape-0.2";
import { shellQuote } from "@codemod-models/shell-quote-1";
import { shelljs as shelljs0_10 } from "@codemod-models/shelljs-0.10";
import { shelljs as shelljs0_8 } from "@codemod-models/shelljs-0.8";
import { shlex } from "@codemod-models/shlex-3";
import { simpleGit as simpleGit3 } from "@codemod-models/simple-git-3";
import { simpleGit as simpleGit4 } from "@codemod-models/simple-git-4";
import { superagent } from "@codemod-models/superagent-10";
import { typeorm as typeorm0_3 } from "@codemod-models/typeorm-0.3";
import { typeorm as typeorm1 } from "@codemod-models/typeorm-1";
import { undici as undici7 } from "@codemod-models/undici-7";
import { undici as undici8 } from "@codemod-models/undici-8";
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
import { taint, type FieldConfig, type FieldVerdict, type Flow } from "@codemod-models/taint-1";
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
  const scriptGlobs = ["**/*.ts", "**/*.mts", "**/*.cts", "**/*.tsx", "**/*.js", "**/*.mjs", "**/*.cjs", "**/*.jsx"];

  /**
   * Libraries that put fields on the request (an upload middleware's `req.file`): every configuration in
   * the repository, so the main pass knows who decides each field. Merged worst first: a field is the
   * server's only when every configuration found says so.
   */
  const configured = await step(
    "Request fields: the configurations of libraries that put them on the request",
    forEachFile({ include: scriptGlobs, exclude }, async (file): Promise<FieldConfig[] | undefined> => {
      const libraries: LibrarySecurity[] = [...multer2().security()];
      const text = files.read(file.path);
      if (!libraries.some((library) => library.library.modules.some((module) => text.includes(module)))) return undefined;
      const language: JsLanguage = /\.tsx$/.test(file.path) ? "tsx" : /\.[cm]?ts$/.test(file.path) ? "typescript" : "javascript";
      const ctx = securityFacts().context(libraries, language);
      const configs = await taint().requestFields(parse(file, { language }).root(), ctx);
      return configs.length ? configs : undefined;
    }),
  );
  const fieldConfigs = configured.outputs.flat();
  const fields = await step("Request fields: who decides each, over every configuration", () => {
    const merged: Record<string, FieldVerdict> = {};
    for (const config of fieldConfigs) for (const [field, owner] of Object.entries(config.owners)) merged[field] = taint().worseField(merged[field], owner);
    return merged;
  });

  const scanned = await step(
    "Scripts: sink calls and the request input that reaches them",
    forEachFile({ include: scriptGlobs, exclude }, async (file): Promise<FileResult | undefined> => {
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
        ...(major(versions["better-sqlite3"], ["12", "13"], "12") === "12" ? betterSqlite312() : betterSqlite313()).security(),
        ...mysql2().security(),
        ...(major(versions["typeorm"], ["0.3", "1"], "0.3") === "0.3" ? typeorm0_3() : typeorm1()).security(),
        ...mysql().security(),
        ...sequelize().security(),
        ...prismaClient().security(),
        ...knex().security(),
        ...(major(versions["postgres"], ["3", "4"], "3") === "3" ? postgres3() : postgres4()).security(),
        ...(major(versions["execa"], ["5", "9", "10"], "5") === "5" ? execa5() : major(versions["execa"], ["5", "9", "10"], "5") === "9" ? execa9() : execa10()).security(),
        ...(major(versions["open"], ["8", "11"], "8") === "8" ? open8() : open11()).security(),
        ...(major(versions["cross-spawn"], ["7", "8"], "7") === "7" ? crossSpawn7() : crossSpawn8()).security(),
        ...(major(versions["shelljs"], ["0.8", "0.10"], "0.8") === "0.8" ? shelljs0_8() : shelljs0_10()).security(),
        ...(major(versions["simple-git"], ["3", "4"], "3") === "3" ? simpleGit3() : simpleGit4()).security(),
        ...shellQuote().security(),
        ...shellEscape().security(),
        ...shlex().security(),
        ...fsExtra().security(),
        ...(major(versions["glob"], ["7", "15"], "7") === "7" ? glob7() : glob15()).security(),
        ...(major(versions["rimraf"], ["3", "6"], "3") === "3" ? rimraf3() : rimraf6()).security(),
        ...(major(versions["mkdirp"], ["0.5", "3"], "0.5") === "0.5" ? mkdirp0_5() : mkdirp3()).security(),
        ...fastGlob().security(),
        ...(major(versions["is-path-inside"], ["3", "4"], "3") === "3" ? isPathInside3() : isPathInside4()).security(),
        ...sanitizeFilename().security(),
        ...filenamify().security(),
        ...axios().security(),
        ...(major(versions["node-fetch"], ["2", "3"], "2") === "2" ? nodeFetch2() : nodeFetch3()).security(),
        ...ws().security(),
        ...(major(versions["undici"], ["7", "8"], "7") === "7" ? undici7() : undici8()).security(),
        ...superagent().security(),
        ...validator().security(),
        ...(major(versions["ip"], ["1", "2"], "1") === "1" ? ip1() : ip2()).security(),
        ...(major(versions["ipaddr.js"], ["1", "2"], "1") === "1" ? ipaddrJs1() : ipaddrJs2()).security(),
        ...drizzle0({ checkVersion: false }).security(),
        ...drizzle1({ checkVersion: false }).security(),
        ...multer2().security(),
        ...frameworks.flatMap((framework) => (framework.library ? [framework.library] : [])),
      ];
      const facts = securityFacts();
      const ctx = facts.context(libraries, language);
      const root = parse(file, { language }).root();
      const hits = await facts.apiCalls(root, ctx);
      const sinks = facts.sinkHits(hits, ctx, root, frameworks).filter((sink) => (KINDS as readonly string[]).includes(sink.kind));
      const flows = sinks.length ? await taint().flows(sinks, { ctx, frameworks, fields }) : [];
      // Calls to the repository's own functions that wrap a sink. Only flows that reach input are kept here;
      // whether the library sink inside already reports the flow is known only over the whole repository, so
      // the assembly step decides (`helperFallbacks`).
      const helpers = (await taint().helperSinks(root, ctx)).filter((sink) => (KINDS as readonly string[]).includes(sink.kind));
      for (const flow of helpers.length ? await taint().flows(helpers, { ctx, frameworks, fields }) : []) if (flow.verdict === "tainted" || flow.verdict === "needs_review") flows.push(flow);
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
    const all = results.flatMap((result) => result.flows);
    const direct = all.filter((flow) => !flow.sink.inside);
    const flows = [...direct, ...taint().helperFallbacks(all.filter((flow) => flow.sink.inside), direct)].sort(facts.byPlace);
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
      limits: [
        "sources: Express 4/5, Hono 4 and Next.js 16 request inputs only",
        "types are not used: a receiver known only by inference is not resolved",
        `script files listed: ${scripts}; files with a sink call or an unmodeled import: ${results.length}`,
        `request fields: ${fieldConfigs.length} configuration(s) of an upload middleware read${fieldConfigs.length ? ` (${[...new Set(fieldConfigs.map((config) => `${config.file}:${config.line}`))].slice(0, 8).join(", ")})` : ""}; who decides a field is merged over the whole repository, not matched to the route that runs the configuration`,
        ...fieldConfigs.filter((config) => config.note).map((config) => `${config.file}:${config.line}: ${config.note}`),
      ],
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
