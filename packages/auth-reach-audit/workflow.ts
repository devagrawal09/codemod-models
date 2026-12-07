import { anthropicAiSdk } from "@codemod-models/anthropic-ai-sdk-1";
import { awsSdkClientDynamodb } from "@codemod-models/aws-sdk-client-dynamodb-3";
import { awsSdkClientS3 } from "@codemod-models/aws-sdk-client-s3-3";
import { awsSdkLibDynamodb } from "@codemod-models/aws-sdk-lib-dynamodb-3";
import { axios } from "@codemod-models/axios-1";
import { basicAuth as basicAuth2 } from "@codemod-models/basic-auth-2";
import { basicAuth as basicAuth3 } from "@codemod-models/basic-auth-3";
import { betterSqlite3 as betterSqlite312 } from "@codemod-models/better-sqlite3-12";
import { betterSqlite3 as betterSqlite313 } from "@codemod-models/better-sqlite3-13";
import { cookie as cookie0_7 } from "@codemod-models/cookie-0.7";
import { cookie as cookie2 } from "@codemod-models/cookie-2";
import { cookieParser } from "@codemod-models/cookie-parser-1";
import { cookieSession } from "@codemod-models/cookie-session-2";
import { cors } from "@codemod-models/cors-2";
import { crossSpawn as crossSpawn7 } from "@codemod-models/cross-spawn-7";
import { crossSpawn as crossSpawn8 } from "@codemod-models/cross-spawn-8";
import { debug } from "@codemod-models/debug-4";
import { elasticElasticsearch as elasticElasticsearch8 } from "@codemod-models/elastic-elasticsearch-8";
import { elasticElasticsearch as elasticElasticsearch9 } from "@codemod-models/elastic-elasticsearch-9";
import { execa as execa10 } from "@codemod-models/execa-10";
import { execa as execa5 } from "@codemod-models/execa-5";
import { execa as execa9 } from "@codemod-models/execa-9";
import { expressRateLimit } from "@codemod-models/express-rate-limit-8";
import { expressSession } from "@codemod-models/express-session-1";
import { fastGlob } from "@codemod-models/fast-glob-3";
import { firebaseAdmin as firebaseAdmin13 } from "@codemod-models/firebase-admin-13";
import { firebaseAdmin as firebaseAdmin14 } from "@codemod-models/firebase-admin-14";
import { fsExtra } from "@codemod-models/fs-extra-11";
import { glob as glob15 } from "@codemod-models/glob-15";
import { glob as glob7 } from "@codemod-models/glob-7";
import { googleCloudFirestore as googleCloudFirestore7 } from "@codemod-models/google-cloud-firestore-7";
import { googleCloudFirestore as googleCloudFirestore9 } from "@codemod-models/google-cloud-firestore-9";
import { helmet } from "@codemod-models/helmet-8";
import { httpsProxyAgent as httpsProxyAgent7 } from "@codemod-models/https-proxy-agent-7";
import { httpsProxyAgent as httpsProxyAgent9 } from "@codemod-models/https-proxy-agent-9";
import { ioredis as ioredis5 } from "@codemod-models/ioredis-5";
import { ioredis as ioredis6 } from "@codemod-models/ioredis-6";
import { jose } from "@codemod-models/jose-6";
import { jsCookie } from "@codemod-models/js-cookie-3";
import { jsonwebtoken } from "@codemod-models/jsonwebtoken-9";
import { knex } from "@codemod-models/knex-3";
import { mkdirp as mkdirp0_5 } from "@codemod-models/mkdirp-0.5";
import { mkdirp as mkdirp3 } from "@codemod-models/mkdirp-3";
import { mongodb as mongodb6 } from "@codemod-models/mongodb-6";
import { mongodb as mongodb7 } from "@codemod-models/mongodb-7";
import { mongoose as mongoose8 } from "@codemod-models/mongoose-8";
import { mongoose as mongoose9 } from "@codemod-models/mongoose-9";
import { morgan } from "@codemod-models/morgan-1";
import { mysql } from "@codemod-models/mysql-2";
import { mysql2 } from "@codemod-models/mysql2-3";
import { neo4jDriver } from "@codemod-models/neo4j-driver-6";
import { nodeFetch as nodeFetch2 } from "@codemod-models/node-fetch-2";
import { nodeFetch as nodeFetch3 } from "@codemod-models/node-fetch-3";
import { nodemailer } from "@codemod-models/nodemailer-10";
import { open as open11 } from "@codemod-models/open-11";
import { open as open8 } from "@codemod-models/open-8";
import { openai as openai6 } from "@codemod-models/openai-6";
import { openai as openai7 } from "@codemod-models/openai-7";
import { opentelemetryApi } from "@codemod-models/opentelemetry-api-1";
import { passport } from "@codemod-models/passport-0.7";
import { pg } from "@codemod-models/pg-8";
import { pino } from "@codemod-models/pino-10";
import { postgres as postgres3 } from "@codemod-models/postgres-3";
import { postgres as postgres4 } from "@codemod-models/postgres-4";
import { prismaClient } from "@codemod-models/prisma-client-7";
import { redis as redis4 } from "@codemod-models/redis-4";
import { redis as redis6 } from "@codemod-models/redis-6";
import { rimraf as rimraf3 } from "@codemod-models/rimraf-3";
import { rimraf as rimraf6 } from "@codemod-models/rimraf-6";
import { sequelize } from "@codemod-models/sequelize-6";
import { shelljs as shelljs0_10 } from "@codemod-models/shelljs-0.10";
import { shelljs as shelljs0_8 } from "@codemod-models/shelljs-0.8";
import { simpleGit as simpleGit3 } from "@codemod-models/simple-git-3";
import { simpleGit as simpleGit4 } from "@codemod-models/simple-git-4";
import { socksProxyAgent as socksProxyAgent10 } from "@codemod-models/socks-proxy-agent-10";
import { socksProxyAgent as socksProxyAgent8 } from "@codemod-models/socks-proxy-agent-8";
import { stripe as stripe22 } from "@codemod-models/stripe-22";
import { stripe as stripe23 } from "@codemod-models/stripe-23";
import { supabaseSupabaseJs } from "@codemod-models/supabase-supabase-js-2";
import { superagent } from "@codemod-models/superagent-10";
import { typeorm as typeorm0_3 } from "@codemod-models/typeorm-0.3";
import { typeorm as typeorm1 } from "@codemod-models/typeorm-1";
import { undici as undici7 } from "@codemod-models/undici-7";
import { undici as undici8 } from "@codemod-models/undici-8";
import { winston } from "@codemod-models/winston-3";
import { ws } from "@codemod-models/ws-8";
import { parse } from "codemod/ast-grep";
import { files } from "codemod/files";
import { forEachFile, step } from "codemod/workflow";
import { authReach, type Reach } from "@codemod-models/auth-reach-1";
import { betterAuth } from "@codemod-models/better-auth-1";
import { drizzle as drizzle0 } from "@codemod-models/drizzle-0";
import { drizzle as drizzle1 } from "@codemod-models/drizzle-1";
import { ecmascript } from "@codemod-models/ecmascript-2025";
import { express as express4 } from "@codemod-models/express-4";
import { express as express5 } from "@codemod-models/express-5";
import { hono } from "@codemod-models/hono-4";
import { next } from "@codemod-models/next-16";
import { node } from "@codemod-models/node-24";
import { securityFacts, type Manifest, type ActionKind, type AuditOutput, type FileCoverage, type Finding, type FrameworkSecurity, type JsLanguage, type LibrarySecurity } from "@codemod-models/security-facts-1";
import { webPlatform } from "@codemod-models/web-platform-1";

type Params = { name?: string; unit?: string; reads?: boolean | string };

/** What one file gives the audit. */
type FileResult = { reaches: Reach[]; coverage: FileCoverage };

/**
 * The npm packages that may hold a guard: the whole `auth` candidate pool of
 * docs/security-models/data/candidates.json and the session libraries of its `session-cookie`
 * pool, modeled or not. Middleware imported from any other package is taken as not a guard;
 * middleware from one of these with no model keeps a route at `needs_review`.
 */
const AUTH_PACKAGES = ["@auth/core","@auth0/nextjs-auth0","@casl/ability","@clerk/clerk-sdk-node","@clerk/express","@clerk/nextjs","@fastify/auth","@fastify/jwt","@hapi/iron","@kinde-oss/kinde-auth-nextjs","@nestjs/passport","@okta/jwt-verifier","@supabase/ssr","@supabase/supabase-js","@workos-inc/node","accesscontrol","basic-auth","better-auth","casbin","client-sessions","connect-ensure-login","cookie-session","csrf","csurf","express-basic-auth","express-jwt","express-oauth2-jwt-bearer","express-openid-connect","express-rate-limit","express-session","firebase-admin","http-auth","iron-session","jose","jsonwebtoken","keycloak-connect","koa-jwt","koa-session","lucia","lusca","next-auth","passport","passport-jwt","passport-local"];

const EXTENSIONS: Record<string, string> = { py: "Python", go: "Go", java: "Java", kt: "Kotlin", rb: "Ruby", php: "PHP", cs: "C#", rs: "Rust", swift: "Swift", scala: "Scala", vue: "Vue", svelte: "Svelte" };
const SCRIPT = /\.(ts|mts|cts|tsx|js|mjs|cjs|jsx)$/;
const IGNORED = /(^|\/)(node_modules|\.git|dist|build|out|\.next|\.turbo|vendor|coverage|\.venv|venv|target)\//;

/**
 * Auth-reach audit: HTTP routes, server actions and pages that reach a sensitive action (a
 * database write or delete, a process, a file write or delete, a payment, an email, an admin
 * call) with no guard before it. Read-only: the result is the workflow's output.
 *
 * ```sh
 * codemod workflow run -w workflow.ts --target <repo> --dry-run --no-interactive --format jsonl \\
 *   --param name=<repo name> [--param reads=true]
 * ```
 *
 * Verdicts: `unguarded` (reported), `needs_review` (reported: something no model classifies
 * runs first), `guarded` (cleared, with the guard), `unknown` (the handler is not in reach).
 * A route that reaches no sensitive action is counted in the ledger. `reads=true` also counts
 * database reads and secret reads. No network, no AI, nothing written, no text of the target in
 * the output.
 */
export default async function authReachAudit({ params }: { params: Params }) {
  const name = params.name ?? "target";
  const reads = params.reads === true || params.reads === "true";
  const listing = await step("List the target's files", () => {
    const all = files.list("**/*").filter((path) => !IGNORED.test(path)).sort();
    const manifests: Manifest[] = [];
    for (const manifest of all.filter((path) => /(^|\/)package\.json$/.test(path))) {
      const read = securityFacts().manifest(manifest, files.read(manifest));
      if (read) manifests.push(read);
    }
    return { all, manifests };
  });
  const exclude = ["**/node_modules/**", "**/dist/**", "**/build/**", "**/.next/**", "**/vendor/**", "**/coverage/**", "**/*.d.ts", "**/*.min.js"];

  const scanned = await step(
    "Scripts: entry points, the sensitive actions each reaches, and the guards before them",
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
        ...jsonwebtoken().security(),
        ...jose().security(),
        ...passport().security(),
        ...supabaseSupabaseJs().security(),
        ...expressRateLimit().security(),
        ...(major(versions["firebase-admin"], ["13", "14"], "13") === "13" ? firebaseAdmin13() : firebaseAdmin14()).security(),
        ...expressSession().security(),
        ...(major(versions["basic-auth"], ["2", "3"], "2") === "2" ? basicAuth2() : basicAuth3()).security(),
        ...cookieSession().security(),
        ...cookieParser().security(),
        ...jsCookie().security(),
        ...(major(versions["cookie"], ["0.7", "2"], "0.7") === "0.7" ? cookie0_7() : cookie2()).security(),
        ...cors().security(),
        ...(major(versions["https-proxy-agent"], ["7", "9"], "7") === "7" ? httpsProxyAgent7() : httpsProxyAgent9()).security(),
        ...helmet().security(),
        ...(major(versions["socks-proxy-agent"], ["8", "10"], "8") === "8" ? socksProxyAgent8() : socksProxyAgent10()).security(),
        ...debug().security(),
        ...pino().security(),
        ...winston().security(),
        ...opentelemetryApi().security(),
        ...morgan().security(),
        ...(major(versions["openai"], ["6", "7"], "6") === "6" ? openai6() : openai7()).security(),
        ...nodemailer().security(),
        ...anthropicAiSdk().security(),
        ...awsSdkClientS3().security(),
        ...(major(versions["stripe"], ["22", "23"], "22") === "22" ? stripe22() : stripe23()).security(),
        ...pg().security(),
        ...(major(versions["better-sqlite3"], ["12", "13"], "12") === "12" ? betterSqlite312() : betterSqlite313()).security(),
        ...mysql2().security(),
        ...(major(versions["typeorm"], ["0.3", "1"], "0.3") === "0.3" ? typeorm0_3() : typeorm1()).security(),
        ...mysql().security(),
        ...sequelize().security(),
        ...prismaClient().security(),
        ...knex().security(),
        ...(major(versions["postgres"], ["3", "4"], "3") === "3" ? postgres3() : postgres4()).security(),
        ...(major(versions["mongodb"], ["6", "7"], "6") === "6" ? mongodb6() : mongodb7()).security(),
        ...(major(versions["redis"], ["4", "6"], "4") === "4" ? redis4() : redis6()).security(),
        ...(major(versions["ioredis"], ["5", "6"], "5") === "5" ? ioredis5() : ioredis6()).security(),
        ...(major(versions["mongoose"], ["8", "9"], "8") === "8" ? mongoose8() : mongoose9()).security(),
        ...awsSdkClientDynamodb().security(),
        ...awsSdkLibDynamodb().security(),
        ...(major(versions["@elastic/elasticsearch"], ["8", "9"], "8") === "8" ? elasticElasticsearch8() : elasticElasticsearch9()).security(),
        ...(major(versions["@google-cloud/firestore"], ["7", "9"], "7") === "7" ? googleCloudFirestore7() : googleCloudFirestore9()).security(),
        ...neo4jDriver().security(),
        ...(major(versions["execa"], ["5", "9", "10"], "5") === "5" ? execa5() : major(versions["execa"], ["5", "9", "10"], "5") === "9" ? execa9() : execa10()).security(),
        ...(major(versions["open"], ["8", "11"], "8") === "8" ? open8() : open11()).security(),
        ...(major(versions["cross-spawn"], ["7", "8"], "7") === "7" ? crossSpawn7() : crossSpawn8()).security(),
        ...(major(versions["shelljs"], ["0.8", "0.10"], "0.8") === "0.8" ? shelljs0_8() : shelljs0_10()).security(),
        ...(major(versions["simple-git"], ["3", "4"], "3") === "3" ? simpleGit3() : simpleGit4()).security(),
        ...fsExtra().security(),
        ...(major(versions["glob"], ["7", "15"], "7") === "7" ? glob7() : glob15()).security(),
        ...(major(versions["rimraf"], ["3", "6"], "3") === "3" ? rimraf3() : rimraf6()).security(),
        ...(major(versions["mkdirp"], ["0.5", "3"], "0.5") === "0.5" ? mkdirp0_5() : mkdirp3()).security(),
        ...fastGlob().security(),
        ...axios().security(),
        ...(major(versions["node-fetch"], ["2", "3"], "2") === "2" ? nodeFetch2() : nodeFetch3()).security(),
        ...ws().security(),
        ...(major(versions["undici"], ["7", "8"], "7") === "7" ? undici7() : undici8()).security(),
        ...superagent().security(),
        ...drizzle0({ checkVersion: false }).security(),
        ...drizzle1({ checkVersion: false }).security(),
        ...betterAuth({ checkVersion: false }).security(),
        ...frameworks.flatMap((framework) => (framework.library ? [framework.library] : [])),
      ];
      const root = parse(file, { language }).root();
      const entries = frameworks.flatMap((framework) => framework.entryPoints(root));
      const facts = securityFacts();
      const ctx = facts.context(libraries, language);
      const notModeled = facts.unmodeled(root, ctx.index, frameworks.flatMap((framework) => framework.framework.modules));
      if (!entries.length && !notModeled.length) return undefined;
      const audit = authReach();
      const kinds: ActionKind[] = reads ? [...audit.sensitive, "db-read", "secret-read"] : [...audit.sensitive];
      const reaches = entries.length ? await audit.reach(entries, { ctx, frameworks, kinds, authPackages: AUTH_PACKAGES }) : [];
      const tally: Record<string, number> = {};
      for (const reach of reaches) tally[reach.verdict] = (tally[reach.verdict] ?? 0) + 1;
      return {
        reaches,
        coverage: {
          file: file.path,
          models: [...new Set(reaches.flatMap((reach) => reach.actions.map((action) => action.library)))],
          notModeled,
          notInApiTable: [],
          lookups: { "entry points (framework models)": { found: entries.length }, "callGraph from handlers": tally },
          limits: reaches.filter((reach) => reach.why.includes("limit")).map((reach) => `${reach.file}:${reach.line}: ${reach.why}`),
        },
      };
    }),
  );

  return await step("Assemble the findings and the coverage ledger", (): AuditOutput & { routes: Record<string, number>; noAction: { file: string; line: number; label: string }[] } => {
    const facts = securityFacts();
    const results = scanned.outputs;
    const reaches = authReach().merge(results.flatMap((result) => result.reaches));
    const toFinding = (reach: Reach): Finding => ({
      id: facts.findingId(reach.rule, reach, reach.entry.label),
      rule: reach.rule,
      verdict: reach.verdict,
      file: reach.file,
      line: reach.line,
      message: `${reach.entry.label}: ${reach.why}`,
      evidence: reach.evidence,
      ...(reach.actions[0] ? { library: reach.actions[0].library } : {}),
    });
    const skipped: Record<string, string[]> = {};
    const notCovered: Record<string, number> = {};
    for (const path of listing.all) {
      const extension = /\.([A-Za-z0-9]+)$/.exec(path)?.[1]?.toLowerCase() ?? "";
      if (SCRIPT.test(path)) continue;
      if (EXTENSIONS[extension]) notCovered[EXTENSIONS[extension]] = (notCovered[EXTENSIONS[extension]] ?? 0) + 1;
      else (skipped["not source code this audit reads"] ??= []).push(path);
    }
    for (const failure of scanned.failures) (skipped["scan failed"] ??= []).push(JSON.stringify(failure).slice(0, 200));
    const routes: Record<string, number> = {};
    for (const reach of reaches) routes[reach.verdict] = (routes[reach.verdict] ?? 0) + 1;
    const coverage = facts.ledger({
      listed: listing.all,
      scanned: results.map((result) => result.coverage),
      skipped,
      covered: ["typescript", "tsx", "javascript"],
      notCovered,
      limits: ["entry points: Express 4/5 routes, Hono 4 routes, Next.js 16 route handlers, server actions and pages", "a sensitive action through a library with no model is not seen: see models.notModeled", "types are not used: a receiver known only by inference is not resolved"],
    });
    return {
      schema: "security-audit/1",
      audit: "auth-reach",
      scope: { name, unit: params.unit ?? `repo/${name.toLowerCase()}` },
      findings: reaches.filter((reach) => reach.verdict === "unguarded" || reach.verdict === "needs_review").map(toFinding),
      cleared: reaches.filter((reach) => reach.verdict === "guarded").map(toFinding),
      unknown: reaches.filter((reach) => reach.verdict === "unknown").map(toFinding),
      routes,
      noAction: reaches.filter((reach) => reach.verdict === "no-action").map((reach) => ({ file: reach.file, line: reach.line, label: reach.entry.label })),
      coverage,
    };
  });
}
