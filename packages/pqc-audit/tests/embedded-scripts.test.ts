// Svelte / Vue script blocks, without the engine. The walker is the same one the workflow
// calls after parse(); these tests hand it a tree of the TypeScript grammar's node kinds.
import assert from "node:assert/strict";
import { test } from "node:test";
import { assemble } from "../../crypto-inventory/1/src/assemble.ts";
import { finalize } from "../../crypto-inventory/1/src/formats.ts";
import { annotateSyntactic, extractScriptBlocks, librariesFor, matchScript, mergeObservations, type SyntaxNode } from "../src/embedded-scripts.ts";
import { languageCoverage, buildReport, reviewOverlay } from "../src/report.ts";

class Node implements SyntaxNode {
  k: string;
  t: string;
  fields: Record<string, Node | null>;
  kids: Node[];
  line: number;
  enclosing: Node | null = null;
  constructor(k: string, t: string, fields: Record<string, Node | null> = {}, kids: Node[] = [], line = 0) {
    this.k = k;
    this.t = t;
    this.fields = fields;
    this.kids = kids;
    this.line = line;
    for (const child of kids) child.enclosing = this;
  }
  kind() {
    return this.k;
  }
  text() {
    return this.t;
  }
  field(name: string) {
    return this.fields[name] ?? null;
  }
  children() {
    return this.kids;
  }
  parent() {
    return this.enclosing;
  }
  equals(other: SyntaxNode) {
    return this === other;
  }
  isNamed() {
    return true;
  }
  range() {
    return { start: { line: this.line, index: this.line } };
  }
  findAll(query: { rule: { kind: string } }): SyntaxNode[] {
    const out: Node[] = [];
    const walk = (node: Node) => {
      if (node.k === query.rule.kind) out.push(node);
      for (const child of node.kids) walk(child);
    };
    walk(this);
    return out;
  }
}

const id = (name: string, line = 0) => new Node("identifier", name, {}, [], line);
const prop = (name: string) => new Node("property_identifier", name);
const str = (value: string) => new Node("string", `'${value}'`, {}, [new Node("string_fragment", value)]);
const num = (value: number) => new Node("number", String(value));
const member = (object: Node, property: string) => new Node("member_expression", `${object.text()}.${property}`, { object, property: prop(property) }, [object, prop(property)]);
const pair = (key: string, value: Node) => {
  const name = prop(key);
  return new Node("pair", "", { key: name, value }, [name, value]);
};
const obj = (pairs: Node[]) => new Node("object", "", {}, pairs);
const call = (fn: Node, args: Node[], line: number) => {
  const argumentsNode = new Node("arguments", "", {}, args);
  return new Node("call_expression", "", { function: fn, arguments: argumentsNode }, [fn, argumentsNode], line);
};
const program = (kids: Node[]) => new Node("program", "", {}, kids);

const libs = () => librariesFor([], "App.svelte");
const row = (use: { line: number; api: string; family: string; algorithm: string | null; key_bits: number | null; proposed: string }) => `${use.line} ${use.api} ${use.proposed} ${use.family}/${use.algorithm}/${use.key_bits}`;

test("extracts script and script lang=ts, maps the block onto the component file, skips json and css", () => {
  const svelte = "<template>\n</template>\n<script lang=\"ts\">\n  crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-384' }, true, ['sign'])\n</script>\n";
  const blocks = extractScriptBlocks(svelte);
  assert.equal(blocks.length, 1);
  assert.equal(blocks[0]!.lang, "ts");
  assert.equal(blocks[0]!.line, 3);
  assert.match(blocks[0]!.source, /generateKey/);
  const vue = "<script setup lang=\"ts\">\nimport { sign } from \"jsonwebtoken\";\n</script>\n<script type=\"application/json\">\n{ \"name\": \"ECDSA\" }\n</script>\n<script lang=\"css\">\n.a { color: red }\n</script>\n";
  const vueBlocks = extractScriptBlocks(vue);
  assert.equal(vueBlocks.length, 1);
  assert.equal(vueBlocks[0]!.lang, "ts");
  assert.match(vueBlocks[0]!.source, /jsonwebtoken/);
  assert.equal(extractScriptBlocks("<script>const n = 1</script>").length, 1);
});

test("literal crypto.subtle.generateKey in a script block is an ECDSA P-384 finding on the component line", () => {
  const fn = member(member(id("crypto"), "subtle"), "generateKey");
  const root = program([call(fn, [obj([pair("name", str("ECDSA")), pair("namedCurve", str("P-384"))])], 1)]);
  const uses = matchScript(root, libs(), { file: "App.svelte", lineOffset: 3 });
  assert.deepEqual(uses.map(row), ["4 WebCrypto.crypto.subtle.generateKey confirmable ECDSA/ECDSA P-384/384"]);
  assert.equal(uses[0]!.resolution.via, "syntactic");
  assert.match(uses[0]!.algorithmSource.how, /not in the semantic index/);
});

test("an import in the block resolves against the model; a local shadow and a non-literal stay honest; digest is not a finding", () => {
  const spec = new Node("import_specifier", "sign", { name: id("sign") }, [id("sign")]);
  const named = new Node("named_imports", "", {}, [spec]);
  const clause = new Node("import_clause", "", {}, [named]);
  const source = new Node("string", '"jsonwebtoken"', {}, [new Node("string_fragment", "jsonwebtoken")]);
  const stmt = new Node("import_statement", 'import { sign } from "jsonwebtoken"', { source }, [clause, source]);
  const sign = call(id("sign"), [id("payload"), id("key"), obj([pair("algorithm", str("RS256"))])], 2);
  const imported = matchScript(program([stmt, sign]), libs(), { file: "Widget.vue", lineOffset: 1 });
  assert.equal(imported.length, 1);
  assert.equal(imported[0]!.api, "jsonwebtoken.sign");
  assert.equal(imported[0]!.family, "RSA");
  assert.equal(imported[0]!.algorithm, "RSASSA-PKCS1-v1_5 with SHA-256");
  assert.equal(imported[0]!.proposed, "needs_validation");
  assert.equal(imported[0]!.resolution.module, "jsonwebtoken");

  const shadowed = new Node("variable_declarator", "const crypto = {}", { name: id("crypto"), value: obj([]) }, [id("crypto"), obj([])]);
  const localCall = call(member(member(id("crypto"), "subtle"), "generateKey"), [obj([pair("name", str("ECDSA")), pair("namedCurve", str("P-384"))])], 1);
  assert.equal(matchScript(program([shadowed, localCall]), libs(), { file: "App.svelte", lineOffset: 1 }).length, 0);

  const dynamic = call(member(member(id("crypto"), "subtle"), "generateKey"), [id("alg")], 0);
  const open = matchScript(program([dynamic]), libs(), { file: "App.svelte", lineOffset: 1 });
  assert.equal(open.length, 1);
  assert.equal(open[0]!.family, "unknown");

  const digest = call(member(member(id("crypto"), "subtle"), "digest"), [str("SHA-256")], 0);
  assert.equal(matchScript(program([digest]), libs(), { file: "App.svelte", lineOffset: 1 }).length, 0);
});

test("a require of node:crypto is matched on the literal key type and size", () => {
  const req = call(id("require"), [str("node:crypto")], 0);
  const decl = new Node("variable_declarator", "", { name: id("crypto"), value: req }, [id("crypto"), req]);
  const gen = call(member(id("crypto"), "generateKeyPairSync"), [str("rsa"), obj([pair("modulusLength", num(2048))])], 1);
  const uses = matchScript(program([decl, gen]), libs(), { file: "Key.svelte", lineOffset: 2 });
  assert.deepEqual(uses.map(row), ["3 node:crypto.generateKeyPairSync confirmable RSA/RSA key pair/2048"]);
});

test("coverage says Svelte: syntactic, and the finding is a normal record on the component file", () => {
  const rows = languageCoverage({ files: ["App.svelte", "Widget.vue", "src/a.ts"], read: ["App.svelte", "Widget.vue", "src/a.ts"], semantic: ["src/a.ts"], candidates: [], jsSemantic: true, rustSemantic: true });
  assert.deepEqual(rows.map((row) => `${row.language} ${row.coverage}`), ["TypeScript semantic", "Svelte syntactic", "Vue syntactic"]);

  const fn = member(member(id("crypto"), "subtle"), "generateKey");
  const uses = matchScript(program([call(fn, [obj([pair("name", str("ECDSA")), pair("namedCurve", str("P-384"))])], 1)]), libs(), { file: "App.svelte", lineOffset: 3 });
  const output = assemble({
    scanner: "test",
    scope: { kind: "repository", name: "app", unit: "repo/app" },
    params: { include: ["**/*"], ts: [], tsx: [], js: [], rust: [], walk: ["."] },
    listing: { all: ["App.svelte"], found: [] },
    text: { outputs: [{ file: "App.svelte", candidates: [{ pattern: "crypto-api", family: "unknown", file: "App.svelte", line: 4 }], suppressed: 0, commands: [] }], failures: [] },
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
  mergeObservations(output, { uses, commands: [] });
  const overlay = reviewOverlay({ source: null, data: null, error: null }, "repo/app");
  const done = finalize([{ name: "app", output }], { review: overlay });
  annotateSyntactic(done.findings, uses);
  const built = buildReport({ output, done, review: { source: null, data: null, error: null }, overlay, asOf: null });
  const finding = built.view.find((item) => item.file === "App.svelte");
  assert.ok(finding);
  assert.equal(finding!.line, 4);
  assert.equal(finding!.language, "Svelte");
  assert.equal(finding!.evidence_level, "code");
  assert.equal(finding!.asset.family, "ECDSA");
  assert.equal(finding!.asset.key_bits, 384);
  assert.equal(finding!.reach.status, "not-computed");
  assert.match(finding!.how[0]!.what, /not in the semantic index/);
  assert.equal(built.summary.unclassifiedCandidates, 0, "the candidate line is the finding");
  const cbom = JSON.parse(built.files["pqc-report/cbom.json"]!);
  assert.ok(cbom.components.some((component: { evidence: { occurrences: { location: string; line: number }[] } }) => component.evidence.occurrences.some((item) => item.location === "App.svelte" && item.line === 4)));
});
