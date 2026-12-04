import type { Asset, AssetTable, Vocabulary } from "@codemod-models/security-facts-1";

const rsa = (algorithm: string, fn: Asset["function"] = "signature"): Asset => ({ family: "RSA", algorithm, key_bits: null, function: fn });
const ec = (algorithm: string, parameters: string, bits: number, fn: Asset["function"] = "signature"): Asset => ({ family: "ECDSA", algorithm, parameters, key_bits: bits, function: fn });

/** JSON Web Algorithms (RFC 7518, RFC 8037): the `alg` values of JWS and JWE. */
export const JWA: AssetTable = {
  RS256: rsa("RSASSA-PKCS1-v1_5 with SHA-256"),
  RS384: rsa("RSASSA-PKCS1-v1_5 with SHA-384"),
  RS512: rsa("RSASSA-PKCS1-v1_5 with SHA-512"),
  PS256: rsa("RSASSA-PSS with SHA-256"),
  PS384: rsa("RSASSA-PSS with SHA-384"),
  PS512: rsa("RSASSA-PSS with SHA-512"),
  ES256: ec("ECDSA P-256 with SHA-256", "P-256", 256),
  ES384: ec("ECDSA P-384 with SHA-384", "P-384", 384),
  ES512: ec("ECDSA P-521 with SHA-512", "P-521", 521),
  ES256K: ec("ECDSA secp256k1 with SHA-256", "secp256k1", 256),
  EdDSA: { family: "EdDSA", algorithm: "EdDSA", key_bits: null, function: "signature" },
  Ed25519: { family: "EdDSA", algorithm: "Ed25519", parameters: "Ed25519", key_bits: 256, function: "signature" },
  "ML-DSA-44": { family: "ML-DSA", algorithm: "ML-DSA-44", key_bits: null, function: "signature" },
  "ML-DSA-65": { family: "ML-DSA", algorithm: "ML-DSA-65", key_bits: null, function: "signature" },
  "ML-DSA-87": { family: "ML-DSA", algorithm: "ML-DSA-87", key_bits: null, function: "signature" },
  "RSA-OAEP": rsa("RSA-OAEP", "public_key_encryption"),
  "RSA-OAEP-256": rsa("RSA-OAEP with SHA-256", "public_key_encryption"),
  "RSA-OAEP-384": rsa("RSA-OAEP with SHA-384", "public_key_encryption"),
  "RSA-OAEP-512": rsa("RSA-OAEP with SHA-512", "public_key_encryption"),
  RSA1_5: rsa("RSAES-PKCS1-v1_5", "public_key_encryption"),
  "ECDH-ES": { family: "ECDH", algorithm: "ECDH-ES", key_bits: null, function: "key_exchange" },
  "ECDH-ES+A128KW": { family: "ECDH", algorithm: "ECDH-ES", key_bits: null, function: "key_exchange" },
  "ECDH-ES+A192KW": { family: "ECDH", algorithm: "ECDH-ES", key_bits: null, function: "key_exchange" },
  "ECDH-ES+A256KW": { family: "ECDH", algorithm: "ECDH-ES", key_bits: null, function: "key_exchange" },
  HS256: "symmetric",
  HS384: "symmetric",
  HS512: "symmetric",
  A128KW: "symmetric",
  A192KW: "symmetric",
  A256KW: "symmetric",
  A128GCMKW: "symmetric",
  A192GCMKW: "symmetric",
  A256GCMKW: "symmetric",
  dir: "symmetric",
  "PBES2-HS256+A128KW": "symmetric",
  "PBES2-HS384+A192KW": "symmetric",
  "PBES2-HS512+A256KW": "symmetric",
  none: "symmetric",
};

/** Named curves, by the names OpenSSL, NIST and JOSE give them. */
export const CURVES: Record<string, { parameters: string; key_bits: number }> = {
  prime256v1: { parameters: "P-256", key_bits: 256 },
  secp256r1: { parameters: "P-256", key_bits: 256 },
  "P-256": { parameters: "P-256", key_bits: 256 },
  p256: { parameters: "P-256", key_bits: 256 },
  secp384r1: { parameters: "P-384", key_bits: 384 },
  "P-384": { parameters: "P-384", key_bits: 384 },
  p384: { parameters: "P-384", key_bits: 384 },
  secp521r1: { parameters: "P-521", key_bits: 521 },
  "P-521": { parameters: "P-521", key_bits: 521 },
  p521: { parameters: "P-521", key_bits: 521 },
  secp256k1: { parameters: "secp256k1", key_bits: 256 },
  "P-256K": { parameters: "secp256k1", key_bits: 256 },
};

const curveTable = (): AssetTable => Object.fromEntries(Object.entries(CURVES).map(([name, curve]) => [name, { family: "ECDH", algorithm: `ECDH ${curve.parameters}`, ...curve, function: "key_exchange" as const }]));

/** Web Crypto algorithm names (W3C Web Cryptography API). A curve or modulus length in the same object completes them. */
export const WEBCRYPTO: AssetTable = {
  "RSASSA-PKCS1-v1_5": rsa("RSASSA-PKCS1-v1_5"),
  "RSA-PSS": rsa("RSA-PSS"),
  "RSA-OAEP": rsa("RSA-OAEP", "public_key_encryption"),
  ECDSA: { family: "ECDSA", algorithm: "ECDSA", key_bits: null, function: "signature" },
  ECDH: { family: "ECDH", algorithm: "ECDH", key_bits: null, function: "key_exchange" },
  Ed25519: { family: "EdDSA", algorithm: "Ed25519", parameters: "Ed25519", key_bits: 256, function: "signature" },
  Ed448: { family: "EdDSA", algorithm: "Ed448", parameters: "Ed448", key_bits: 448, function: "signature" },
  X25519: { family: "X25519", algorithm: "X25519", parameters: "X25519", key_bits: 256, function: "key_exchange" },
  X448: { family: "X448", algorithm: "X448", parameters: "X448", key_bits: 448, function: "key_exchange" },
  "ML-KEM-512": { family: "ML-KEM", algorithm: "ML-KEM-512", key_bits: null, function: "key_exchange" },
  "ML-KEM-768": { family: "ML-KEM", algorithm: "ML-KEM-768", key_bits: null, function: "key_exchange" },
  "ML-KEM-1024": { family: "ML-KEM", algorithm: "ML-KEM-1024", key_bits: null, function: "key_exchange" },
  "ML-DSA-44": { family: "ML-DSA", algorithm: "ML-DSA-44", key_bits: null, function: "signature" },
  "ML-DSA-65": { family: "ML-DSA", algorithm: "ML-DSA-65", key_bits: null, function: "signature" },
  "ML-DSA-87": { family: "ML-DSA", algorithm: "ML-DSA-87", key_bits: null, function: "signature" },
  HMAC: "symmetric",
  "AES-GCM": "symmetric",
  "AES-CBC": "symmetric",
  "AES-CTR": "symmetric",
  "AES-KW": "symmetric",
  PBKDF2: "symmetric",
  HKDF: "symmetric",
  "SHA-1": "symmetric",
  "SHA-256": "symmetric",
  "SHA-384": "symmetric",
  "SHA-512": "symmetric",
};

/** Key type names of asymmetric keys, as `ssh-keygen -t`, OpenSSL and Node.js spell them. */
export const KEY_TYPES: AssetTable = {
  rsa: { family: "RSA", algorithm: "RSA key pair", key_bits: null, function: "other" },
  "rsa-pss": { family: "RSA", algorithm: "RSA-PSS key pair", key_bits: null, function: "other" },
  ec: { family: "ECDSA", algorithm: "EC key pair", key_bits: null, function: "other" },
  dsa: { family: "DSA", algorithm: "DSA key pair", key_bits: null, function: "signature" },
  dh: { family: "DH", algorithm: "DH key pair", key_bits: null, function: "key_exchange" },
  ed25519: { family: "EdDSA", algorithm: "Ed25519", parameters: "Ed25519", key_bits: 256, function: "signature" },
  ed448: { family: "EdDSA", algorithm: "Ed448", parameters: "Ed448", key_bits: 448, function: "signature" },
  x25519: { family: "X25519", algorithm: "X25519", parameters: "X25519", key_bits: 256, function: "key_exchange" },
  x448: { family: "X448", algorithm: "X448", parameters: "X448", key_bits: 448, function: "key_exchange" },
};

/** The table a vocabulary names. */
export function tableOf(names: Vocabulary): AssetTable {
  if (typeof names !== "string") return names;
  if (names === "jwa") return JWA;
  if (names === "webcrypto") return WEBCRYPTO;
  if (names === "node-key-type") return KEY_TYPES;
  return curveTable();
}

/** What an identifier means in a table: exact first, then without regard to case. */
export function lookup(table: AssetTable, value: string): Asset | "symmetric" | null {
  if (value in table) return table[value]!;
  const lower = value.toLowerCase();
  for (const [key, entry] of Object.entries(table)) if (key.toLowerCase() === lower) return entry;
  return null;
}

/**
 * Only these literal values are ever copied into an inventory: public algorithm, curve and
 * key-type identifiers. Anything else is written as `[not allowlisted]`.
 */
export const ALGORITHM_ALLOWLIST =
  /^((RS|PS|ES|HS)(256|384|512)|ES256K|EdDSA|Ed25519|Ed448|prime256v1|secp256r1|secp384r1|secp521r1|secp256k1|P-256K|P-(256|384|521)|p(256|384|521)|curve25519|rsa|rsa-pss|ec|ed25519|ed448|x25519|x448|dsa|dh|sha(1|224|256|384|512)|sha-(1|256|384|512)|RSA-SHA(1|256|384|512)|RSASSA-PKCS1-v1_5|RSA-PSS|RSA-OAEP(-(256|384|512))?|RSA1_5|ECDSA|ECDH|ECDH-ES(\+A(128|192|256)KW)?|HMAC|AES-(GCM|CBC|CTR|KW)|A(128|192|256)(GCM)?(KW)?|PBKDF2|HKDF|dir|none|modp\d{1,2}|ssh-(rsa|ed25519|dss)|ecdsa-sha2-nistp(256|384|521)|rsa-sha2-(256|512)|(rsassa-pss|rsa-pkcs1v15|ecdsa)-sha2?-?(256|384|512)?(-nistp(256|384|521))?|minisign|ML-(KEM|DSA)-\d+)$/i;

/** String literals that name a public-key algorithm exactly: listed as markers when no classified call holds them. */
export const PUBLIC_KEY_LITERAL =
  /^((RS|PS|ES)(256|384|512)|ES256K|EdDSA|Ed25519|Ed448|X25519|X448|RSASSA-PKCS1-v1_5|RSA-PSS|RSA-OAEP(-(256|384|512))?|RSA1_5|ECDSA|ECDH|ECDH-ES(\+A(128|192|256)KW)?|ssh-(rsa|ed25519|dss)|ecdsa-sha2-nistp(256|384|521)|rsa-sha2-(256|512)|(rsassa-pss|rsa-pkcs1v15)-sha(256|384|512)|prime256v1|secp(256|384|521)r1|secp256k1)$/;

/** Signature-header shaped names: public protocol metadata, kept as written. */
export const SIGNATURE_HEADER = /^x-[a-z0-9-]*signature[a-z0-9-]*$/i;
