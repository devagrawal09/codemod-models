// openssl / ssh-keygen command lines, without the engine.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";
import { assemble } from "../../crypto-inventory/1/src/assemble.ts";
import { finalize } from "../../crypto-inventory/1/src/formats.ts";
import { commandUses, isCommandFile } from "../src/commands.ts";
import { mergeObservations } from "../src/embedded-scripts.ts";
import { buildReport, reviewOverlay } from "../src/report.ts";

const require = createRequire(import.meta.url);
const { validateFindings } = require("./upstream-6f636d23/validate-findings.cjs");

const at = (file: string, text: string) => commandUses(file, text).map((use) => `${use.line} ${use.tool} ${use.operation} ${use.family}/${use.algorithm}/${use.key_bits} ${use.proposed}`);

test("shell: genrsa, req -newkey, ecparam, dgst, variable openssl, ssh-keygen; version, rand, comments and apt are not findings", () => {
  const text = [
    "#!/bin/sh",
    "openssl genrsa -out key.pem 2048",
    "openssl req -newkey rsa:4096 -nodes -keyout k.pem -out r.pem",
    "openssl ecparam -name prime256v1 -genkey -out ec.pem",
    "openssl dgst -sha1 -sign key.pem file.bin",
    '"${openssl}" ca -in r.pem -out cert.pem',
    "openssl version",
    '"${openssl}" version',
    "openssl rand -hex 16",
    "openssl rand -base64 32",
    "# openssl genrsa 1024",
    "apt-get install -y openssl",
    "ssh-keygen -t rsa -b 4096 -f id_rsa -N \"\"",
    "ssh-keygen -t ecdsa -b 384 -f id_ecdsa -N \"\"",
    "ssh-keygen -t ed25519 -f id_ed -N \"\"",
  ].join("\n");
  assert.deepEqual(at("scripts/cert.sh", text), [
    "2 openssl keygen RSA/RSA/2048 confirmable",
    "3 openssl keygen RSA/RSA/4096 confirmable",
    "4 openssl keygen ECDSA/ECDSA P-256/256 confirmable",
    "5 openssl sign unknown/null/null needs_validation",
    "6 openssl sign unknown/null/null needs_validation",
    "13 ssh-keygen keygen RSA/RSA/4096 confirmable",
    "14 ssh-keygen keygen ECDSA/ECDSA P-384/384 confirmable",
    "15 ssh-keygen keygen EdDSA/Ed25519/256 confirmable",
  ]);
  const dgst = commandUses("scripts/cert.sh", text).find((use) => use.line === 5);
  assert.equal(dgst?.parameters, "SHA-1");
  assert.equal(dgst?.operation, "sign");
  assert.match(dgst?.api ?? "", /openssl dgst -sha1 -sign/);
  assert.equal(commandUses("scripts/cert.sh", text).every((use) => use.evidence_level === "command"), true);
});

test("Dockerfile RUN, Makefile recipes and CI YAML run: steps, including a block scalar", () => {
  assert.deepEqual(at("Dockerfile", "FROM alpine\nRUN openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out key.pem\nRUN apt-get install -y openssl && openssl req -newkey ec -pkeyopt ec_paramgen_curve:secp384r1 -nodes -keyout ec.pem\n"), [
    "2 openssl keygen RSA/RSA/2048 confirmable",
    "3 openssl keygen ECDSA/ECDSA P-384/384 confirmable",
  ]);
  assert.deepEqual(at("Dockerfile", 'RUN ["openssl", "genrsa", "2048"]\n'), ["1 openssl keygen RSA/RSA/2048 confirmable"]);
  const make = "certs:\n\topenssl genrsa 2048\n\tssh-keygen -t ed25519 -f id -N \"\"\nOPENSSL = openssl\n";
  assert.deepEqual(at("Makefile", make), ["2 openssl keygen RSA/RSA/2048 confirmable", "3 ssh-keygen keygen EdDSA/Ed25519/256 confirmable"]);
  const yaml = ["name: ci", "jobs:", "  build:", "    steps:", "      - run: openssl genrsa 2048", "      - name: cert", "        run: |", "          openssl ecparam -name prime256v1 -genkey -out ec.pem", "          ssh-keygen -t rsa -b 2048 -f id -N \"\"", "# openssl genrsa 1024", "tool: openssl"].join("\n");
  assert.deepEqual(at(".github/workflows/ci.yml", yaml), [
    "5 openssl keygen RSA/RSA/2048 confirmable",
    "8 openssl keygen ECDSA/ECDSA P-256/256 confirmable",
    "9 ssh-keygen keygen RSA/RSA/2048 confirmable",
  ]);
  assert.equal(isCommandFile("src/app.ts"), false);
  assert.equal(commandUses("README.md", "openssl genrsa 2048\n").length, 0);
});

test("openssl req with -newkey and -x509 creates a key as well as signing", () => {
  const text = [
    "openssl req -newkey ec -pkeyopt ec_paramgen_curve:secp384r1 -x509 -keyout key.pem -out cert.pem",
    "openssl req -newkey rsa:4096 -x509 -keyout key.pem -out cert.pem",
    "openssl req -x509 -key existing.pem -out cert.pem",
    "openssl req -help -newkey rsa:4096 -x509",
  ].join("\n");
  const findings = commandUses("certs.sh", text);
  assert.deepEqual(findings.map(({ line, operation, family, key_bits }) => [line, operation, family, key_bits]), [
    [1, "sign", "ECDSA", 384], [1, "keygen", "ECDSA", 384],
    [2, "sign", "RSA", 4096], [2, "keygen", "RSA", 4096],
    [3, "sign", "unknown", null],
  ]);
});

test("cert inspection and key fingerprints are not issuance or key generation", () => {
  const text = [
    "openssl x509 -noout -subject -nameopt RFC2253",
    "openssl x509 -in cert.pem -outform DER -out cert.der",
    "openssl x509 -noout -pubkey -in cert.pem",
    "openssl x509 -req -in req.pem -CA ca.pem -CAkey ca.key -noout -subject",
    "openssl x509 -in cert.pem -signkey key.pem",
    "openssl x509 -in '-key' -noout -text",
    "openssl x509 -help",
    "printf '%s\\n' 'openssl x509 -noout -subject'",
    "ssh-keygen -lf -",
    "ssh-keygen -lv -E sha256 -f id.pub",
    "ssh-keygen -t ed25519 -N '-l' -f id",
  ].join("\n");
  assert.deepEqual(commandUses("cert.sh", text).map(({ line, operation }) => [line, operation]), [
    [1, "cert-parse"], [2, "cert-parse"], [3, "key-export"], [4, "sign"], [5, "sign"], [6, "cert-parse"],
    [9, "other"], [10, "other"], [11, "keygen"],
  ]);
});

test("a command finding has the same shape as a code finding, with evidence_level command", () => {
  const commands = commandUses("scripts/cert.sh", "openssl genrsa 2048\nopenssl nosuch -flag\n");
  const output = assemble({
    scanner: "test",
    scope: { kind: "repository", name: "app", unit: "repo/app" },
    params: { include: ["**/*"], ts: [], tsx: [], js: [], rust: [], walk: ["."] },
    listing: { all: ["scripts/cert.sh"], found: [] },
    text: { outputs: [{ file: "scripts/cert.sh", candidates: [], suppressed: 0, commands: [] }], failures: [] },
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
  const findings = built.view.filter((finding) => finding.file === "scripts/cert.sh");
  assert.equal(findings.length, 2);
  assert.equal(findings[0]!.evidence_level, "command");
  assert.equal(findings[0]!.kind, "command");
  assert.equal(findings[0]!.asset.family, "RSA");
  assert.equal(findings[0]!.asset.key_bits, 2048);
  assert.equal(findings[0]!.reach.status, "not-computed");
  assert.equal(findings[1]!.asset.family, "unknown");
  assert.match(findings[1]!.api, /openssl nosuch/);
  const cbom = JSON.parse(built.files["pqc-report/cbom.json"]!);
  assert.equal(cbom.specVersion, "1.6");
  const rsa = cbom.components.find((component: { name: string }) => component.name.includes("RSA"));
  assert.equal(rsa.properties.find((property: { name: string }) => property.name === "pqc-audit:evidence_level").value, "command");
  assert.ok(rsa.evidence.occurrences.some((item: { location: string; line: number }) => item.location === "scripts/cert.sh" && item.line === 1));
  const factory = done.findings.find((record: { evidence: { ref: string; line: number }[] }) => record.evidence[0]!.line === 1);
  assert.equal(factory.evidence_level, "code", "Factory schema has no command level; the report carries it");
  assert.deepEqual(validateFindings(done.findings, "findings", { checkRelated: true }), []);
});
