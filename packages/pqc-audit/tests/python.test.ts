// Python sample files → expected findings, without the engine. The classifier is src/python.ts.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { assemble } from "../../crypto-inventory/1/src/assemble.ts";
import { finalize } from "../../crypto-inventory/1/src/formats.ts";
import { cryptography } from "../../cryptography/51/src/index.ts";
import { paramiko } from "../../paramiko/5/src/index.ts";
import { pyjwt } from "../../pyjwt/2/src/index.ts";
import { websocketClient } from "../../websocket-client/1/src/index.ts";
import { buildReport, languageCoverage, reviewOverlay } from "../src/report.ts";
import { auditSource, extractPython, liveUses } from "../src/python.ts";

const libraries = [...pyjwt().security(), ...cryptography().security(), ...paramiko().security()];
const source = (name: string) => readFileSync(new URL(`fixtures/python/${name}`, import.meta.url), "utf8");
const scan = (name: string) => auditSource(name, source(name), libraries);
const row = (use: { line: number; api: string; proposed: string; family: string; algorithm: string | null; key_bits: number | null }) =>
  `${use.line} ${use.api} ${use.proposed} ${use.family}/${use.algorithm}/${use.key_bits}`;

test("import alias: jwt.encode with algorithm=RS256", () => {
  const uses = liveUses(scan("jwt_alias.py"));
  assert.deepEqual(uses.map(row), ["4 pyjwt.encode needs_validation RSA/RSASSA-PKCS1-v1_5 with SHA-256/null"]);
  assert.equal(uses[0]!.resolution.via, "import");
  assert.equal(uses[0]!.reach.status, "unknown");
});

test("omitted algorithm is the library default, not a passed value we could not read", () => {
  const all = scan("jwt_default.py");
  assert.equal(all.uses.length, 1);
  assert.equal(all.uses[0]!.proposed, "out_of_scope");
  assert.equal(all.uses[0]!.family, "symmetric");
  assert.match(all.uses[0]!.algorithmSource.how, /HS256|symmetric|no algorithm/);
  assert.deepEqual(liveUses(all), []);
});

test("from-import alias and a dict option path: headers alg wins", () => {
  const uses = liveUses(scan("jwt_from.py"));
  assert.deepEqual(uses.map(row), ["4 pyjwt.encode confirmable ECDSA/ECDSA P-256 with SHA-256/256"]);
  assert.equal(uses[0]!.callee, "sign_jwt");
});

test("parenthesized from-imports resolve aliases and preserve import lines across comments", () => {
  const name = "grouped-import.py";
  const text = source(name);
  const { calls } = extractPython(name, text);
  const rows = calls.map(({ callee, fullPath, importLine }) => [callee, fullPath, importLine]);
  assert.deepEqual(rows, [
    ["create_connection", "websocket.create_connection", 1],
    ["Socket", "websocket.WebSocket", 1],
    ["Socket().connect", "websocket.WebSocket().connect", 1],
    ["App", "websocket._app.WebSocketApp", 6],
    ["app.run_forever", "websocket._app.WebSocketApp().run_forever", null],
    ["local_connect", null, null],
    ["pretend", null, null],
  ]);
  const uses = liveUses(auditSource(name, text, websocketClient().security()));
  assert.deepEqual(uses.map(({ line, api, operation }) => [line, api, operation]), [
    [11, "websocket-client.create_connection", "tls-config"],
    [12, "websocket-client.WebSocket", "tls-config"],
    [12, "websocket-client.WebSocket().connect", "tls-config"],
    [14, "websocket-client._app.WebSocketApp().run_forever", "tls-config"],
  ]);
});

test("from-import and a method on the value the call made: Ed25519", () => {
  const uses = liveUses(scan("ed25519.py"));
  assert.deepEqual(uses.map(row), [
    "5 cryptography.hazmat.primitives.asymmetric.ed25519.Ed25519PrivateKey.generate confirmable EdDSA/Ed25519/256",
    "6 cryptography.hazmat.primitives.asymmetric.ed25519.Ed25519PrivateKey.generate().sign confirmable EdDSA/Ed25519/256",
  ]);
  assert.match(uses[1]!.api, /\.generate\(\)\.sign$/);
});

test("module attribute access: rsa.generate_private_key key_size is the key size", () => {
  const uses = liveUses(scan("rsa_size.py"));
  assert.deepEqual(uses.map(row), ["4 cryptography.hazmat.primitives.asymmetric.rsa.generate_private_key confirmable RSA/RSA/2048"]);
});

test("model result types compose through calls and assignments without flattening to the first maker", () => {
  const uses = liveUses(auditSource("chains.py", [
    "from cryptography.hazmat.primitives.asymmetric.ec import EllipticCurvePrivateKey as SecretKey",
    "from cryptography.hazmat.primitives.asymmetric import ec",
    "def typed(key: SecretKey):",
    "    key.public_key().public_numbers().public_key().public_numbers()",
    "    p = key.public_key()",
    "    numbers = p.public_numbers()",
    "    numbers.public_key().public_numbers()",
    "def generated():",
    "    ec.generate_private_key(ec.SECP384R1()).public_key().public_numbers()",
    "class LocalKey:",
    "    def public_key(self):",
    "        return self",
    "    def public_numbers(self):",
    "        return (1, 2)",
    "def local(key: LocalKey):",
    "    key.public_key().public_numbers()",
    "    LocalKey().public_key().public_numbers()",
  ].join("\n"), libraries));
  assert.deepEqual(uses.filter((use) => use.api.endsWith(".public_numbers")).map((use) =>
    [use.line, use.operation, use.family, use.key_bits]), [
    [4, "key-export", "ECDSA", null],
    [4, "key-export", "ECDSA", null],
    [6, "key-export", "ECDSA", null],
    [7, "key-export", "ECDSA", null],
    [9, "key-export", "ECDSA", 384],
  ]);
  assert.ok(!uses.some((use) => use.line >= 10));
});

test("omitted curve is the default; a passed bits does not take the default", () => {
  const uses = liveUses(scan("paramiko_curve.py"));
  assert.deepEqual(uses.map(row), [
    "5 paramiko.ECDSAKey.generate needs_validation ECDSA/ECDSA P-256/256",
    "8 paramiko.ECDSAKey.generate confirmable ECDSA/ECDSA P-384/384",
  ]);
  assert.match(uses[0]!.algorithmSource.how, /SECP256R1|P-256|default/);
});

test("a passed algorithm that is not a known name does not take the omitted-argument default", () => {
  const uses = liveUses(scan("jwt_passed.py"));
  assert.equal(uses.length, 1);
  assert.equal(uses[0]!.proposed, "needs_validation");
  assert.equal(uses[0]!.family, "unknown");
  assert.ok(!uses[0]!.algorithmSource.how.toLowerCase().includes("hs256"));
});

test("a local function named sign is not a crypto call", () => {
  assert.deepEqual(scan("not_crypto.py").uses, []);
});

test("Python uses are findings in REPORT.md, findings.json and cbom.json, and the coverage table", () => {
  const py = scan("ed25519.py");
  const out = assemble({
    scanner: "test",
    scope: { kind: "repository", name: "py", unit: "repo/py" },
    params: { include: ["**/*"], ts: [], tsx: [], js: [], rust: [], walk: ["."] },
    listing: { all: ["ed25519.py"], found: [] },
    text: { outputs: [{ file: "ed25519.py", candidates: [], suppressed: 0, commands: [] }], failures: [] },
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
  out.observations.uses.push(...(liveUses(py) as never[]));
  (out.coverage as { languages?: ReturnType<typeof languageCoverage> }).languages = languageCoverage({ files: ["ed25519.py"], read: ["ed25519.py"], semantic: ["ed25519.py"], candidates: [], pythonSemantic: true });
  const review = { source: null, data: null, error: null };
  const overlay = reviewOverlay(review, out.scope.unit);
  const done = finalize([{ name: out.scope.name, output: out }], { review: overlay });
  const built = buildReport({ output: out, done, review, overlay, asOf: null });
  assert.equal(built.view.filter((finding) => finding.file === "ed25519.py").length, 2);
  assert.ok(built.view.every((finding) => finding.language === "Python"));
  assert.ok(built.view.every((finding) => finding.reach.status === "not-computed"));
  assert.match(built.files["pqc-report/REPORT.md"]!, /ed25519\.py:6/);
  assert.match(built.files["pqc-report/REPORT.md"]!, /\| Python \| semantic \(symbols, dataflow, call graph\) \|/);
  const findings = JSON.parse(built.files["pqc-report/findings.json"]!);
  assert.ok(findings.findings.some((finding: { file: string; api: string }) => finding.file === "ed25519.py" && finding.api.includes("sign")));
  const cbom = JSON.parse(built.files["pqc-report/cbom.json"]!);
  assert.ok(cbom.components.some((component: { evidence: { occurrences: { location: string }[] } }) => component.evidence.occurrences.some((item) => item.location === "ed25519.py")));
  assert.equal(done.findings.filter((record: { evidence?: { ref: string }[] }) => record.evidence?.[0]?.ref === "ed25519.py").length, 2);
});
