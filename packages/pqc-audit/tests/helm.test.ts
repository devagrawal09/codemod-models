// Sprig calls in Helm templates, without the engine. Sizes are from Sprig crypto.go.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { assemble } from "../../crypto-inventory/1/src/assemble.ts";
import { finalize } from "../../crypto-inventory/1/src/formats.ts";
import { helmUses, isHelmTemplate } from "../src/helm.ts";
import { mergeObservations } from "../src/embedded-scripts.ts";
import { buildReport, reviewOverlay } from "../src/report.ts";

const require = createRequire(import.meta.url);
const { validateFindings } = require("./upstream-6f636d23/validate-findings.cjs");

const source = (name: string) => readFileSync(new URL(`fixtures/helm/${name}`, import.meta.url), "utf8");
const at = (file: string, text: string) => helmUses(file, text).map((use) => `${use.line} ${use.operation} ${use.family}/${use.algorithm}/${use.parameters}/${use.key_bits} ${use.proposed}`);

test("templates/tls-secret.yaml: genSelfSignedCert is an RSA-2048 keygen (Sprig rsa.GenerateKey(2048))", () => {
  const file = "templates/tls-secret.yaml";
  const text = source("templates/tls-secret.yaml");
  assert.equal(isHelmTemplate(file), true);
  assert.equal(isHelmTemplate("values.yaml"), false);
  assert.equal(isHelmTemplate("templates/NOTES.txt"), false);
  assert.deepEqual(at(file, text), ["7 keygen RSA/RSA/null/2048 confirmable"]);
  const use = helmUses(file, text)[0]!;
  assert.equal(use.tool, "sprig");
  assert.equal(use.evidence_level, "command");
  assert.match(use.api, /genSelfSignedCert/);
  assert.equal(helmUses("charts/app/values.yaml", text).length, 0);
});

test("genPrivateKey sizes, cert generators, WithKey, and what is not a call", () => {
  const file = "templates/keys.tpl";
  const text = source("templates/keys.tpl");
  assert.deepEqual(at(file, text), [
    "1 keygen RSA/RSA/null/4096 confirmable",
    "2 keygen RSA/RSA/null/4096 confirmable",
    "3 keygen ECDSA/ECDSA P-256/P-256/256 confirmable",
    "4 keygen EdDSA/Ed25519/Ed25519/256 confirmable",
    "5 keygen DSA/DSA/L2048N256/2048 confirmable",
    "6 keygen unknown/null/null/null needs_validation",
    "7 keygen unknown/null/null/null needs_validation",
    "8 keygen RSA/RSA/null/4096 confirmable",
    "9 keygen unknown/null/null/null needs_validation",
    "10 keygen RSA/RSA/null/2048 confirmable",
    "11 keygen RSA/RSA/null/2048 confirmable",
    "12 keygen RSA/RSA/null/2048 confirmable",
    "13 sign ECDSA/ECDSA P-256/P-256/256 confirmable",
    "13 keygen ECDSA/ECDSA P-256/P-256/256 confirmable",
    "14 sign unknown/null/null/null needs_validation",
    "15 sign EdDSA/Ed25519/Ed25519/256 confirmable",
    "15 keygen EdDSA/Ed25519/Ed25519/256 confirmable",
  ]);
  const uses = helmUses(file, text);
  assert.match(uses.find((use) => use.line === 6)?.blockers[0] ?? "", /not a type Sprig generates/);
  assert.match(uses.find((use) => use.line === 7)?.blockers[0] ?? "", /does not apply/);
  assert.equal(uses.every((use) => use.evidence_level === "command"), true);
});

test("a Sprig finding has the same shape as a command finding", () => {
  const file = "templates/tls-secret.yaml";
  const commands = helmUses(file, source("templates/tls-secret.yaml"));
  const output = assemble({
    scanner: "test",
    scope: { kind: "repository", name: "app", unit: "repo/app" },
    params: { include: ["**/*"], ts: [], tsx: [], js: [], rust: [], walk: ["."] },
    listing: { all: [file], found: [] },
    text: { outputs: [{ file, candidates: [], suppressed: 0, commands: [] }], failures: [] },
    typescript: { outputs: [], failures: [] },
    tsx: { outputs: [], failures: [] },
    javascript: { outputs: [], failures: [] },
    rust: { outputs: [], failures: [] },
    ignoredDir: /$^/,
    secretOrKey: () => false,
    notCovered: {},
    notRead: {},
    notRun: [],
  });
  mergeObservations(output, { uses: [], commands });
  const overlay = reviewOverlay({ source: null, data: null, error: null }, output.scope.unit);
  const done = finalize([{ name: "app", output }], { review: overlay });
  const built = buildReport({ output, done, review: { source: null, data: null, error: null }, overlay, asOf: null });
  const finding = built.view.find((item) => item.file === file);
  assert.ok(finding);
  assert.equal(finding!.evidence_level, "command");
  assert.equal(finding!.kind, "command");
  assert.equal(finding!.line, 7);
  assert.equal(finding!.asset.family, "RSA");
  assert.equal(finding!.asset.key_bits, 2048);
  assert.equal(finding!.reach.status, "not-computed");
  assert.deepEqual(validateFindings(done.findings, "findings", { checkRelated: true }), []);
});
