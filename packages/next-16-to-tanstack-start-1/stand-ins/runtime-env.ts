// Next.js's server loads the app's .env files into process.env when it starts; this does the same for
// .output/server. Written by the Next.js to TanStack Start codemod. A Nitro plugin, so it runs when the
// server starts, before the app's modules load (src/server.ts's own imports would load first).
// Variables already set win, then the files in Next.js's order. Paths are relative to the working
// directory, the app's, as they were for next start.
import { existsSync } from "node:fs";

// Node.js 20.12 added loadEnvFile; the app's @types/node may be older.
const node = process as typeof process & { loadEnvFile(path: string): void };
// `next start` defaults to production, while `node .output/server/index.mjs` sets nothing. Tested with `in`
// and set with Object.assign: the build inlines process.env.NODE_ENV, and it is readonly in Next.js's types.
if (!("NODE_ENV" in process.env)) Object.assign(process.env, { NODE_ENV: "production" });
const mode = process.env.NODE_ENV === "test" ? "test" : process.env.NODE_ENV === "production" ? "production" : "development";
for (const file of [`.env.${mode}.local`, ...(mode === "test" ? [] : [".env.local"]), `.env.${mode}`, ".env"]) {
  if (existsSync(file)) node.loadEnvFile(file);
}

// Next.js's server code reads process.env.NEXT_RUNTIME as "nodejs" (Next inlines it into every server
// module); apps branch on it, such as an auth secret generated only `if (process.env.NEXT_RUNTIME ===
// "nodejs")`. Nitro's server is Node.js too.
process.env.NEXT_RUNTIME ??= "nodejs";

export default function runtimeEnv() {}
