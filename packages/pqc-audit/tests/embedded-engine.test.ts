// The workflow path: parse() on a real <script> block. Skips without a 2.1 CLI.
//
//   cd packages/pqc-audit
//   CODEMOD_BIN=/path/to/codemod npm test -- tests/embedded-engine.test.ts
//
// From a checkout of this package, the same target the test uses:
//   codemod workflow run -w workflow.ts --target tests/fixtures/embedded --param output=full
import assert from "node:assert/strict";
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
});
