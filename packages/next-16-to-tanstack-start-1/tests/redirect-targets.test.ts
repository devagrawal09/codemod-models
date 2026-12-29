import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";
import { createMemoryHistory, createRootRoute, createRouter, redirect } from "@tanstack/react-router";
import { fixtureApp, runFixture } from "./harness.ts";

test("Next preserves // in its redirect error; TanStack Router refuses it", () => {
  const require = createRequire(import.meta.url);
  const next = require("next/navigation");
  const { getURLFromRedirectError, getRedirectStatusCodeFromError } = require("next/dist/client/components/redirect.js");
  const router = createRouter({ routeTree: createRootRoute(), history: createMemoryHistory() });
  for (const [name, statusCode] of [["redirect", 307], ["permanentRedirect", 308]] as const) {
    for (const href of ["//", "/", "/?q=//"]) {
      assert.throws(() => next[name](href), error =>
        getURLFromRedirectError(error) === href && getRedirectStatusCodeFromError(error) === statusCode);
      const response = redirect({ href, statusCode });
      if (href === "//") assert.throws(() => router.resolveRedirect(response), /Redirect blocked: unsafe protocol/);
      else assert.equal(router.resolveRedirect(response).headers.get("Location"), href);
    }
  }
});

test("warns at proven // redirect sites without printing the rest of the target or changing it", async () => {
  const file = "lib/redirects.ts";
  const run = await runFixture(fixtureApp({
    [file]: [
      'import { redirect, permanentRedirect } from "next/navigation";',
      'import { mutable, table } from "./destinations";',
      "const slash = '/';",
      "export function literal() { redirect('//'); }",
      "export function template() { permanentRedirect(`/${slash}`); }",
      "export function credentials() { redirect('//example.invalid?token=PRIVATE_MARKER'); }",
      "export function root() { redirect('/'); }",
      "export function query() { redirect('/?q=//'); }",
      "export function shadowed(redirect: (url: string) => void) { redirect('//'); }",
      "export function shadowedValue(slash: string) { redirect(`/${slash}`); }",
      "export function dynamic(path: string) { redirect(`/${path}`); }",
      "export function fromMutable() { redirect(`/${mutable}`); }",
      "export function unprovedObject() { redirect(`/${table.home}`); }",
    ].join("\n"),
    "lib/destinations.ts": "export let mutable = '/';\nexport const table = { home: '/' } as const;",
    "lib/mutate.ts": "import { table } from './destinations';\n(table as { home: string }).home = '';",
    "lib/aliases.ts": 'import * as nav from "next/navigation";\nexport const go = () => nav.redirect("//");',
  }));
  assert.equal(run.status, "succeeded", run.steps.find(step => step.error)?.error ?? run.error ?? undefined);
  const { flagged } = run.output as { flagged: { file: string; line?: number; why: string }[] };
  const relevant = flagged.filter(flag => flag.why.includes("protocol-relative redirect"));
  assert.deepEqual(relevant.map(({ file, line }) => [file, line]).sort(), [
    ["lib/aliases.ts", 2],
    [file, 4],
    [file, 5],
    [file, 6],
  ]);
  for (const { why } of relevant) {
    assert.ok(why.includes("//"));
    assert.doesNotMatch(why, /example\.invalid|PRIVATE_MARKER|\?token=/);
  }
  const migrated = run.changes[file]!;
  assert.match(migrated, /throw redirect\(\{ href: '\/\/' \}\)/);
  assert.match(migrated, /throw redirect\(\{ href: `\/\$\{slash\}`, statusCode: 308 \}\)/);
  assert.match(migrated, /href: '\/\/example\.invalid\?token=PRIVATE_MARKER'/);
});
