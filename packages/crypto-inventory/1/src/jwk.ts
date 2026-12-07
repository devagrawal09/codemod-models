import type { SgNode } from "codemod/ast-grep";
import { type Asset, securityFacts } from "@codemod-models/security-facts-1";
import type { Use } from "./js.ts";
import { CURVES, JWA, WEBCRYPTO } from "./vocab.ts";

const BASE64URL = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const EC_CURVES = new Set(["P-256", "P-384", "P-521", "secp256k1"]);
const OKP_CURVES = new Set(["Ed25519", "Ed448", "X25519", "X448"]);
const PUBLIC_FIELDS = new Set(["kty", "crv", "alg", "use", "n", "e", "x", "y"]);

function keyBytes(value: string | null | undefined): value is string {
  return !!value && value.length % 4 !== 1 && /^[A-Za-z0-9_-]+$/.test(value);
}

/** Bit length of a Base64urlUInt, excluding zero high bits and base64's unused low bits. */
function modulusBits(n: string): number | null {
  const first = n.search(/[^A]/);
  if (first === -1) return null;
  const highBits = 32 - Math.clz32(BASE64URL.indexOf(n[first]!));
  const bits = Math.floor(n.length * 6 / 8) * 8 - first * 6 - (6 - highBits);
  return bits > 0 ? bits : null;
}

/** A complete literal public key shape (which may also include private parameters). No lookups or spreads. */
export function jwkLiteral(node: SgNode): Use | null {
  const { loc, named, strVal } = securityFacts().syntax;
  const fields = new Map<string, string | null>();
  for (const property of named(node)) {
    // A spread or computed property can override any JWK field. Don't guess what wins.
    if (property.kind() !== "pair") return null;
    const key = property.field("key");
    const name = key?.kind() === "property_identifier" ? key.text() : key?.kind() === "string" ? strVal(key) : null;
    if (!name) return null;
    // Escaped property names might also overwrite a literal field.
    if (name.includes("\\")) return null;
    if (PUBLIC_FIELDS.has(name)) fields.set(name, strVal(property.field("value")));
  }
  const kty = fields.get("kty");
  const crv = fields.get("crv") ?? "";
  const alg = fields.get("alg") ?? "";
  const use = fields.get("use");
  const declared = Object.hasOwn(JWA, alg) ? JWA[alg] : null;
  const jwa = declared && declared !== "symmetric" ? declared : null;
  let asset: Asset;

  if (kty === "RSA") {
    const n = fields.get("n");
    if (!keyBytes(n) || !keyBytes(fields.get("e"))) return null;
    const bits = modulusBits(n);
    const rsa = jwa?.family === "RSA" ? jwa : null;
    asset = {
      family: "RSA",
      algorithm: rsa?.algorithm ?? "RSA",
      key_bits: bits,
      function: rsa?.function ?? (use === "sig" ? "signature" : use === "enc" ? "public_key_encryption" : "other"),
    };
  } else if (kty === "EC") {
    if (!EC_CURVES.has(crv) || !keyBytes(fields.get("x")) || !keyBytes(fields.get("y"))) return null;
    const curve = CURVES[crv]!;
    const signing = jwa?.family === "ECDSA" && jwa.parameters === crv ? jwa : null;
    const agreement = jwa?.family === "ECDH" ? jwa : null;
    const family = agreement || (!signing && use === "enc") ? "ECDH" : signing || use === "sig" ? "ECDSA" : "other";
    asset = {
      ...curve,
      family,
      algorithm: signing?.algorithm ?? (agreement ? `${agreement.algorithm} ${crv}` : `${family === "other" ? "EC" : family} ${crv}`),
      function: family === "ECDH" ? "key_exchange" : family === "ECDSA" ? "signature" : "other",
    };
  } else if (kty === "OKP") {
    if (!OKP_CURVES.has(crv) || !keyBytes(fields.get("x"))) return null;
    // The curve identifies the algorithm more precisely than the optional `EdDSA` label.
    asset = WEBCRYPTO[crv] as Asset;
  } else {
    return null;
  }

  // Never put n, e, x, y, d, arbitrary alg strings, or the original object in the finding.
  return {
    ...loc(node),
    api: "JWK literal",
    operation: "key-import",
    callee: null,
    resolution: { status: "literal" },
    function: asset.function ?? "other",
    family: asset.family,
    algorithm: asset.algorithm,
    parameters: asset.parameters ?? null,
    key_bits: asset.key_bits,
    protocol: "JWK",
    algorithmSource: { how: "asymmetric JWK object literal" },
    proposed: asset.key_bits === null ? "needs_validation" : "confirmable",
    blockers: asset.key_bits === null ? ["the JWK does not show a nonzero RSA modulus"] : [],
  };
}
