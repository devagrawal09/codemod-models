import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { CLI, run } from "./harness.ts";
import { rcgen } from "../../../rcgen/0.14/src/index.ts";
import { simplewebauthnServer } from "../../../simplewebauthn-server/14/src/index.ts";
import { namesFromGlob, useBindings } from "../src/globs.ts";
import { type Lit, literalKeys } from "../src/literals.ts";
import { lookup } from "../src/vocab.ts";
import { cargoSatisfies, crateVersions, pickRust } from "../src/versions.ts";

const lit = (kind: string, text: string, extra: Partial<Lit> = {}): Lit => ({
  kind: () => kind,
  text: () => text,
  field: () => null,
  children: () => [],
  ...extra,
});

const unary = (sign: string, digits: string): Lit => lit("unary_expression", sign + digits, {
  field: (name) => (name === "operator" ? lit("minus", sign) : name === "argument" ? lit("number", digits) : null),
});

const member = (object: string, property: string): Lit => lit("member_expression", object + "." + property, {
  field: (name) => (name === "object" ? lit("identifier", object) : name === "property" ? lit("property_identifier", property) : null),
});

test("allow-list keys: a number's sign and an enum member, looked up in the model's table", () => {
  assert.deepEqual(literalKeys(unary("-", "7")), ["-7"]);
  assert.deepEqual(literalKeys(unary("-", "257")), ["-257"]);
  assert.deepEqual(literalKeys(unary("-", "48")), ["-48"]);
  assert.deepEqual(literalKeys(member("COSEALG", "ES256")), ["COSEALG.ES256", "ES256"]);
  assert.deepEqual(literalKeys(lit("string", '"ES256"')), ["ES256"]);
  const op = simplewebauthnServer().security()[0]!.crypto!.find((item) => item.api === "generateRegistrationOptions")!;
  const rule = op.algorithm!.find((item) => "from" in item)!;
  if (!("names" in rule) || typeof rule.names === "string") throw new Error("model table missing");
  const table = rule.names;
  assert.equal(table["-7"] && table["-7"] !== "symmetric" ? table["-7"].algorithm : "", "ECDSA P-256 with SHA-256");
  assert.equal(table["-257"] && table["-257"] !== "symmetric" ? table["-257"].family : "", "RSA");
  assert.equal(table["-48"] && table["-48"] !== "symmetric" ? table["-48"].family : "", "ML-DSA");
  const memberKey = literalKeys(member("COSEALG", "ES256")).find((key) => lookup(table, key));
  assert.equal(memberKey, "ES256");
  assert.equal(lookup(table, "-7") !== "symmetric" && lookup(table, "-7") ? (lookup(table, "-7") as { parameters: string }).parameters : "", "P-256");
});

test("a prelude glob binds the model's exported names, not every name", () => {
  const glob = useBindings("use webauthn_rs::prelude::*;").find((binding) => binding.wildcard)!;
  const bound = namesFromGlob(glob.path, ["prelude::WebauthnBuilder", "prelude::Webauthn", "Url"]);
  assert.deepEqual(bound.map((item) => item.local).sort(), ["Webauthn", "WebauthnBuilder"]);
  assert.deepEqual(bound.find((item) => item.local === "WebauthnBuilder")!.path, ["webauthn_rs", "prelude", "WebauthnBuilder"]);
  const pem = useBindings("use x509_parser::pem::parse_x509_pem;");
  assert.equal(pem[0]!.local, "parse_x509_pem");
  assert.deepEqual(pem[0]!.path, ["x509_parser", "pem", "parse_x509_pem"]);
  const russh = useBindings("use russh::keys::decode_secret_key;");
  assert.deepEqual(russh[0]!.path, ["russh", "keys", "decode_secret_key"]);
});

test("Cargo.lock picks the rcgen fact: 0.14.11 is P-384, 0.14.10 and no version stay P-256", () => {
  const facts = rcgen().security();
  const algo = (version?: string) => {
    const picked = pickRust(facts, version ? { rcgen: version } : {})[0]!;
    const constant = picked.rust!.constants!.find((item) => item.pattern.includes("generate_simple_self_signed"))!;
    return constant.asset.parameters;
  };
  assert.equal(algo("0.14.11"), "P-384");
  assert.equal(algo("0.14.12"), "P-384");
  assert.equal(algo("0.14.10"), "P-256");
  assert.equal(algo(), "P-256");
  assert.equal(cargoSatisfies("0.14.11", "0.14"), true);
  assert.equal(cargoSatisfies("0.15.0", "0.14"), false);
  assert.equal(facts.length, 2);
});

test("crate versions: lockfile wins over the requirement, workspace = true inherits, fixture lock is 0.14.11", () => {
  const files: Record<string, string> = {
    "Cargo.toml": '[package]\nname = "app"\nversion = "0.1.0"\n\n[dependencies]\nrcgen = "0.14"\naws-lc-rs = "1"\n',
    "Cargo.lock": '[[package]]\nname = "rcgen"\nversion = "0.14.11"\n\n[[package]]\nname = "aws-lc-rs"\nversion = "1.19.0"\n',
    "old/Cargo.toml": '[package]\nname = "old"\nversion = "0.1.0"\n\n[dependencies]\nrcgen = { workspace = true }\n',
    "ws/Cargo.toml": '[workspace]\nmembers = ["old"]\n\n[workspace.dependencies]\nrcgen = "0.14.10"\n',
  };
  assert.deepEqual(crateVersions("src/lib.rs", (path) => files[path] ?? null), { rcgen: "0.14.11", aws_lc_rs: "1.19.0" });
  const inherited = crateVersions("old/src/lib.rs", (path) => (path === "Cargo.toml" ? files["ws/Cargo.toml"]! : path === "old/Cargo.toml" ? files["old/Cargo.toml"]! : null));
  assert.equal(inherited.rcgen, "0.14.10");
  const fixture = (path: string) => {
    try {
      return readFileSync(new URL("fixtures/gaps/version/" + path, import.meta.url), "utf8");
    } catch {
      return null;
    }
  };
  assert.equal(crateVersions("src/lib.rs", fixture).rcgen, "0.14.11");
});

test("gap fixtures through the 2.1 CLI", { skip: CLI ? false : "set CODEMOD_BIN to a codemod 2.1 CLI" }, () => {
  for (const name of ["methods", "prelude", "bare", "allow", "version"]) {
    const output = run("gaps-probe.ts", `fixtures/gaps/${name}`);
    assert.deepEqual(output.failures, [], name);
    assert.ok(output.lines.length > 0, name);
  }
});
