// The pqc-report/ output layer without the engine: synthetic observations through
// crypto-inventory-1's assemble and finalize, then src/report.ts.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";
import { assemble } from "../../crypto-inventory/1/src/assemble.ts";
import { finalize } from "../../crypto-inventory/1/src/formats.ts";
import { REPORT_DIR, applyWrappers, buildReport, gitignoreFailMessage, gitignoreHides, languageCoverage, nameOf, reachView, renderCbom, reviewOverlay, staleReportFiles, unitOf, viaText, viewFindings, type ViewFinding, type WrapperSite } from "../src/report.ts";

const require = createRequire(import.meta.url);
const { validateFindings } = require("./upstream-6f636d23/validate-findings.cjs");
const { validateLedger } = require("./upstream-6f636d23/validate-coverage-ledger.cjs");

const fn = (file: string, line: number, name: string, entryPoint: string[] = []) => ({ file, line, name, via: null, root: false, entryPoint });
const use = (file: string, line: number, proposed: string, algorithm: string | null, key_bits: number | null, reach: any) => ({
  file, line, api: "jsonwebtoken.sign", operation: "jwt-sign", callee: "sign",
  resolution: { status: "module", module: "jsonwebtoken", imported: "sign", via: "import", definedAt: { file, line: 1 } },
  function: "signature", family: algorithm ? "RSA" : "unknown", algorithm, parameters: null, key_bits, protocol: null, algorithmSource: { how: "test" }, proposed,
  blockers: proposed === "confirmable" ? [] : ["algorithm is not shown in code"], reach,
});
const fromRoute = {
  status: "callers-found",
  from: "signToken",
  functions: [fn("src/app.js", 4, "<callback of get>", ["http GET /token"]), fn("src/tokens.js", 3, "signToken")],
  entries: [{ reason: ["http GET /token"], chain: [{ file: "src/app.js", line: 4, name: "<callback of get>", callSite: { file: "src/app.js", line: 5 } }, { file: "src/tokens.js", line: 3, name: "signToken", callSite: null }] }],
};
const orphan = { status: "no-callers", from: "unused", functions: [fn("src/tokens.js", 8, "unused")], entries: [] };
const internal = { status: "callers-found", from: "helper", functions: [fn("src/tokens.js", 12, "helper"), fn("src/jobs.js", 2, "nightly")], entries: [] };
const topLevel = { status: "top-level", from: "<module>", functions: [], entries: [] };

const rustUse = { file: "rust/sign.rs", line: 9, api: "ring::signature::Ed25519KeyPair::sign", operation: "sign", what: "Ed25519KeyPair::sign", method: "sign", inFunction: "sign_release", family: "EdDSA", algorithm: "Ed25519", parameters: null, key_bits: 256, function: "signature", protocol: null, typeEvidence: { how: "types.typeOf: Ed25519KeyPair", type: "Ed25519KeyPair", crate: "ring", probes: {} }, proposed: "confirmable", blockers: [] };
const command = { file: "scripts/cert.sh", line: 2, tool: "openssl", api: "openssl genrsa", operation: "keygen", family: "RSA", algorithm: "RSA", parameters: null, key_bits: 2048, function: "signature", proposed: "confirmable", blockers: [] };

const output = (extraText = false) => assemble({
  scanner: "test",
  scope: { kind: "repository", name: "app", unit: "repo/app" },
  params: { include: ["**/*"], ts: ["**/*.ts"], tsx: [], js: ["**/*.js"], rust: ["**/*.rs"], walk: ["."] },
  listing: { all: ["README.md", "main.py", "rust/sign.rs", "scripts/cert.sh", "src/app.js", "src/jobs.js", "src/tokens.js", "deploy/.env", ...(extraText ? ["docs/pq.md", "package.json", "test/fixture.txt.js", "yarn.lock"] : [])].sort(), found: [{ file: "deploy/.env", reason: "secret-file name" }] },
  text: {
    outputs: [
      { file: "README.md", candidates: [{ pattern: "rsa-mention", family: "RSA", file: "README.md", line: 3 }], suppressed: 0, commands: [] },
      { file: "main.py", candidates: [{ pattern: "py-rsa", family: "RSA", file: "main.py", line: 2 }], suppressed: 0, commands: [] },
      { file: "rust/sign.rs", candidates: [], suppressed: 0, commands: [] },
      { file: "scripts/cert.sh", candidates: [], suppressed: 0, commands: [command as any] },
      { file: "src/app.js", candidates: [], suppressed: 0, commands: [] },
      { file: "src/jobs.js", candidates: [], suppressed: 0, commands: [] },
      { file: "src/tokens.js", candidates: [{ pattern: "jwt", family: "unknown", file: "src/tokens.js", line: 4 }], suppressed: 0, commands: [] },
      ...(extraText ? [
        { file: "package.json", candidates: [{ pattern: "crypto-library", family: "unknown", file: "package.json", line: 5, library: "jsonwebtoken", ecosystem: "npm" }], suppressed: 0, commands: [] },
        { file: "yarn.lock", candidates: [{ pattern: "crypto-library", family: "unknown", file: "yarn.lock", line: 40, library: "node-forge", ecosystem: "npm" }], suppressed: 0, commands: [] },
        { file: "docs/pq.md", candidates: [{ pattern: "post-quantum", family: "post-quantum", file: "docs/pq.md", line: 2 }], suppressed: 0, commands: [] },
        { file: "test/fixture.txt.js", candidates: [{ pattern: "private-key-material", family: "unknown", file: "test/fixture.txt.js", line: 7 }], suppressed: 0, commands: [] },
      ] : []),
    ],
    failures: [],
  },
  typescript: { outputs: [], failures: [] },
  tsx: { outputs: [], failures: [] },
  javascript: {
    outputs: [{
      file: "src/tokens.js",
      uses: [use("src/tokens.js", 4, "confirmable", "RS256", 2048, fromRoute), use("src/tokens.js", 9, "needs_validation", null, null, orphan), use("src/tokens.js", 13, "needs_validation", null, null, internal), use("src/tokens.js", 20, "needs_validation", null, null, topLevel)] as any,
      headers: [], lookalikes: [{ file: "src/tokens.js", line: 30, name: "verify", reason: "callee did not resolve" }], markers: [], notInApiTable: [], models: ["jsonwebtoken"], notModeled: [{ module: "jsrsasign", line: 2 }],
    }],
    failures: [],
  },
  rust: { outputs: [{ file: "rust/sign.rs", imports: [], uses: [rustUse as any], headers: [], lookalikes: [], markers: [], probes: {}, models: ["ring"], notModeled: [] }], failures: [] },
  ignoredDir: /(^|\/)node_modules\//,
  secretOrKey: (path) => /\.env$/.test(path),
  notCovered: { py: "Python" },
  notRead: {},
  notRun: ["nothing"],
});

const build = (reviewData: unknown = null, asOf: string | null = null, extraText = false, out = output(extraText)) => {
  const review = { source: reviewData ? ".pqc-review.json" : null, data: reviewData, error: null };
  const overlay = reviewOverlay(review, out.scope.unit);
  const done = finalize([{ name: out.scope.name, output: out }], { review: overlay, ...(asOf ? { asOf } : {}) });
  return { out, done, built: buildReport({ output: out, done, review, overlay, asOf }) };
};

test("writes the 1.0.x file set under pqc-report/, plus the Factory CBOM", () => {
  const { built } = build();
  assert.deepEqual(Object.keys(built.files).sort(), ["REPORT.md", "cbom.json", "factory/cbom.json", "factory/coverage-ledger.json", "factory/findings.json", "findings.json", "report.html"].map((name) => `${REPORT_DIR}/${name}`));
  assert.ok(Object.values(built.files).every((text) => text.endsWith("\n")));
});

test("joins each finalized finding to its own observation, even with identical locations and algorithms", () => {
  const out = output();
  const first = out.observations.rustUses[0]!;
  out.observations.rustUses.unshift({ ...first, api: "out-of-scope", proposed: "out_of_scope" });
  out.observations.rustUses.push({ ...first, api: "ring::signature::UnparsedPublicKey::verify", operation: "verify" });
  const done = finalize([{ name: out.scope.name, output: out }]);
  const view = viewFindings(out, [...done.findings].reverse(), done.sites).filter((row) => row.kind === "rust");
  assert.deepEqual(view.map((row) => [row.api, row.operation]).sort(), [
    ["ring::signature::Ed25519KeyPair::sign", "sign"],
    ["ring::signature::UnparsedPublicKey::verify", "verify"],
  ]);
  assert.equal(new Set(view.map((row) => row.fingerprint)).size, 2);
});

test("reach per finding: chains, internal callers, no callers, module load, and missing reach", () => {
  const { built } = build();
  const byPlace = Object.fromEntries(built.view.map((f) => [`${f.file}:${f.line}`, f.reach]));
  assert.equal(byPlace["src/tokens.js:4"].status, "entry-point");
  assert.equal(byPlace["src/tokens.js:4"].summary, "Reachable from http GET /token, 1 call away: http GET /token → <callback of get> (src/app.js:4) → signToken (src/tokens.js:3).");
  assert.equal(byPlace["src/tokens.js:9"].status, "no-callers");
  assert.equal(byPlace["src/tokens.js:13"].status, "called");
  assert.equal(byPlace["src/tokens.js:13"].callers, 1);
  assert.equal(byPlace["src/tokens.js:20"].status, "top-level");
  assert.equal(byPlace["rust/sign.rs:9"].status, "not-computed");
  assert.equal(byPlace["rust/sign.rs:9"].function, "sign_release");
  assert.equal(byPlace["scripts/cert.sh:2"].status, "not-computed");
  assert.deepEqual(built.summary.reach, { entryPoint: 1, testOnly: 0, called: 1, noCallers: 1, topLevel: 1, notComputed: 2 });

  const findings = JSON.parse(built.files[`${REPORT_DIR}/findings.json`]!);
  assert.equal(findings.schema, "pqc-audit-report/2");
  assert.equal(findings.findings.find((f: any) => f.line === 4).reach.entries[0].chain[1].name, "signToken");
  assert.equal(findings.audit.schema, "pqc-audit/2");

  const md = built.files[`${REPORT_DIR}/REPORT.md`]!;
  assert.match(md, /### Reach: how each finding is reached from outside the code/);
  assert.match(md, /- src\/tokens\.js:4 \(jsonwebtoken\.sign\): \*\*entry point\*\*\. Reachable from http GET \/token/);
  assert.match(md, /\| needs validation \| src\/tokens\.js:4 \| jsonwebtoken\.sign \| jwt-sign \| RSA \| RS256 \| 2048 \| alg\+size \| entry point \| - \|/);
  assert.match(md, /\| Reach not computed \| 2 \|/);
  assert.match(md, /and Rust binary and public API roots/);

  const html = built.files[`${REPORT_DIR}/report.html`]!;
  assert.match(html, /data-reach="entry-point"/);
  assert.match(html, /<span class="r r-entry-point">entry point<\/span>/);
  assert.match(html, /<select id="r" aria-label="Reach">/);
  assert.ok(!/<script[^>]+src=|<link[^>]+href=/.test(html), "self-contained: no external assets");
});

test("the terminal summary: one-line headline with reach, then counts and next steps", () => {
  const { built } = build();
  assert.equal(built.lines[0], "PQC audit of app: 6 public-key uses found in code, 1 reachable from an entry point");
  assert.ok(built.lines.includes("  Reach:      1 from an entry point, 1 called internally only, 1 no callers found, 1 at module load, 2 not computed"));
  assert.ok(built.lines.some((line) => /Start with the 1 finding an entry point reaches/.test(line)));
  assert.ok(built.lines.some((line) => /3 findings are fully fixed in code: rate severity/.test(line)));
  assert.deepEqual(built.counts, { confirmed: 0, needsValidation: 6, rejected: 0, reachableFromEntryPoint: 1, testOnly: 0, byFamily: { EdDSA: 1, RSA: 2, unknown: 3 }, candidateLines: 2, textMatches: 2, report: `${REPORT_DIR}/report.html` });
});

test("test-only counts and labels appear in every report format without counting as an entry point", () => {
  const audit = output();
  audit.observations.uses[0]!.reach!.status = "test-only";
  audit.observations.uses[0]!.reach!.entries = [];
  const { built } = build(null, null, false, audit);
  assert.equal(built.counts.testOnly, 1);
  assert.equal(built.counts.reachableFromEntryPoint, 0);
  assert.match(built.lines.join("\n"), /1 test only/);
  assert.match(built.files[`${REPORT_DIR}/REPORT.md`]!, /\| Test only \| 1 \|/);
  assert.match(built.files[`${REPORT_DIR}/report.html`]!, /data-reach="test-only"/);
  assert.equal(JSON.parse(built.files[`${REPORT_DIR}/findings.json`]!).findings.find((f: any) => f.line === 4).reach.status, "test-only");
});

test("1.0.x lists: crypto dependencies, post-quantum identifiers and private key blocks, out of the candidate lines", () => {
  const { built } = build(null, null, true);
  const s = built.summary;
  assert.deepEqual({ dependencies: s.dependencies, postQuantum: s.postQuantum, privateKeyBlocks: s.privateKeyBlocks, candidates: s.unclassifiedCandidates }, { dependencies: 2, postQuantum: 1, privateKeyBlocks: 1, candidates: 2 });
  const md = built.files[`${REPORT_DIR}/REPORT.md`]!;
  assert.match(md, /\| Crypto libraries in manifests \| 2 \|/);
  assert.match(md, /## Dependencies\n\n- package\.json:5 npm jsonwebtoken\n- lock files name node-forge\n/);
  assert.match(md, /Post-quantum identifiers \(text match, not verified\): \n- docs\/pq\.md: 2\n/);
  assert.match(md, /- private key blocks inside other files \(location only\): test\/fixture\.txt\.js:7/);
  assert.ok(!/## Candidate lines, not verified[\s\S]*package\.json[\s\S]*## Listed for a human/.test(md), "dependencies are not candidate lines");
  const findings = JSON.parse(built.files[`${REPORT_DIR}/findings.json`]!);
  assert.deepEqual(findings.dependencies, [{ file: "package.json", line: 5, ecosystem: "npm", library: "jsonwebtoken", lockFile: false }, { file: "yarn.lock", line: 40, ecosystem: "npm", library: "node-forge", lockFile: true }]);
  assert.deepEqual(findings.privateKeyBlocks, [{ file: "test/fixture.txt.js", line: 7 }]);
  assert.deepEqual(findings.postQuantum, [{ file: "docs/pq.md", line: 2 }]);
  assert.ok(built.lines.some((line) => line.startsWith("  Listed, not verified:") && line.includes("2 crypto dependencies") && line.includes("1 post-quantum identifier") && line.includes("1 private key block inside other files (location only)")));
  const empty = build().built.files[`${REPORT_DIR}/REPORT.md`]!;
  assert.match(empty, /## Dependencies\n\nNo crypto library in a dependency manifest\.\n/);
});

test("findings.json records: evidence_level code; review null until a review entry confirms", () => {
  const { built } = build();
  const findings = JSON.parse(built.files[`${REPORT_DIR}/findings.json`]!).findings;
  assert.ok(findings.every((f: any) => f.evidence_level === "code" && f.review === null));
});

test("Factory output passes the pinned upstream validators; the CBOMs are CycloneDX 1.6 with no clock in them", () => {
  const { built } = build();
  const findings = JSON.parse(built.files[`${REPORT_DIR}/factory/findings.json`]!);
  const ledger = JSON.parse(built.files[`${REPORT_DIR}/factory/coverage-ledger.json`]!);
  assert.deepEqual(validateFindings(findings, "findings", { checkRelated: true }), []);
  assert.deepEqual(validateLedger(ledger, findings, { requireAllAreas: true }), []);
  const cbom = JSON.parse(built.files[`${REPORT_DIR}/cbom.json`]!);
  assert.equal(cbom.specVersion, "1.6");
  assert.equal(cbom.metadata.timestamp, undefined);
  assert.deepEqual(cbom.components.map((c: any) => c.name), ["Ed25519 256", "RS256 2048", "RSA 2048", "unknown (algorithm not fixed in code)"]);
  assert.equal(JSON.parse(built.files[`${REPORT_DIR}/factory/cbom.json`]!).metadata.timestamp, undefined);
  const dated = build(null, "2026-12-06").built;
  assert.equal(JSON.parse(dated.files[`${REPORT_DIR}/cbom.json`]!).metadata.timestamp, "2026-12-06T00:00:00Z");
});

test("CBOM distinguishes encryption from encapsulation and gives colliding slugs unique references", () => {
  const { built } = build();
  const base = built.view[0]!;
  const finding = (operation: string, algorithm: string, line: number): ViewFinding => ({
    ...base,
    line,
    operation,
    asset: { ...base.asset, family: "RSA", algorithm, function: "public_key_encryption" },
  });
  const cbom = renderCbom({
    name: "app", unit: "repo/app", asOf: null,
    view: [finding("encrypt", "RSA/OAEP", 1), finding("decrypt", "RSA-OAEP", 2), finding("kem", "RSA-KEM", 3)],
  });
  assert.equal(new Set(cbom.components.map((c) => c["bom-ref"])).size, 3);
  assert.deepEqual(Object.fromEntries(cbom.components.map((c) => [c.evidence.occurrences[0]!.line, c.cryptoProperties.algorithmProperties.cryptoFunctions])), {
    1: ["encrypt"], 2: ["decrypt"], 3: ["encapsulate"],
  });
});

test("same input, same bytes", () => {
  assert.deepEqual(build().built.files, build().built.files);
});

test(".pqc-review.json: an entry without a unit is for this repository and confirms a code-determined finding", () => {
  const entry = { file: "src/tokens.js", line: "4", blast_radius: { reach: "single_system", what_falls_next: [], stays_isolated: [], rationale: "t" }, exposure: { harvest_now_decrypt_later: "no", data_lifetime: "short", key_lifetime: "unknown", reachability: "public", rationale: "t" }, control: "first_party", severity: { level: "high", rationale: "t" }, migration: { target: ["ML-DSA-65"], approach: "replace_with_pq", steps: ["t"], blockers: [], effort: "small", references: ["FIPS 204"] } };
  const { built } = build({ reviewer: "dev", entries: [entry] });
  const confirmed = built.view.filter((f) => f.verdict === "confirmed");
  assert.deepEqual(confirmed.map((f) => `${f.file}:${f.line} ${f.severity} ${f.reach.status}`), ["src/tokens.js:4 high entry-point"]);
  assert.equal(built.summary.review.entries, 1);
  assert.ok(built.lines.includes("  Severity:   high 1"));
  assert.deepEqual(validateFindings(JSON.parse(built.files[`${REPORT_DIR}/factory/findings.json`]!), "findings", { checkRelated: true }), []);
  assert.equal(JSON.parse(built.files[`${REPORT_DIR}/factory/cbom.json`]!).components.length, 1);
  const record = JSON.parse(built.files[`${REPORT_DIR}/findings.json`]!).findings.find((f: any) => f.verdict === "confirmed");
  assert.equal(record.review.severity.level, "high", "the confirming entry is carried on the finding, as in 1.0.x");
  assert.match(built.files[`${REPORT_DIR}/REPORT.md`]!, /Review file: `\.pqc-review\.json`, 1 entry with a severity\./);
});

test(".pqc-review.json: as in 1.0.x, an entry without a severity confirms nothing and is reported as ignored", () => {
  const { built } = build({ reviewer: "dev", entries: [{ file: "src/tokens.js", line: 4, control: "first_party" }] });
  assert.equal(built.summary.findings.confirmed, 0);
  assert.deepEqual(built.summary.review, { source: ".pqc-review.json", entries: 0, ignored: 1, error: null });
  assert.ok(built.lines.includes("  Review file: 1 entry without a severity ignored (only a rated entry confirms a finding)"));
  assert.match(built.files[`${REPORT_DIR}/REPORT.md`]!, /0 entries with a severity; 1 without a severity, ignored/);
  assert.deepEqual(validateFindings(JSON.parse(built.files[`${REPORT_DIR}/factory/findings.json`]!), "findings", { checkRelated: true }), []);
  const bad = buildReport(((out) => ({ output: out, done: finalize([{ name: "app", output: out }]), review: { source: ".pqc-review.json", data: null, error: "not JSON: x" }, overlay: { reviewer: null, entries: [] }, asOf: null }))(output()));
  assert.ok(bad.lines.includes("  Review file: not JSON: x"));
});

test("defaults: name from the target directory, unit from the name; review lists accept a bare array", () => {
  assert.equal(nameOf("/home/me/src/My Repo/"), "My Repo");
  assert.equal(unitOf("My Repo"), "repo/my-repo");
  assert.equal(reviewOverlay({ source: "x", data: [{ file: "a.ts", line: 3, severity: { level: "low" } }], error: null }, "repo/x").entries[0]!.unit, "repo/x");
  assert.deepEqual(reviewOverlay({ source: null, data: null, error: null }, "repo/x"), { reviewer: null, entries: [] });
  assert.equal(reachView({ reach: { status: "error: boom", from: "f", functions: [], entries: [] } }, "js").status, "not-computed");
  assert.equal(reachView({}, "js").status, "not-computed");
});

test("wrapper call sites are findings linked to the inner call; the inner call is not counted again", () => {
  const { out, done, built } = build();
  const chain = [
    { name: "issue", file: "lib/issue.js", line: 4 },
    { name: "sign", file: "lib/jwt.js", line: 5 },
    { name: "tooDeep", file: "lib/deep.js", line: 1 },
  ];
  const sites: WrapperSite[] = [
    { file: "src/login.js", line: 6, chain, inner: { file: "src/tokens.js", line: 4, api: "jsonwebtoken.sign" }, scope: "quantum-vulnerable", resolved: { family: "ECDSA", algorithm: "ECDSA P-256 with SHA-256", parameters: "P-256", key_bits: 256 } },
    { file: "src/login.js", line: 6, chain, inner: { file: "src/tokens.js", line: 4, api: "jsonwebtoken.sign" }, scope: "unknown", resolved: null },
    { file: "src/auth.ts", line: 4, chain: [{ name: "JWT.encode", file: "src/jwt.ts", line: 8 }], inner: { file: "src/tokens.js", line: 9, api: "jsonwebtoken.sign" }, scope: "unknown", resolved: null },
    { file: "tests/auth.ts", line: 8, chain, inner: { file: "src/tokens.js", line: 4, api: "jsonwebtoken.sign" }, scope: "symmetric-safe", resolved: null },
  ];
  const view = applyWrappers(built.view, sites);
  const login = view.filter((f) => f.file === "src/login.js" && f.line === 6 && f.wrapper?.role === "call-site");
  assert.equal(login.length, 1, "same call site and inner call once");
  assert.equal(login[0]!.wrapper!.via, "via wrapper issue at lib/issue.js:4");
  assert.equal(login[0]!.wrapper!.chain.length, 2, "depth cap");
  assert.equal(login[0]!.operation, "jwt-sign");
  assert.equal(login[0]!.asset.family, "ECDSA");
  assert.equal(login[0]!.asset.key_bits, 256);
  const ambiguous = applyWrappers(built.view, [{ ...sites[0]!, scope: "unknown", keyKind: "unknown", resolved: null }])
    .find((f) => f.wrapper?.role === "call-site");
  assert.equal(ambiguous?.asset.family, "unknown", "a mixed resolver must not inherit the implementation's known family");
  assert.equal(ambiguous?.wrapper?.keyKind, "unknown");
  assert.equal(ambiguous?.operation, "jwt-sign");
  const encode = view.find((f) => f.wrapper?.via === "via wrapper JWT.encode at src/jwt.ts:8");
  assert.equal(encode?.asset.family, "unknown", "no literal at the call site: keep the inner call's family");
  assert.ok(view.some((f) => f.file === "src/tokens.js" && f.line === 4 && f.wrapper?.role === "implementation"));
  const again = buildReport({ output: { ...out, wrappers: sites }, done, review: { source: null, data: null, error: null }, overlay: { reviewer: null, entries: [] }, asOf: null });
  assert.equal(again.summary.wrapperSites, 2);
  assert.equal(again.summary.findings.needs_validation, again.view.filter((f) => f.verdict === "needs_validation" && f.wrapper?.role !== "implementation").length);
  assert.ok(!again.summary.byFamily["RSA"] || again.summary.findings.needs_validation < again.view.filter((f) => f.verdict !== "rejected").length);
  const md = again.files[`${REPORT_DIR}/REPORT.md`]!;
  assert.match(md, /### Wrapper chain/);
  assert.match(md, /src\/login\.js:6 via wrapper issue at lib\/issue\.js:4/);
  assert.match(md, /## Wrapper implementations \(not counted\)/);
  const html = again.files[`${REPORT_DIR}/report.html`]!;
  assert.match(html, /via wrapper issue at lib\/issue\.js:4/);
  const findings = JSON.parse(again.files[`${REPORT_DIR}/findings.json`]!);
  assert.equal(findings.findings.find((f: any) => f.file === "src/login.js").wrapper.role, "call-site");
  const cbom = JSON.parse(again.files[`${REPORT_DIR}/cbom.json`]!);
  assert.equal(cbom.bomFormat, "CycloneDX");
  assert.equal(cbom.specVersion, "1.6");
  const places = cbom.components.flatMap((c: any) => c.evidence.occurrences.map((o: any) => `${o.location}:${o.line}`));
  assert.ok(places.includes("src/login.js:6"));
  assert.ok(!places.includes("src/tokens.js:4"), "the library call inside the wrapper is not a second CBOM occurrence");
  assert.equal(viaText(chain.slice(0, 1)), "via wrapper issue at lib/issue.js:4");
  assert.deepEqual(validateFindings(JSON.parse(again.files[`${REPORT_DIR}/factory/findings.json`]!), "findings", { checkRelated: true }), []);
});

test("wrapper explanations use the invocation's evidence, not a sibling's or the implementation's", () => {
  const { built } = build();
  const inner = { file: "src/tokens.js", line: 4, api: "jsonwebtoken.sign" };
  const shared = built.view.find((f) => f.file === inner.file && f.line === inner.line)!;
  shared.how.push({ file: "src/app.js", line: 6, what: 'algorithm value "RS256" from another invocation' });
  const unknown: WrapperSite = {
    file: "src/app.js", line: 10, inner,
    chain: [{ name: "issue", file: "src/tokens.js", line: 3 }],
    scope: "unknown", algorithmForwarded: true, resolved: null,
  };
  const known: WrapperSite = {
    ...unknown, line: 14, scope: "quantum-vulnerable",
    resolved: { family: "ECDSA", algorithm: "ES256", parameters: "P-256", key_bits: 256 },
  };
  const [open, resolved] = applyWrappers(built.view, [unknown, known]).filter((f) => f.wrapper?.role === "call-site");
  assert.deepEqual(open!.blockers, ["not established at this call site: algorithm and key size"]);
  assert.match(open!.validation_plan.join(" "), /Trace the inputs to this call site/);
  assert.ok(open!.how.some((h) => /callee.*resolved/.test(h.what)), "keep resolution of the inner API");
  assert.ok(!open!.how.some((h) => h.file === "src/app.js" && h.line === 6));
  assert.ok(!resolved!.how.some((h) => h.file === "src/app.js" && h.line === 6));
  assert.ok(resolved!.how.some((h) => h.file === "src/app.js" && h.line === 14 && h.what.includes("ES256 (256 bits)")));
  assert.match(resolved!.blockers.join(" "), /not rated for this call site/);
  assert.ok(shared.how.some((h) => h.what.includes("another invocation")), "implementation record keeps its evidence");
});

test("per-language coverage table, in the report and the summary", () => {
  const rows = languageCoverage({
    files: ["src/a.ts", "src/b.js", "main.py", "note.rs", "README.md", "src/c.c"],
    read: ["src/a.ts", "src/b.js", "main.py", "README.md"],
    semantic: ["src/a.ts", "src/b.js"],
    candidates: [{ file: "main.py" }, { file: "main.py" }, { file: "README.md" }],
    jsSemantic: true,
    rustSemantic: false,
  });
  assert.deepEqual(rows.map((row) => `${row.language} ${row.coverage} ${row.files}/${row.read}/${row.semantic}/${row.candidates}`), [
    "JavaScript semantic 1/1/1/0",
    "TypeScript semantic 1/1/1/0",
    "Markdown config 1/1/0/1",
    "Python not covered 1/1/0/2",
    "Rust not covered 1/0/0/0",
    "C not read 1/0/0/0",
  ]);
  const { out, done } = build();
  (out.coverage as { languages?: typeof rows }).languages = rows;
  const built = buildReport({ output: out, done, review: { source: null, data: null, error: null }, overlay: { reviewer: null, entries: [] }, asOf: null });
  assert.match(built.files[`${REPORT_DIR}/REPORT.md`]!, /\| Language \| Coverage \| Files \| Read \| Semantic \| Line candidates \|/);
  assert.match(built.files[`${REPORT_DIR}/REPORT.md`]!, /\| Python \| \*\*not covered\*\* \| 1 \| 1 \| 0 \| 2 \|/);
  assert.ok(built.lines.some((line) => line.startsWith("  Languages: ") && line.includes("Python not covered 1") && line.includes("TypeScript semantic 1")));
});

test("1.0.1 .gitignore: a report file that exists, differs, and is hidden cannot be rewritten", () => {
  assert.equal(gitignoreHides("pqc-report/\n", "pqc-report/REPORT.md"), true);
  assert.equal(gitignoreHides("pqc-report/\n!pqc-report/REPORT.md\n", "pqc-report/REPORT.md"), false);
  assert.equal(gitignoreHides("# comment\npqc-report/**\n", "pqc-report/cbom.json"), true);
  assert.equal(gitignoreHides("node_modules/\n", "pqc-report/REPORT.md"), false);
  const wanted = { "pqc-report/REPORT.md": "new\n", "pqc-report/cbom.json": "same\n" };
  assert.deepEqual(staleReportFiles({ wanted, onDisk: { "pqc-report/REPORT.md": "old\n", "pqc-report/cbom.json": "same\n" }, visible: ["pqc-report/cbom.json"] }), ["pqc-report/REPORT.md"]);
  assert.deepEqual(staleReportFiles({ wanted, onDisk: { "pqc-report/REPORT.md": null, "pqc-report/cbom.json": "same\n" }, visible: [] }), [], "a missing file is created, not a failure");
  assert.match(gitignoreFailMessage(["pqc-report/REPORT.md"]), /is pqc-report\/ in your \.gitignore\?/);
});
