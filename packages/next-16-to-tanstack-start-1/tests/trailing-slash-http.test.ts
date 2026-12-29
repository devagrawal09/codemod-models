// NEXT_TO_START_HTTP=1 node --test tests/trailing-slash-http.test.ts
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { runWorkflow } from "./harness.ts";
// @ts-expect-error: a plain .mjs module without types
import { buildNext, run, withBuiltServer } from "./tools/built-fixture.mjs";

const fixtures = [
  { name: "default", config: {}, needsSlash: false },
  { name: "add slash", config: { trailingSlash: true }, needsSlash: true },
  { name: "opt out", config: { trailingSlash: true, skipTrailingSlashRedirect: true }, needsSlash: null },
] as const;

for (const { name, config, needsSlash } of fixtures) {
  test(`Next's slash redirects before configured redirects and proxy: ${name}`, {
    skip: !process.env.NEXT_TO_START_HTTP,
    timeout: 300_000,
  }, async () => {
    const dir = mkdtempSync(join(tmpdir(), "next-to-start-slash-"));
    const canonical = (path: string) => needsSlash ? `${path}/` : path;
    const noncanonical = (path: string) => needsSlash ? path : `${path}/`;
    const login = canonical("/welcome");

    async function check(origin: string) {
      const probe = async (path: string, init: RequestInit = {}) => {
        const answer = await fetch(origin + path, { redirect: "manual", ...init });
        return {
          status: answer.status,
          location: answer.headers.get("location"),
          refresh: answer.headers.get("refresh"),
          config: answer.headers.get("x-fixture-config"),
          proxy: answer.headers.get("x-fixture-proxy"),
          body: await answer.text(),
        };
      };
      const query = "?q=blue+sky&tag=red&sort=asc&tag=green&flag";
      const forwarded = "?q=blue%20sky&tag=red&tag=green&sort=asc&flag=";
      const signedIn = { cookie: "session=1" };
      const restricted = (location: string) => ({
        status: 307, location, refresh: null, config: "yes", proxy: "denied", body: location,
      });
      const slash = (location: string, body = location) => ({
        status: 308, location, refresh: `0;url=${location}`, config: null, proxy: null, body,
      });
      const expected = [];
      const actual = [];
      if (needsSlash !== null) {
        const wrong = noncanonical("/room");
        const destination = canonical("/room") + forwarded;
        for (const method of ["GET", "HEAD", "POST"]) {
          actual.push(await probe(wrong + query, { method }));
          expected.push(slash(destination, method === "HEAD" ? "" : destination));
        }
        actual.push(await probe(wrong + query, { headers: signedIn }));
        expected.push(slash(destination));
        actual.push(await probe(wrong + query, { headers: { "x-middleware-next-to-start-normalized-path": "1" } }));
        expected.push(slash(destination));
        const denied = await probe(destination);
        actual.push(denied);
        expected.push(restricted(login));
        const allowed = await probe(destination, { headers: signedIn });
        actual.push([allowed.status, allowed.proxy, allowed.body.includes("ROOM_FIXTURE")]);
        expected.push([200, "allowed", true]);
        actual.push(await probe(noncanonical("/former") + "?q=blue&sort=asc"));
        expected.push(slash(canonical("/former") + "?q=blue&sort=asc"));
        actual.push(await probe(canonical("/former") + "?q=blue&sort=asc"));
        const configured = login + "?q=blue&sort=asc";
        expected.push({ status: 307, location: configured, refresh: null, config: null, proxy: null, body: configured });
        const upload = await probe(noncanonical("/upload"), { method: "POST", body: "test upload", redirect: "follow" });
        actual.push([upload.status, upload.body]);
        expected.push([200, "test upload"]);
        actual.push(await probe("/summary.json/"));
        expected.push(slash("/summary.json"));
        for (const file of ["/summary.json", "/.well-known/check.txt"]) {
          const response = await probe(file);
          actual.push([response.status, response.location, response.body]);
          expected.push([200, null, "fixture file"]);
        }
      } else {
        for (const path of ["/room", "/room/"]) {
          actual.push(await probe(path + query));
          expected.push(restricted(login));
          const allowed = await probe(path, { headers: signedIn });
          actual.push([allowed.status, allowed.proxy, allowed.body.includes("ROOM_FIXTURE")]);
          expected.push([200, "allowed", true]);
        }
      }
      const root = await probe("/");
      actual.push([root.status, root.location, root.body.includes("HOME_FIXTURE")]);
      expected.push([200, null, true]);
      assert.deepEqual(actual, expected);
    }

    const files = {
      "package.json": JSON.stringify({
        name: "slash-http-fixture", private: true, type: "module",
        dependencies: { next: "16.2.0", react: "19.2.7", "react-dom": "19.2.7" },
      }),
      "next.config.mjs": `export default {
        ...${JSON.stringify(config)},
        headers: () => [{ source: "/room", headers: [{ key: "x-fixture-config", value: "yes" }] }],
        redirects: () => [{ source: "/former", destination: "${login}", permanent: false }],
      };`,
      "proxy.js": `import { NextResponse } from "next/server";
        export const config = { matcher: ["/room", "/former"] };
        export function proxy(request) {
          const response = request.cookies.has("session")
            ? NextResponse.next()
            : NextResponse.redirect(new URL("${login}", request.url));
          response.headers.set("x-fixture-proxy", request.cookies.has("session") ? "allowed" : "denied");
          return response;
        }`,
      "app/layout.jsx": "export default function Layout({ children }) { return <html><body>{children}</body></html>; }",
      "app/page.jsx": "export default function Home() { return <main>HOME_FIXTURE</main>; }",
      "app/room/page.jsx": "export default function Room() { return <main>ROOM_FIXTURE</main>; }",
      "app/welcome/page.jsx": "export default function Welcome() { return <main>WELCOME_FIXTURE</main>; }",
      "app/upload/route.js": "export async function POST(request) { return new Response(await request.text()); }",
      "app/summary.json/route.js": 'export function GET() { return new Response("fixture file"); }',
      "public/.well-known/check.txt": "fixture file",
    };
    try {
      for (const [path, text] of Object.entries(files)) {
        const file = join(dir, path);
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(file, text);
      }
      buildNext(dir);
      for (const framework of ["next", "next-dev"]) await withBuiltServer(dir, { framework }, check);
      const migrated = await runWorkflow(fileURLToPath(new URL("../workflow.ts", import.meta.url)), {
        target: files,
        host: "quickjs",
        params: { install: false, finalize: false },
      });
      assert.equal(migrated.status, "succeeded", migrated.error ?? migrated.steps.find((step) => step.error)?.error);
      for (const [path, text] of Object.entries(migrated.changes)) {
        const file = join(dir, path);
        if (text === null) rmSync(file, { force: true });
        else {
          mkdirSync(dirname(file), { recursive: true });
          writeFileSync(file, text);
        }
      }
      run(dir, "npm", ["install", "--no-audit", "--no-fund"]);
      run(dir, process.execPath, ["node_modules/vite/bin/vite.js", "build"]);
      for (const framework of ["start", "dev"]) await withBuiltServer(dir, { framework }, check);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
}
