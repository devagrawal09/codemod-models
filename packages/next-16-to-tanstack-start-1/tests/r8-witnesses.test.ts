import test from "node:test";
import assert from "node:assert/strict";
import { fixtureApp, runFixture } from "./harness.ts";

const proxy = "export function proxy() { return new Response(null, { status: 401 }); }";
const sentry = 'import { withSentryConfig as observe } from "@sentry/nextjs";\n';
const config = 'const config = { pageExtensions: ["page.ts","tsx"], reactStrictMode: true };\n';

test("a named, bound, build-only Sentry wrapper does not mask configured request-boundary extensions", async () => {
  for (const expression of [
    "observe(config, { silent: true })",
    "process.env.SENTRY_ENABLED ? observe(config, { org: 'fixture', tunnelRoute: false }) : config",
    "process.env.SENTRY_ENABLED ? observe(config, options) : config",
  ]) {
    const result = await runFixture(fixtureApp({
      "next.config.mjs": sentry + config + (expression.includes("options") ? "const options = { project: 'fixture', debug: false, disableLogger: false };\n" : "") + "export default " + expression + ";",
      "proxy.page.ts": proxy,
      "proxy.ts": "export function proxy() {}",
    }));
    assert.equal(result.status, "succeeded", result.steps.find(step => step.error)?.error ?? result.error);
    assert.match(result.changes["src/start/rsc-requests.ts"] ?? "", /proxy\.page\.ts/);
    assert.doesNotMatch(result.changes["app.config.ts"] ?? "", /@sentry\/nextjs|\bobserve\(/);
  }
});

test("Sentry request effects, mutable options, and opaque wrappers don't get the read-only permission", async () => {
  const cases = [
    [sentry + config + 'export default observe(config, { tunnelRoute: "/telemetry" });', /withSentryConfig has options outside/],
    [sentry + config + 'const options = { disableLogger: true }; export default observe(config, options);', /withSentryConfig has options outside/],
    [sentry + config + 'const options = { sourcemaps: { deleteSourcemapsAfterUpload: true } }; export default observe(config, options);', /withSentryConfig has options outside/],
    [sentry + config + 'const options = { silent: false }; audit(options); export default observe(config, options);', /withSentryConfig has options outside/],
    [sentry + config + 'const options = { silent: true }; options.tunnelRoute = "/telemetry"; export default observe(config, options);', /withSentryConfig has options outside/],
    ['import { withSentryConfig as observe } from "some-other-integration";\n' + config + 'export default observe(config, {});', /cannot determine the app's request boundary/],
    [sentry + config + 'config.pageExtensions = ["other.ts"]; export default observe(config, {});', /cannot determine the app's request boundary/],
  ] as const;
  for (const [source, why] of cases) {
    const result = await runFixture(fixtureApp({ "next.config.mjs": source, "proxy.page.ts": proxy }));
    assert.equal(result.status, "failed", source);
    assert.match(result.steps.find(step => step.error)?.error ?? result.error ?? "", why);
    assert.deepEqual(Object.keys(result.changes), []);
  }
});

test("BotID's protection remains a no-write refusal through ESM, CommonJS, and literal import", async () => {
  for (const integration of [
    'import { withBotId } from "botid/next/config";',
    'const { withBotId } = require("botid/next/config");',
    'const { withBotId } = await import("botid/next/config");',
  ]) {
    const result = await runFixture(fixtureApp({ "next.config.mjs": integration + "export default withBotId({});" }));
    assert.equal(result.status, "failed");
    assert.match(result.steps.find(step => step.error)?.error ?? result.error ?? "", /BotID.*cannot preserve this protection/);
    assert.deepEqual(Object.keys(result.changes), []);
  }
});
