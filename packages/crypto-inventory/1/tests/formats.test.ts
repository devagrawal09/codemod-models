import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";
import { assemble } from "../src/assemble.ts";
import { finalize } from "../src/formats.ts";

const require = createRequire(import.meta.url);
const { validateFindings } = require("../../../pqc-audit/tests/upstream-6f636d23/validate-findings.cjs");
const { validateLedger } = require("../../../pqc-audit/tests/upstream-6f636d23/validate-coverage-ledger.cjs");

const use = (line: number, proposed: string, family: string, algorithm: string | null, key_bits: number | null) => ({
  file: "src/a.ts", line, api: "node:crypto.sign", operation: "sign", callee: "sign",
  resolution: { status: "module", module: "node:crypto", imported: "sign", via: "import", definedAt: { file: "src/a.ts", line: 1 } },
  function: "signature", family, algorithm, parameters: null, key_bits, protocol: null, algorithmSource: { how: "test" }, proposed, blockers: proposed === "confirmable" ? [] : ["key size is not shown in code"],
});

const output = () => assemble({
  scanner: "test",
  scope: { kind: "repository", name: "t", unit: "repo/t" },
  params: { include: ["**/*"], ts: ["**/*.ts"], tsx: [], js: [], rust: [], walk: ["."] },
  listing: { all: ["README.md", "main.py", "src/a.ts", "src/.env"], found: [{ file: "src/.env", reason: "secret-file name" }] },
  text: { outputs: [{ file: "README.md", candidates: [], suppressed: 0, commands: [] }, { file: "main.py", candidates: [{ pattern: "rsa", family: "RSA", file: "main.py", line: 2 }], suppressed: 0, commands: [] }, { file: "src/a.ts", candidates: [{ pattern: "crypto-api", family: "unknown", file: "src/a.ts", line: 1 }], suppressed: 0, commands: [] }], failures: [] },
  typescript: { outputs: [{ file: "src/a.ts", uses: [use(3, "confirmable", "RSA", "RSA", 3072), use(5, "needs_validation", "RSA", "RSA", null)] as any, headers: [], lookalikes: [], markers: [], notInApiTable: [{ api: "node:crypto.foo", line: 7 }], models: ["node:crypto"], notModeled: [{ module: "left-pad", line: 2 }] }], failures: [] },
  tsx: { outputs: [], failures: [] },
  javascript: { outputs: [], failures: [] },
  rust: { outputs: [], failures: [] },
  ignoredDir: /(^|\/)node_modules\//,
  secretOrKey: (path) => /\.env$/.test(path),
  notCovered: { py: "Python", rs: "Rust" },
  notRead: {},
  notRun: ["nothing"],
});

test("assemble: every listed file accounted for, not-covered languages counted, models listed", () => {
  const out = output();
  assert.equal(out.schema, "pqc-audit/2");
  assert.equal(out.coverage.files.accountedFor, 4);
  assert.deepEqual(out.coverage.notCovered, [{ language: "Python", files: 1, filesWithCandidates: 1, candidates: 1, semantics: "not covered: regex candidates only, no symbol, dataflow or call-graph lookups" }]);
  assert.deepEqual(out.coverage.models.used, ["node:crypto"]);
  assert.deepEqual(out.coverage.models.notModeled, [{ module: "left-pad", files: 1, sample: [{ file: "src/a.ts", line: 2 }] }]);
  assert.deepEqual(out.coverage.models.notInApiTable, [{ api: "node:crypto.foo", count: 1, sample: [{ file: "src/a.ts", line: 7 }] }]);
});

test("findings: confirmable stays needs_validation without a review entry and becomes confirmed with one; the formats validate", () => {
  const out = output();
  const plain = finalize([{ name: "t", output: out }]);
  assert.deepEqual(plain.findings.map((finding) => finding.verdict), ["needs_validation", "needs_validation"]);
  assert.deepEqual(validateFindings(plain.findings, "findings", { checkRelated: true }), []);
  assert.deepEqual(validateLedger(plain.ledger, plain.findings, { requireAllAreas: true }), []);
  assert.deepEqual(plain.cbom.components, []);
  const review = { reviewer: "test", entries: [{ unit: "repo/t", file: "src/a.ts", line: 3, blast_radius: { reach: "one service", description: "test" }, exposure: { surface: "internal", description: "test" }, control: { owner: "us", description: "test" }, severity: { level: "medium", rationale: "test" }, migration: { action: "replace", description: "test" } }] };
  const reviewed = finalize([{ name: "t", output: out }], { review });
  const confirmed = reviewed.findings.find((finding) => finding.verdict === "confirmed");
  assert.ok(confirmed);
  assert.equal(reviewed.cbom.components.length, 1);
  assert.equal(reviewed.cbom.components[0].name, "RSA");
  assert.equal(JSON.stringify(finalize([{ name: "t", output: out }], { review }).cbom), JSON.stringify(reviewed.cbom));
});

test("hybrid key exchange is neither a classical finding nor a pure FIPS parameter set", () => {
  const out = output();
  Object.assign(out.observations.uses[0], {
    family: "hybrid", algorithm: "X25519MLKEM768", function: "key_exchange",
  });
  const review = { reviewer: "test", entries: [{ unit: "repo/t", file: "src/a.ts", line: 3,
    severity: { level: "informational", rationale: "hybrid" },
  }] };
  const reviewed = finalize([{ name: "t", output: out }], { review });
  assert.equal(reviewed.findings.find((finding) => finding.verdict === "confirmed")!.asset.quantum_status, "hybrid");
  const { algorithmProperties } = reviewed.cbom.components[0].cryptoProperties;
  assert.equal(algorithmProperties.primitive, "combiner");
  assert.ok(!("nistQuantumSecurityLevel" in algorithmProperties));
});

test("signing with an imported key is a separate finding with key origin evidence", () => {
  const out = output();
  const [imported, sign] = out.observations.uses;
  Object.assign(imported!, { operation: "key-import", api: "example.Key.load" });
  Object.assign(sign!, {
    api: "example.Key.load().sign",
    algorithmSource: { how: "from key", keyOrigin: { file: imported!.file, line: imported!.line, api: imported!.api } },
  });
  const { findings } = finalize([{ name: "t", output: out }]);
  const signing = findings.find((record) => record.evidence[0].line === sign!.line);
  assert.deepEqual(signing?.evidence.map(({ line }: { line: number }) => line), [sign!.line, imported!.line]);
  assert.match(signing!.evidence[1].description, /Signing key from example\.Key\.load/);
  assert.ok(findings.some((record) => record.evidence[0].line === imported!.line));
});

test("JWK material on an operation's line never stands in for the operation or changes its fingerprint", () => {
  const out = output();
  const [operation] = out.observations.uses;
  assert.ok(operation);
  operation.api = "node:crypto.createPublicKey().export";
  operation.operation = "key-export";
  // The chain's origin is not a separate observation, so keep the export on its own.
  operation.algorithmSource.keyOrigin = { file: operation.file, line: operation.line, api: "node:crypto.createPublicKey" };
  const records = () => finalize([{ name: "t", output: out }]).findings;
  const baseline = records();
  out.observations.uses.unshift({
    ...operation,
    api: "JWK literal",
    operation: "key-import",
    callee: null,
    resolution: { status: "literal" },
    algorithmSource: { how: "asymmetric JWK object literal" },
  });
  const findings = records();
  const materials = findings.filter((record) => record.evidence[0].description.includes("Asymmetric JWK object literal"));
  assert.equal(materials.length, 1);
  assert.equal(materials[0].evidence.length, 1);
  assert.deepEqual(findings.filter((record) => !materials.includes(record)), baseline);
  assert.deepEqual(validateFindings(findings, "findings", { checkRelated: true }), []);
});
