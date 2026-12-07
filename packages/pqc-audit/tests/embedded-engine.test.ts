// The workflow path: parse() on a real <script> block. Skips without a 2.1 CLI.
//
//   cd packages/pqc-audit
//   CODEMOD_BIN=/path/to/codemod npm test -- tests/embedded-engine.test.ts
//
// From a checkout of this package, the same target the test uses:
//   codemod workflow run -w workflow.ts --target tests/fixtures/embedded --param output=full
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { CLI, run } from "./harness.ts";

const skip = CLI ? false : "set CODEMOD_BIN to a codemod 2.1 CLI";

test("svelte/vue script blocks and openssl command lines are findings", { skip }, () => {
  const output = run("../workflow.ts", "fixtures/embedded", { output: "full" });
  const places = (output.report.findings as { file: string; line: number; asset: { family: string }; evidence_level: string; language: string }[]).map((finding) => `${finding.file}:${finding.line} ${finding.language} ${finding.evidence_level} ${finding.asset.family}`);
  assert.ok(places.some((place) => place.startsWith("App.svelte:") && place.includes("Svelte code ECDSA")), places.join("\n"));
  assert.ok(places.some((place) => place.startsWith("Widget.vue:") && place.includes("Vue code RSA")), places.join("\n"));
  assert.ok(places.some((place) => place.includes("scripts/cert.sh") && place.includes("command RSA")), places.join("\n"));
  assert.ok(places.some((place) => place.startsWith("Dockerfile:") && place.includes("command")), places.join("\n"));
  assert.ok(places.some((place) => place.startsWith("Makefile:") && place.includes("command")), places.join("\n"));
  assert.ok(places.some((place) => place.includes(".github/workflows/ci.yml") && place.includes("command")), places.join("\n"));
  assert.ok(output.report.summary.languages.some((row: { language: string; coverage: string }) => row.language === "Svelte" && row.coverage === "syntactic"));
  assert.ok(output.report.summary.languages.some((row: { language: string; coverage: string }) => row.language === "Vue" && row.coverage === "syntactic"));
  const svelte = (output.report.findings as { file: string; how: { what: string }[] }[]).find((finding) => finding.file === "App.svelte");
  assert.match(svelte?.how[0]?.what ?? "", /not in the semantic index/);

  const componentFiles = ["Blocks.svelte", "Setup.vue", "Lookalike.svelte"];
  const findings = (output.report.findings as { file: string; line: number; column: number; offset: number; api: string; operation: string; asset: { algorithm: string }; reach: { status: string } }[])
    .filter((finding) => componentFiles.includes(finding.file));
  assert.deepEqual(findings.map((f) => [f.file, f.line, f.api, f.operation, f.asset.algorithm]), [
    ["Blocks.svelte", 2, "WebCrypto.crypto.subtle.generateKey", "keygen", "ECDSA P-256"],
    ["Blocks.svelte", 7, "WebCrypto.crypto.subtle.generateKey", "keygen", "ECDSA P-384"],
    ["Setup.vue", 2, "WebCrypto.crypto.subtle.generateKey", "keygen", "ECDSA P-256"],
  ]);
  for (const finding of findings) {
    const text = readFileSync(new URL(`./fixtures/embedded/${finding.file}`, import.meta.url), "utf8");
    const lines = text.split("\n");
    const prefix = lines[finding.line - 1]!.split("crypto.subtle")[0]!;
    assert.equal(finding.column, [...prefix].length + 1);
    assert.equal(finding.offset, Buffer.byteLength([...lines.slice(0, finding.line - 1), prefix].join("\n")));
    assert.equal(finding.reach.status, "not-computed");
  }
  assert.deepEqual(output.coverage.failures.embedded ?? [], []);
});

test("JOSE script evidence comes from the matched receiver or local JWK shape, not the identifier", { skip }, () => {
  const output = run("../workflow.ts", "fixtures/embedded", { output: "full" });
  const lines = readFileSync(new URL("./fixtures/embedded/Jose.vue", import.meta.url), "utf8").split("\n");
  const uses = (output.observations.uses as { file: string; line: number; family: string; algorithm: string | null; resolution: { via: string } }[]).filter((use) => use.file === "Jose.vue");
  const actual = uses.map((use) => [lines[use.line - 1]?.split("// ")[1], use.family, use.algorithm, use.resolution.via]).sort();
  assert.deepEqual(actual, [
    ["ec-builder", "ECDSA", "ECDSA P-256 with SHA-256", "syntactic"],
    ["ec-jwk", "ECDSA", "ECDSA P-256 with SHA-256", "syntactic"],
    ["rsa-builder", "RSA", "RSASSA-PKCS1-v1_5 with SHA-256", "syntactic"],
    ["rsa-jwk", "RSA", null, "syntactic"],
    ["rsa-jwk-conflict", "RSA", null, "syntactic"],
    ["rsa-name-irrelevant", "RSA", "RSASSA-PKCS1-v1_5 with SHA-256", "syntactic"],
    ["unknown-builder", "unknown", null, "syntactic"],
    ["unknown-header-spread", "unknown", null, "syntactic"],
    ["unknown-jwk-override", "unknown", null, "syntactic"],
    ["unknown-jwk-spread", "unknown", null, "syntactic"],
    ["unknown-local-escape", "unknown", null, "syntactic"],
    ["unknown-multiple", "unknown", null, "syntactic"],
    ["unknown-name-irrelevant", "unknown", null, "syntactic"],
    ["unknown-opaque-hs", "unknown", null, "syntactic"],
    ["unknown-other-receiver", "unknown", null, "syntactic"],
  ]);
  const findings = (output.report.findings as { file: string; line: number; asset: { family: string }; how: { what: string }[] }[]).filter((finding) => finding.file === "Jose.vue");
  assert.deepEqual(findings.map((finding) => [lines[finding.line - 1]?.split("// ")[1], finding.asset.family]).sort(), actual.map(([label, family]) => [label, family]));
  assert.ok(findings.every((finding) => finding.how.some((part) => /not in the semantic index/.test(part.what))));
});
