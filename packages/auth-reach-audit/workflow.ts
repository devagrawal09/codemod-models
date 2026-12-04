import { parse } from "codemod/ast-grep";
import { files } from "codemod/files";
import { forEachFile, step } from "codemod/workflow";
import { anthropicAiSdk } from "@codemod-models/anthropic-ai-sdk-1";
import { authReach, type Reach } from "@codemod-models/auth-reach-1";
import { awsSdkClientDynamodb } from "@codemod-models/aws-sdk-client-dynamodb-3";
import { awsSdkClientS3 } from "@codemod-models/aws-sdk-client-s3-3";
import { axios } from "@codemod-models/axios-1";
import { basicAuth } from "@codemod-models/basic-auth-3";
import { betterAuth } from "@codemod-models/better-auth-1";
import { betterSqlite3 } from "@codemod-models/better-sqlite3-13";
import { crossSpawn } from "@codemod-models/cross-spawn-8";
import { drizzle as drizzle0 } from "@codemod-models/drizzle-0";
import { drizzle as drizzle1 } from "@codemod-models/drizzle-1";
import { ecmascript } from "@codemod-models/ecmascript-2025";
import { execa } from "@codemod-models/execa-10";
import { express as express4 } from "@codemod-models/express-4";
import { express as express5 } from "@codemod-models/express-5";
import { expressRateLimit } from "@codemod-models/express-rate-limit-8";
import { firebaseAdmin } from "@codemod-models/firebase-admin-14";
import { foregroundChild } from "@codemod-models/foreground-child-4";
import { fsExtra } from "@codemod-models/fs-extra-11";
import { googleCloudFirestore } from "@codemod-models/google-cloud-firestore-9";
import { gracefulFs } from "@codemod-models/graceful-fs-4";
import { hono } from "@codemod-models/hono-4";
import { ioredis } from "@codemod-models/ioredis-6";
import { jose } from "@codemod-models/jose-6";
import { jsonwebtoken } from "@codemod-models/jsonwebtoken-9";
import { kysely } from "@codemod-models/kysely-0.29";
import { mongodb } from "@codemod-models/mongodb-7";
import { mysql2 } from "@codemod-models/mysql2-3";
import { neondatabaseServerless } from "@codemod-models/neondatabase-serverless-1";
import { next } from "@codemod-models/next-16";
import { nextAuth } from "@codemod-models/next-auth-4";
import { node } from "@codemod-models/node-24";
import { nodeFetch } from "@codemod-models/node-fetch-3";
import { nodemailer } from "@codemod-models/nodemailer-10";
import { open } from "@codemod-models/open-11";
import { openai } from "@codemod-models/openai-7";
import { passport } from "@codemod-models/passport-0.7";
import { pg } from "@codemod-models/pg-8";
import { postgres } from "@codemod-models/postgres-4";
import { prismaClient } from "@codemod-models/prisma-client-7";
import { redis } from "@codemod-models/redis-6";
import { securityFacts, type ActionKind, type AuditOutput, type FileCoverage, type Finding, type FrameworkSecurity, type JsLanguage, type LibrarySecurity } from "@codemod-models/security-facts-1";
import { stripe } from "@codemod-models/stripe-23";
import { supabaseSsr } from "@codemod-models/supabase-ssr-0.12";
import { supabaseSupabaseJs } from "@codemod-models/supabase-supabase-js-2";
import { tedious } from "@codemod-models/tedious-20";
import { tinyexec } from "@codemod-models/tinyexec-1";
import { typeorm } from "@codemod-models/typeorm-1";
import { undici } from "@codemod-models/undici-8";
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
    let declaredExpress: string | null = null;
    for (const manifest of all.filter((path) => /(^|\/)package\.json$/.test(path))) {
      try {
        const json = JSON.parse(files.read(manifest)) as { dependencies?: Record<string, string>; devDependencies?: Record<string, string> };
        declaredExpress ??= json.dependencies?.express ?? json.devDependencies?.express ?? null;
      } catch {
        continue;
      }
    }
    return { all, declaredExpress };
  });
  const declared = listing.declaredExpress;
  const exclude = ["**/node_modules/**", "**/dist/**", "**/build/**", "**/.next/**", "**/vendor/**", "**/coverage/**", "**/*.d.ts", "**/*.min.js"];

  const scanned = await step(
    "Scripts: entry points, the sensitive actions each reaches, and the guards before them",
    forEachFile({ include: ["**/*.ts", "**/*.mts", "**/*.cts", "**/*.tsx", "**/*.js", "**/*.mjs", "**/*.cjs", "**/*.jsx"], exclude }, async (file): Promise<FileResult | undefined> => {
      const language: JsLanguage = /\.tsx$/.test(file.path) ? "tsx" : /\.[cm]?ts$/.test(file.path) ? "typescript" : "javascript";
      const express = declared !== null && /^[~^>=\s]*4(\.|$)/.test(declared) ? express4({ checkVersion: false, inferApps: true }) : express5({ checkVersion: false, inferApps: true });
      const frameworks: FrameworkSecurity[] = [express.security(), hono({ checkVersion: false }).security(), next({ checkVersion: false }).security()];
      const libraries: LibrarySecurity[] = [
        ...node().security(),
        ...ecmascript().security(),
        ...webPlatform().security(),
        ...drizzle0({ checkVersion: false }).security(),
        ...drizzle1({ checkVersion: false }).security(),
        ...betterAuth({ checkVersion: false }).security(),
        ...axios().security(),
        ...betterSqlite3().security(),
        ...crossSpawn().security(),
        ...execa().security(),
        ...foregroundChild().security(),
        ...fsExtra().security(),
        ...gracefulFs().security(),
        ...kysely().security(),
        ...mysql2().security(),
        ...neondatabaseServerless().security(),
        ...nodeFetch().security(),
        ...open().security(),
        ...pg().security(),
        ...postgres().security(),
        ...prismaClient().security(),
        ...tedious().security(),
        ...tinyexec().security(),
        ...typeorm().security(),
        ...undici().security(),
        ...passport().security(),
        ...expressRateLimit().security(),
        ...basicAuth().security(),
        ...supabaseSupabaseJs().security(),
        ...supabaseSsr().security(),
        ...firebaseAdmin().security(),
        ...nextAuth().security(),
        ...jose().security(),
        ...jsonwebtoken().security(),
        ...ioredis().security(),
        ...redis().security(),
        ...mongodb().security(),
        ...awsSdkClientDynamodb().security(),
        ...googleCloudFirestore().security(),
        ...awsSdkClientS3().security(),
        ...anthropicAiSdk().security(),
        ...openai().security(),
        ...nodemailer().security(),
        ...stripe().security(),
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
