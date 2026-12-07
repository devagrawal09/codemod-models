import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { CLI, run } from "./harness.ts";

const require = createRequire(import.meta.url);
const { validateFindings } = require("./upstream-6f636d23/validate-findings.cjs");
const { validateLedger } = require("./upstream-6f636d23/validate-coverage-ledger.cjs");
const skip = CLI ? false : "set CODEMOD_BIN to a codemod 2.1 CLI";
const row = (item: any) => `${item.file}:${item.line} ${item.api} ${item.proposed} ${item.family}/${item.algorithm}/${item.key_bits}`;
const FILES = ["REPORT.md", "cbom.json", "factory/cbom.json", "factory/coverage-ledger.json", "factory/findings.json", "findings.json", "report.html"].map((name) => `pqc-report/${name}`);

test("no parameters: the output is the counts, and the name and unit come from the target directory", { skip }, () => {
  const output = run("../workflow.ts", "fixtures/pqc-cases");
  assert.deepEqual(Object.keys(output).sort(), ["byFamily", "candidateLines", "confirmed", "needsValidation", "reachableFromEntryPoint", "rejected", "report", "testOnly", "textMatches"]);
  assert.equal(output.report, "pqc-report/report.html");
  assert.equal(output.rejected, 1);
  const full = run("../workflow.ts", "fixtures/pqc-cases", { output: "full" });
  assert.deepEqual(full.scope, { kind: "repository", name: "pqc-cases", unit: "repo/pqc-cases" });
  assert.deepEqual([...full.report.written].sort(), FILES);
});

test("zero-param Python report specializes a shared receiver wrapper at each invocation", { skip }, (t) => {
  const target = mkdtempSync(join(tmpdir(), "pqc-python-wrapper-"));
  t.after(() => rmSync(target, { recursive: true, force: true }));
  cpSync(new URL("./fixtures/python-wrapper-reach/", import.meta.url), target, { recursive: true });
  const report = (name: string) => readFileSync(join(target, "pqc-report", name), "utf8");
  const first = run("../workflow.ts", target, {}, {}, true);
  assert.deepEqual([first.confirmed, first.needsValidation, first.reachableFromEntryPoint, first.testOnly], [0, 4, 2, 2]);
  const view = JSON.parse(report("findings.json"));
  assert.equal(view.summary.review.source, null);
  assert.deepEqual(view.audit.coverage.graph["callGraph.callers + entryPoints (reach)"], {
    "callers-found+entry-point": 2,
    "test-only": 2,
  });
  const signatures = view.findings.filter((finding: any) => finding.operation === "sign");
  assert.deepEqual(signatures.map((f: any) => [f.file, f.line, f.language, f.asset.algorithm, f.reach.status]), [
    ["main.py", 11, "Python", "Ed25519", "entry-point"],
    ["test_signing.py", 11, "Python", "Ed448", "test-only"],
  ]);
  for (const finding of signatures) {
    assert.ok(finding.how.some((link: any) => link.file === "signing.py" && link.line === 2));
    assert.equal(finding.reach.entries[0].chain[0].callSite.file, finding.file);
    assert.equal(finding.reach.entries[0].chain[0].callSite.line, 6);
  }
  assert.deepEqual(signatures.map((f: any) => f.reach.entries[0].chain.map((link: any) => link.name)), [
    ["run", "issue"], ["test_sign", "issue_for_test"],
  ]);

  const review = JSON.stringify({ entries: [{ file: "main.py", line: 11, severity: { level: "high", rationale: "Fixture rating." } }] });
  const reviewPath = join(target, ".pqc-review.json");
  writeFileSync(reviewPath, review);
  const second = run("../workflow.ts", target, {}, {}, true);
  assert.deepEqual([second.confirmed, second.needsValidation, second.reachableFromEntryPoint, second.testOnly], [1, 3, 2, 2]);
  const reviewed = JSON.parse(report("findings.json"));
  assert.deepEqual(reviewed.findings.filter((f: any) => f.verdict === "confirmed").map((f: any) => f.fingerprint), [signatures[0].fingerprint]);
  assert.equal(reviewed.summary.review.entries, 1);
  assert.equal(readFileSync(reviewPath, "utf8"), review);
  assert.match(report("REPORT.md"), /\| confirmed \| main\.py:11 \|/);
  const bom = JSON.parse(report("cbom.json"));
  assert.equal(bom.specVersion, "1.6");
  assert.equal(bom.components.flatMap((component: any) => component.evidence.occurrences).length, 4);
});

test("fixture cases: classified uses, lookalikes, markers, and libraries no model covers", { skip }, () => {
  const output = run("../workflow.ts", "fixtures/pqc-cases", { output: "full" });
  assert.equal(output.schema, "pqc-audit/2");
  assert.deepEqual(output.observations.uses.map(row), [
    "src/aliased-signer.js:8 jsonwebtoken.sign confirmable ECDSA/ECDSA P-256 with SHA-256/256",
    "src/config-alg.js:7 jsonwebtoken.sign needs_validation unknown/null/null",
    "src/config-alg.js:11 jsonwebtoken.sign needs_validation unknown/null/null",
    "src/not-crypto.js:9 local:sign rejected unknown/null/null",
    "src/release-signer.ts:9 node:crypto.sign confirmable EdDSA/Ed25519/256",
    "src/unguarded.ts:4 node:crypto.sign needs_validation unknown/null/null",
  ]);
  assert.deepEqual(output.observations.lookalikes, []);
  assert.ok((output.observations.rustUses as any[]).some((use) => use.file === "rust/verify.rs" && use.api === "k256::ecdsa::VerifyingKey::verify" && use.family === "ECDSA"));
  assert.deepEqual(output.observations.markers.map((item: any) => `${item.file}:${item.line} ${item.value}`), ["src/aliased-signer.js:5 ES256", "src/settings.js:3 RS256"]);
  assert.deepEqual(output.coverage.models.used, ["jsonwebtoken", "k256", "node:crypto"]);
  assert.deepEqual(output.coverage.models.notModeled, []);
  assert.equal(output.coverage.files.accountedFor, output.coverage.files.listed);
});

test("findings and the coverage ledger pass the pinned upstream validators; the CBOM is CycloneDX 1.6", { skip }, () => {
  const output = run("../workflow.ts", "fixtures/pqc-cases", { output: "full" });
  const { findings, coverageLedger, cbom } = output.formats;
  assert.deepEqual(validateFindings(findings, "findings", { checkRelated: true }), []);
  assert.deepEqual(validateLedger(coverageLedger, findings, { requireAllAreas: true }), []);
  assert.deepEqual(findings.map((finding: any) => finding.verdict).sort(), [...Array(7).fill("needs_validation"), "rejected"]);
  const verifyCaller = output.report.findings.find((finding: any) => finding.api === "verify_body");
  assert.equal(verifyCaller.line, 9);
  assert.ok(verifyCaller.how.some((e: any) => e.line === 13 && /VerifyingKey::verify/.test(e.what)));
  assert.equal(cbom.bomFormat, "CycloneDX");
  assert.equal(cbom.specVersion, "1.6");
  assert.deepEqual(cbom.components, []);
  assert.ok(output.report.findings.filter((finding: any) => finding.verdict !== "rejected").every((finding: any) => typeof finding.reach?.status === "string"));
  const signer = output.report.findings.find((finding: any) => finding.file === "src/release-signer.ts");
  assert.equal(signer.reach.function, "signRelease");
  assert.ok(signer.reach.callers >= 1, "serveRelease calls signRelease");
});

test("reach: a route handler reaches one signer; one has no callers; one runs at module load", { skip }, () => {
  const output = run("../workflow.ts", "fixtures/reach-cases", { output: "full" });
  const reach = Object.fromEntries(output.report.findings.map((finding: any) => [`${finding.file}:${finding.line}`, finding.reach]));
  assert.equal(reach["src/tokens.js:6"].status, "entry-point");
  const route = reach["src/tokens.js:6"].entries.find((entry: any) => entry.reason.includes("http GET /token"));
  assert.ok(route, JSON.stringify(reach["src/tokens.js:6"]));
  assert.deepEqual(route.chain.map((link: any) => `${link.file}:${link.line}`), ["src/app.js:6", "src/tokens.js:5"]);
  assert.equal(reach["src/tokens.js:10"].status, "no-callers");
  assert.equal(reach["src/tokens.js:13"].status, "top-level");
  assert.equal(output.report.summary.reach.entryPoint, 1);
});

test("test reach is separate from production reach, including test calls of a shared wrapper", { skip }, () => {
  const { observations, report } = run("../workflow.ts", "fixtures/test-reach", { output: "full", includeJsTests: "true" }, {
    RUSTUP_HOME: process.env.RUSTUP_HOME ?? join(homedir(), ".rustup"),
  });
  const reach = (file: string, line: number) => report.findings.find((f: any) => f.file === file && f.line === line)?.reach;
  assert.equal(reach("src/tokens.js", 4)?.status, "test-only");
  assert.equal(reach("src/tokens.js", 8)?.status, "entry-point");
  assert.ok(reach("src/tokens.js", 8).entries.every((entry: any) => entry.chain[0].file === "src/app.js"));
  assert.equal(reach("tests/route.spec.js", 6)?.status, "test-only");
  assert.equal(reach("tests/route.spec.js", 7)?.status, "test-only");
  assert.equal(reach("src/check_test.py", 4)?.status, "test-only");
  assert.equal(reach("src/keys.rs", 5)?.status, "test-only");
  assert.equal(reach("src/keys.rs", 11)?.status, "test-only");
  assert.equal(reach("src/keys.rs", 16)?.status, "entry-point");
  assert.ok(observations.rustUses.some((use: any) => use.file === "src/keys.rs" && use.line === 16));
  assert.ok(report.summary.reach.testOnly >= 5);
  assert.equal(report.summary.reach.entryPoint, 2);
});

test("wrapper reach starts at each invocation, not the shared implementation", { skip }, () => {
  const { report } = run("../workflow.ts", "fixtures/wrapper-site-reach", { output: "full" });
  const sites = report.findings.filter((f: any) => f.file === "src/app.js" && f.wrapper?.role === "call-site");
  assert.deepEqual(sites.map((f: any) => [f.line, f.reach.status]), [[6, "entry-point"], [10, "test-only"]]);
  assert.equal(sites[0].wrapper.inner.line, sites[1].wrapper.inner.line);
  const route = sites[0].reach.entries.find((entry: any) => entry.reason.includes("http GET /token"));
  assert.ok(route, JSON.stringify(sites[0].reach));
  assert.deepEqual(route.chain.map((link: any) => [link.file, link.line]), [["src/app.js", 5]]);
  assert.equal(sites[1].reach.function, "issueForHarness");
});

test(".pqc-review.json confirms only the rated, code-determined wrapper invocation", { skip }, () => {
  const { report } = run("../workflow.ts", "fixtures/wrapper-site-reach", { output: "full" });
  const sites = report.findings.filter((f: any) => f.file === "src/app.js" && f.wrapper?.role === "call-site");
  assert.deepEqual(sites.map((f: any) => [f.line, f.codeDetermined, f.verdict, f.severity]), [
    [6, true, "confirmed", "high"],
    [10, false, "needs_validation", null],
  ]);
  assert.equal(sites[0].review.file, "src/app.js");
  assert.equal(sites[0].review.line, 6);
  assert.deepEqual(sites[0].blockers, []);
  assert.equal(sites[1].review, null);
  const implementation = report.findings.find((f: any) => f.wrapper?.role === "implementation");
  assert.equal(implementation.verdict, "needs_validation");
  assert.equal(implementation.review, null);
  assert.equal(report.summary.findings.confirmed, 1);
});

test("languages without a semantic pass are not covered, with candidate counts; secret and key files are never opened", { skip }, () => {
  const output = run("../workflow.ts", "fixtures/not-covered", { output: "full" });
  assert.deepEqual(output.coverage.notCovered.map((language: any) => language.language), ["Go", "Java", "Kotlin"]);
  const signed = output.observations.uses.find((use: any) => String(use.file).endsWith("sign.py") && use.operation === "sign");
  assert.ok(signed, "the Python pass classifies cryptography Ed25519PrivateKey.sign");
  assert.equal(signed.family, "EdDSA");
  assert.equal(signed.reach.status === "unknown" || typeof signed.reach.status === "string", true);
  assert.deepEqual(output.inventory.secretFilesNotOpened.map((item: any) => item.file), ["deploy/.env", "deploy/server.pem"]);
  assert.equal(output.coverage.files.accountedFor, output.coverage.files.listed);
  const text = JSON.stringify(output);
  assert.ok(!text.includes("PLACEHOLDER"), "no text of a secret file in the output");
  assert.ok(!text.includes("placeholder: a file named like a key"), "no text of a key file in the output");
});

test("Python off: .py files are reported as not covered", { skip }, () => {
  const output = run("../workflow.ts", "fixtures/not-covered", { output: "full", py: "[]" });
  assert.ok(output.coverage.notCovered.map((language: any) => language.language).includes("Python"));
  assert.ok(!output.observations.uses.some((use: any) => String(use.file).endsWith(".py")));
});

test("Python fixtures: aliases, an omitted argument, and a method on a generated key", { skip }, () => {
  const output = run("../workflow.ts", "fixtures/python", { output: "full" });
  const rows = output.observations.uses.filter((use: any) => use.proposed !== "out_of_scope").map((use: any) => `${use.file} ${use.api} ${use.proposed} ${use.family}`);
  assert.ok(rows.some((row: string) => row.includes("jwt_alias.py") && row.includes("pyjwt.encode") && row.includes("RSA")), rows.join("\n"));
  assert.ok(rows.some((row: string) => row.includes("ed25519.py") && row.includes("EdDSA")), rows.join("\n"));
  assert.ok(rows.some((row: string) => row.includes("paramiko_curve.py") && row.includes("ECDSA")), rows.join("\n"));
  const nested = output.observations.uses.filter((use: any) => use.file === "nested.py");
  assert.deepEqual(nested.map((use: any) => [use.line, use.operation, use.family]), [
    [7, "key-import", "EdDSA"],
    [8, "keygen", "RSA"],
  ]);
  const grouped = output.observations.uses.filter((use: any) => use.file === "grouped-import.py");
  assert.deepEqual(grouped.map((use: any) => [use.line, use.api]), [
    [11, "websocket-client.create_connection"],
    [12, "websocket-client.WebSocket"],
    [12, "websocket-client.WebSocket().connect"],
    [14, "websocket-client._app.WebSocketApp().run_forever"],
  ]);
  assert.ok(output.observations.uses.some((use: any) => String(use.file).endsWith("jwt_default.py") && use.proposed === "out_of_scope"));
  assert.ok(output.report.summary.languages.some((row: any) => row.language === "Python" && row.coverage === "semantic"));
  assert.ok(output.report.findings.some((finding: any) => String(finding.file).endsWith(".py") && finding.language === "Python"));
});

test("Rust off: .rs files are reported as not covered with their candidate counts", { skip }, () => {
  const output = run("../workflow.ts", "fixtures/pqc-cases", { output: "full", rust: "[]" });
  assert.deepEqual(output.coverage.languagesSkipped, ["rust"]);
  assert.deepEqual(output.coverage.notCovered.map((language: any) => language.language), ["Rust"]);
});

test("Rust receiver facts classify typed authentication methods, not local namesakes", { skip }, () => {
  const output = run("../workflow.ts", "fixtures/rust-receiver-facts", { output: "full" });
  const uses = output.observations.rustUses;
  const rows = uses.filter((use: any) => use.method).map((use: any) => [use.line, use.api, use.operation, use.protocol]);
  assert.deepEqual(rows, [
    [5, "webauthn_rs::prelude::Webauthn::start_passkey_authentication", "other", "WebAuthn"],
    [6, "webauthn_rs::prelude::Webauthn::finish_passkey_authentication", "verify", "WebAuthn"],
    [10, "opaque_ke::ServerLogin::finish", "key-agreement", "OPAQUE"],
  ], JSON.stringify(uses));
});

test("Rust resolves exact receiver types through wrappers, fields, trait objects and modeled results", { skip }, () => {
  const output = run("../workflow.ts", "fixtures/rust-type-projection", { output: "full" });
  const rows = output.observations.rustUses.filter((use: any) => use.method)
    .map((use: any) => [use.line, use.api, use.operation]);
  assert.deepEqual(rows, [
    [11, "p256::ecdsa::VerifyingKey::verify", "verify"],
    [15, "p256::ecdsa::VerifyingKey::verify", "verify"],
    [16, "p256::ecdsa::VerifyingKey::verify", "verify"],
    [17, "p256::ecdsa::VerifyingKey::verify", "verify"],
    [18, "p256::ecdsa::VerifyingKey::verify", "verify"],
    [21, "signature::Verifier::verify", "verify"],
    [25, "opaque_ke::ServerLogin::finish", "key-agreement"],
    [26, "opaque_ke::ServerLogin::finish", "key-agreement"],
    [33, "webauthn_rs::prelude::WebauthnBuilder::build", "other"],
    [34, "webauthn_rs::Webauthn::start_passkey_registration", "keygen"],
    [64, "rustls::client::WebPkiServerVerifier::verify_tls13_signature", "verify"],
  ], JSON.stringify(rows));
  assert.equal(output.observations.rustUses.find((use: any) => use.line === 21)?.family, "unknown");
});

test("rustls imports PEM private keys and links their exact callers, not PEM lookalikes", { skip }, () => {
  const output = run("../workflow.ts", "fixtures/rust-pem-import", { output: "full" });
  const api = "rustls::pki_types::PrivateKeyDer::from_pem_slice";
  const uses = output.observations.rustUses.filter((use: any) => use.operation === "key-import");
  assert.deepEqual(uses.map((use: any) => [use.line, use.api, use.family, use.algorithm, use.key_bits]), [
    [4, api, "unknown", null, null],
    [8, "load_key", "unknown", null, null],
    [12, api, "unknown", null, null],
  ]);
  assert.deepEqual(uses[1].localCaller.sinks.map((sink: any) => [sink.file, sink.line, sink.api]), [
    ["src/lib.rs", 4, api],
  ]);
  const findings = output.report.findings.filter((finding: any) => finding.operation === "key-import");
  assert.deepEqual(findings.map((finding: any) => [finding.line, finding.api]), [[4, api], [8, "load_key"], [12, api]]);
});

test("JS/TS tests keep syntax-only findings by default, with full analysis on request", { skip }, () => {
  const output = run("../workflow.ts", "fixtures/js-tests", { output: "full" });
  const findings = output.report.findings as any[];
  for (const file of ["__tests__/sign.js", "src/verify.spec.ts"]) {
    const found = findings.find((finding) => finding.file === file);
    assert.ok(found, file);
    assert.equal(found.line, 4);
    assert.equal(found.reach.status, "test-only");
    assert.match(found.how[0].what, /syntactic match in a JS\/TS test/);
  }
  assert.ok(findings.some((finding) => finding.file === "src/issue.js" && finding.reach.status !== "not-computed"));
  assert.ok(output.coverage.notRun.some((note: string) => note.includes("includeJsTests=true")));
  assert.equal(output.coverage.languages.filter((row: any) => row.coverage === "syntactic").reduce((n: number, row: any) => n + row.files, 0), 2);
  const full = run("../workflow.ts", "fixtures/js-tests", { output: "full", includeJsTests: "true" });
  assert.ok(full.coverage.languages.every((row: any) => row.coverage === "semantic"));
  assert.ok(full.report.findings.every((finding: any) => finding.reach.status !== "not-computed"));
});

test("local wrappers: call sites of a jose wrapper and a class wrapper over jsonwebtoken, chain capped at 2", { skip }, () => {
  const output = run("../workflow.ts", "fixtures/wrappers", { output: "full" });
  const findings = output.report.findings as any[];
  const sites = findings.filter((finding) => finding.wrapper?.role === "call-site");
  const via = (finding: any) => finding.wrapper.via as string;
  assert.ok(sites.some((finding) => via(finding).includes("via wrapper sign at") && finding.asset.family === "RSA"), JSON.stringify(sites.map((finding) => `${finding.file}:${finding.line} ${via(finding)} ${finding.asset.family}`)));
  assert.ok(sites.some((finding) => via(finding).includes("via wrapper issue at") && finding.asset.family === "ECDSA"), "ES256 at an issue() call site");
  assert.ok(sites.some((finding) => via(finding).includes("via wrapper JWT.encode at") && finding.asset.family === "RSA"), "class wrapper keeps the inner RS256 family");
  assert.ok(sites.every((finding) => finding.wrapper.chain.length <= 2 && finding.wrapper.chain.length >= 1));
  // A destructured call inside a wrapper is not that wrapper. The inner API stays on the call that reaches it.
  const sibling = findings.filter((finding) => finding.file === "src/sibling.js");
  const stamp = (line: number) => sibling.filter((finding) => finding.line === line).map((finding) => `${finding.api} ${finding.wrapper?.via ?? finding.wrapper?.role ?? "use"}`);
  assert.deepEqual(stamp(11), [], `validateDpop stamped ${stamp(11).join("; ")}`);
  assert.deepEqual(stamp(12), [], `certificateAuthorized stamped ${stamp(12).join("; ")}`);
  assert.ok(!stamp(13).some((row) => row.includes("via wrapper handler")), stamp(13).join("; "));
  assert.deepEqual(stamp(23), [], `validateDpop stamped ${stamp(23).join("; ")}`);
  assert.ok(stamp(13).some((row) => row.startsWith("jose.calculateJwkThumbprint") && row.includes("via wrapper checkBinding")), stamp(13).join("; "));
  assert.deepEqual(stamp(17), [], "a handler with other work is not a second crypto wrapper");
  assert.ok(stamp(24).some((row) => row.startsWith("jose.calculateJwkThumbprint") && row.includes("via wrapper checkBinding")), stamp(24).join("; "));
  const implementations = findings.filter((finding) => finding.wrapper?.role === "implementation");
  assert.ok(implementations.length >= 1, "the library call inside stays, linked");
  assert.equal(output.report.summary.findings.needs_validation, findings.filter((finding) => finding.verdict === "needs_validation" && finding.wrapper?.role !== "implementation").length);
  assert.ok(output.report.summary.languages.some((row: any) => row.language === "JavaScript" && row.coverage === "semantic"));
  assert.ok(output.report.summary.languages.some((row: any) => row.language === "Python" && row.coverage === "semantic"));
  assert.deepEqual(validateFindings(output.formats.findings, "findings", { checkRelated: true }), []);
  assert.equal(output.formats.cbom.specVersion, "1.6");
});

test("body-sink wrappers report calls across two hops, with the algorithm reaching each sink", { skip }, () => {
  const output = run("../workflow.ts", "fixtures/body-sink", { output: "full" });
  const findings = output.report.findings as { file: string; line: number; api: string; asset: { family: string; algorithm: string | null }; wrapper?: { role: string; via: string; chain: { name: string }[] } }[];
  const row = (finding: (typeof findings)[number]) => `${finding.file}:${finding.line} ${finding.api} ${finding.asset.family} ${finding.wrapper?.role ?? "use"} ${finding.wrapper?.via ?? ""}`;
  const shown = findings.map(row).join("\n");
  const sites = findings.filter((finding) => finding.wrapper?.role === "call-site");
  assert.deepEqual(sites.filter(({ file }) => file === "src/app.ts").map(({ line, asset, wrapper }) =>
    [line, asset.family, asset.algorithm, wrapper!.chain.map(({ name }) => name)]), [
    [12, "ECDSA", "ECDSA P-256 with SHA-256", ["audit", "signForAudit"]],
    [13, "RSA", "RSASSA-PKCS1-v1_5 with SHA-256", ["issue", "JWT.encode"]],
    [14, "RSA", "RSASSA-PKCS1-v1_5 with SHA-256", ["signForAudit"]],
  ], shown);
  assert.ok(sites.some((finding) => finding.file === "src/jwt.ts" && finding.asset.family === "RSA" && finding.wrapper?.via.includes("via wrapper JWT.encode")), shown);
  const implementation = (line: number) => findings.find((finding) => finding.file === "src/jwt.ts" && finding.line === line && finding.api === "jsonwebtoken.sign");
  assert.equal(implementation(12)?.wrapper?.role, "implementation", shown);
  assert.equal(implementation(27)?.wrapper?.role, "implementation", shown);
  assert.ok(implementation(22) && !implementation(22)?.wrapper, shown);
});

test("wrapper attribution stays inside callbacks, IIFEs and broad handlers", { skip }, () => {
  for (const params of [{ output: "full" }, { output: "full", includeJsTests: "true" }] as Record<string, string>[]) {
    const output = run("../workflow.ts", "fixtures/body-sink", params);
    const findings = output.report.findings.filter((f: any) => f.file === "tests/registrations.test.ts" && f.wrapper?.role === "call-site");
    assert.deepEqual(findings.map((f: any) => [f.line, f.wrapper.chain[0].name]), [
      [6, "JWT.encode"],  // inside an inline callback, not its registration
      [10, "JWT.encode"], // same callback also has a direct invocation below
      [15, "JWT.encode"], // inside the IIFE, not at the IIFE
      [20, "JWT.encode"], // inside a handler with control flow
      [26, "named"],      // an actual call to a one-hop delegate
    ]);
  }
});

test("returned IIFE results preserve crypto wrapper attribution", { skip }, () => {
  const { report, coverage } = run("../workflow.ts", "fixtures/inline-wrapper-results", { output: "full" });
  for (const errors of Object.values(coverage.failures)) assert.deepEqual(errors, []);
  const findings = report.findings.filter((f: any) => f.operation === "jwt-sign");
  const shown = JSON.stringify(findings.map((f: any) => [f.line, f.api, f.wrapper?.chain.map((link: any) => link.name)]));
  for (const [line, chain] of [[39, ["Session.issue", "sign"]], [40, ["Session.direct"]]] as const) {
    const site = findings.find((f: any) => f.line === line && f.wrapper?.role === "call-site");
    assert.deepEqual(site?.wrapper.chain.map((f: any) => f.name), chain, shown);
    assert.equal(site?.asset.family, "RSA", shown);
  }
  assert.ok(!findings.some((f: any) => f.line >= 41), shown);
});

test("helper-object calls keep their exact target and bound algorithm", { skip }, () => {
  const { report } = run("../workflow.ts", "fixtures/helper-objects", { output: "full" });
  const sites = report.findings.filter((f: any) => f.wrapper?.role === "call-site");
  assert.deepEqual(sites.map((f: any) => [f.line, f.operation, f.asset.family, f.asset.algorithm]), [
    [27, "jwt-sign", "ECDSA", "ECDSA P-256 with SHA-256"],
    [29, "jwt-sign", "ECDSA", "ECDSA P-256 with SHA-256"],
    [31, "jwt-sign", "RSA", "RSASSA-PKCS1-v1_5 with SHA-256"],
    [33, "jwt-sign", "RSA", "RSASSA-PSS with SHA-256"],
    // RS256 is the payload, not the algorithm. The callback-bound slot is unresolved.
    [40, "jwt-sign", "unknown", null],
    // A reused factory object can be overwritten; don't use its initializer as evidence.
    [51, "jwt-sign", "unknown", null],
  ]);
  assert.ok(!report.findings.some((f: any) => f.file === "index.js" &&
    [34, 35, 36, 37, 41].includes(f.line) && f.verdict !== "rejected"));
});

test("guarded wrappers lift modeled inputs and scope each exact invocation", { skip }, () => {
  const { report } = run("../workflow.ts", "fixtures/guarded-wrappers", { output: "full" });
  const at = (file: string, line: number) => report.findings.filter((f: any) => f.file === file && f.line === line);
  const callers = (line: number) => at("auth.js", line).filter((f: any) => f.wrapper?.role === "call-site");
  const found = report.findings.map((f: any) => [f.file, f.line, f.api, f.wrapper?.chain.map((link: any) => link.name), f.asset.family]);
  const shown = JSON.stringify(found);
  for (const line of [12, 23, 25, 26, 27, 28, 29, 35, 38, 51, 55, 61, 64]) assert.ok(callers(line).length, `missing auth.js:${line}: ${shown}`);
  for (const line of [22, 24, 30, 34, 43, 46, 53, 58, 66]) assert.deepEqual(callers(line), [], `unexpected auth.js:${line}: ${shown}`);
  assert.deepEqual(callers(23)[0]?.wrapper.chain.map((link: any) => link.name), ["authorize", "check"]);
  assert.ok(at("auth.js", 5).some((f: any) => f.wrapper?.role === "implementation"), shown);
  assert.ok(!at("spec.test.js", 4).length, shown);
  assert.equal(at("spec.test.js", 5)[0]?.asset.family, "RSA", shown);
  assert.ok(at("spec.test.js", 6).some((f: any) => f.wrapper?.role === "call-site"), shown);
  for (const line of [7, 8]) assert.ok(at("spec.test.js", line).some((f: any) => !f.wrapper && f.reach.status === "test-only"), shown);
});

test("key resolver return paths must agree at each wrapper invocation", { skip }, () => {
  const { report } = run("../workflow.ts", "fixtures/key-provenance", { output: "full" });
  const callers = report.findings.filter((f: any) => f.file === "auth.js" && f.line >= 16 &&
    f.api === "jose.compactVerify" && f.wrapper?.role === "call-site");
  assert.deepEqual(callers.map((f: any) => [f.line, f.wrapper.keyKind, f.asset.family, f.operation]), [
    [16, "asymmetric", "unknown", "jwt-verify"],
    [18, "unknown", "unknown", "jwt-verify"],
    [19, "unknown", "unknown", "jwt-verify"],
    [20, "unknown", "unknown", "jwt-verify"],
    [21, "asymmetric", "ECDSA", "jwt-verify"],
    [23, "unknown", "unknown", "jwt-verify"],
    [25, "asymmetric", "unknown", "jwt-verify"],
    [27, "asymmetric", "unknown", "jwt-verify"],
    [28, "unknown", "unknown", "jwt-verify"],
  ]);
  const internal = report.findings.filter((f: any) => f.file === "inside.ts" &&
    f.api === "jose.compactVerify" && f.wrapper?.role === "call-site");
  assert.deepEqual(internal.map((f: any) => [f.line, f.wrapper.keyKind, f.wrapper.chain.map((link: any) => link.name)]), [
    [12, "unknown", ["verify"]],
    [17, "asymmetric", ["authorize", "verify"]],
  ]);
});

test("TryFrom on a non-key type, a local crate-name function, an HMAC secret, and openssl version/rand are not findings", { skip }, () => {
  const output = run("../workflow.ts", "fixtures/precision", { output: "full" });
  const uses = (output.observations.rustUses as any[]).map((use) => `${use.file}:${use.line} ${use.api} ${use.operation} ${use.proposed} ${use.family}`);
  const findings = (output.report.findings as any[]).map((finding) => `${finding.file}:${finding.line} ${finding.api}`);
  const shown = [...uses, ...findings].join("\n");
  assert.ok(!shown.includes("Space::try_from"), shown);
  assert.ok(!shown.includes("Status::try_from"), shown);
  assert.ok(!shown.includes("ServerName::try_from"), shown);
  assert.ok(!shown.includes("DnsName::try_from"), shown);
  assert.ok(uses.some((row: string) => row.includes("KeyPair::try_from") && row.includes("key-import")), shown);
  assert.ok(uses.some((row: string) => row.includes("KeyPair::from_pem") && row.includes("key-import") && !row.includes("out_of_scope")), shown);
  assert.ok(findings.some((row: string) => row.includes("KeyPair::from_pem")), shown);
  assert.ok(!uses.some((row: string) => row.includes("local_name.rs") && !row.includes("Ed25519")), shown);
  assert.ok(!findings.some((row: string) => row.includes("local_name.rs") && !row.includes("Ed25519")), shown);
  assert.ok(uses.some((row: string) => row.includes("Ed25519KeyPair")), shown);
  assert.ok(!uses.some((row: string) => /local_ring\.rs:\d+ \S+ ring$/.test(row)), shown);
  assert.ok(uses.some((row: string) => row.includes("ring::signature::UnparsedPublicKey::new")), shown);
  assert.ok(uses.some((row: string) => row.includes("from_secret") && row.includes("out_of_scope")), shown);
  assert.ok(!findings.some((row: string) => row.includes("from_secret")), shown);
  assert.ok(findings.some((row: string) => row.includes("from_rsa_pem")), shown);
  assert.ok(findings.some((row: string) => row.includes("scripts/keys.sh") && row.includes("openssl genrsa")), shown);
  assert.ok(!findings.some((row: string) => /openssl (version|rand)\b/.test(row)), shown);
});

test("russh decode_secret_key from a grouped import, inside a closure, is the call at that line", { skip }, () => {
  const output = run("../workflow.ts", "fixtures/russh-decode", { output: "full" });
  const uses = (output.observations.rustUses as any[]).map((use) => `${use.file}:${use.line} ${use.api}`);
  assert.ok(uses.some((row: string) => row.includes("keys.rs:7") && row.includes("russh::keys::decode_secret_key")), uses.join("\n"));
  assert.ok(uses.some((row: string) => row.includes("keys.rs:8") && row.includes("russh::keys::load_secret_key")), uses.join("\n"));
  const finding = (output.report.findings as any[]).find((item) => item.file?.endsWith("keys.rs") && item.line === 7);
  assert.equal(finding?.api, "russh::keys::decode_secret_key");
});

test("own-class sign/encrypt is not a finding; a modeled type is; an unresolved receiver is unchanged", { skip }, () => {
  const output = run("../workflow.ts", "fixtures/receivers", { output: "full" });
  const uses = (output.observations.uses as any[]).map((use) => `${use.file} ${use.api} ${use.proposed}`);
  assert.ok(!uses.some((row: string) => row.startsWith("local.")), uses.join("\n"));
  assert.ok(uses.some((row: string) => row.includes("modeled.py") && row.includes("Ed25519PrivateKey().sign")), uses.join("\n"));
  assert.ok(uses.some((row: string) => row.includes("modeled.ts") && row.includes("signMessage")), uses.join("\n"));
  const nodeTypes = output.observations.uses.filter((use: any) => use.file === "node-types.ts").map((use: any) => use.api);
  assert.deepEqual(nodeTypes.sort(), [
    "node:crypto.KeyObject().export",
    "node:crypto.X509Certificate().checkPrivateKey",
    "node:crypto.X509Certificate().publicKey",
    "node:crypto.X509Certificate().verify",
    "node:tls.TLSSocket().getPeerX509Certificate",
  ]);
  assert.ok(!uses.some((row: string) => row.startsWith("unknown.")), uses.join("\n"));
  const lookalikes = (output.observations.lookalikes as any[]).map((item) => `${item.file}:${item.name}`);
  assert.ok(!lookalikes.some((row: string) => row.startsWith("local.")), lookalikes.join("\n"));
  assert.ok(lookalikes.some((row: string) => row.startsWith("unknown.js:sign")), lookalikes.join("\n"));
  assert.ok(lookalikes.some((row: string) => row.startsWith("unknown.js:encrypt")), lookalikes.join("\n"));
  assert.ok(!output.report.findings.some((finding: any) => String(finding.file).startsWith("local.")));
  assert.ok(output.report.findings.some((finding: any) => String(finding.file) === "modeled.ts"));
  assert.ok(output.report.findings.some((finding: any) => String(finding.file) === "modeled.py"));
});

test("tier-2 models distinguish an omitted default from conditional Rust defaults", { skip }, () => {
  const output = run("../workflow.ts", "fixtures/tier2", { output: "full" });
  const findings = output.report.findings as any[];
  const listed = findings.map((finding) => `${finding.file} ${finding.api} ${finding.asset?.family}/${finding.asset?.parameters}`).join("\n");
  const hit = (file: string, api: string) => findings.find((finding) => String(finding.file).endsWith(file) && String(finding.api).includes(api));
  const curve = hit("use.ts", "elliptic.ec");
  const omitted = hit("use.ts", "node-jose.JWK.createKey");
  const py = hit("use.py", "rsa.newkeys");
  const oidc = hit("use.rs", "IdTokenVerifier::new_public_client");
  const dtls = hit("use.rs", "RTCPeerConnection::new");
  assert.ok(curve, listed);
  assert.equal(curve.asset.family, "ECDSA");
  assert.equal(curve.asset.parameters, "P-256");
  assert.ok(omitted, listed);
  assert.equal(omitted.asset.family, "RSA");
  assert.equal(omitted.asset.key_bits, 2048);
  assert.ok(omitted.blockers.some((blocker: string) => /library default/i.test(blocker)));
  assert.ok(py, listed);
  assert.equal(py.language, "Python");
  assert.equal(py.asset.family, "RSA");
  assert.ok(oidc, listed);
  assert.equal(oidc.language, "Rust");
  assert.equal(oidc.operation, "other");
  assert.equal(oidc.asset.family, "unknown");
  assert.equal(oidc.asset.algorithm, null);
  assert.ok(oidc.blockers.some((blocker: string) => /allow-list.*default RS256/.test(blocker)), oidc.blockers);
  assert.ok(dtls, listed);
  assert.equal(dtls.language, "Rust");
  assert.equal(dtls.asset.family, "unknown");
  assert.equal(dtls.asset.algorithm, null);
  assert.equal(dtls.asset.key_bits, null);
  assert.ok(dtls.blockers.some((blocker: string) => /With none configured.*ECDSA P-256/.test(blocker)), dtls.blockers);
});

test("two runs give the same output", { skip }, () => {
  const a = run("../workflow.ts", "fixtures/pqc-cases", { output: "full" });
  const b = run("../workflow.ts", "fixtures/pqc-cases", { output: "full" });
  assert.equal(JSON.stringify(a), JSON.stringify(b));
});

test("a second applied run updates changed report files in place", { skip }, (t) => {
  const target = mkdtempSync(join(tmpdir(), "pqc-report-rerun-"));
  t.after(() => rmSync(target, { recursive: true, force: true }));
  cpSync(new URL("./fixtures/reach-cases/", import.meta.url), target, { recursive: true });
  const first = run("../workflow.ts", target, { output: "full" }, {}, true);
  assert.deepEqual([...first.report.written].sort(), FILES);
  const bom = join(target, "pqc-report/cbom.json");
  assert.equal(JSON.parse(readFileSync(bom, "utf8")).metadata.timestamp, undefined);

  const second = run("../workflow.ts", target, { output: "full", asOf: "2026-01-01" }, {}, true);
  assert.ok(second.report.written.includes("pqc-report/cbom.json"));
  assert.ok(second.report.written.includes("pqc-report/REPORT.md"));
  assert.ok(!second.report.written.includes("pqc-report/report.html"));
  assert.match(JSON.parse(readFileSync(bom, "utf8")).metadata.timestamp, /^2026-01-01T/);
  assert.match(readFileSync(join(target, "pqc-report/REPORT.md"), "utf8"), /2026-01-01/);
});
