import type { Asset, CryptoOp, LibrarySecurity } from "@codemod-models/security-facts-1";

/** Ed25519 (RFC 8032): the only algorithm the library has. */
const ED25519: Asset = { family: "EdDSA", algorithm: "Ed25519", parameters: "Ed25519", key_bits: 256, function: "signature" };

const op = (api: string, operation: CryptoOp["operation"], extra: Partial<CryptoOp> = {}): CryptoOp => ({ api, operation, algorithm: [{ fixed: ED25519 }], ...extra });
const outOfScope = (api: string, note: string): CryptoOp => ({ api, operation: "other", scope: "symmetric", note });

const SECURITY: LibrarySecurity = {
  library: {
    name: "@noble/ed25519",
    ecosystem: "npm",
    modules: [
      "@noble/ed25519"
    ],
    modeledFor: "3.x"
  },
  crypto: [
    op("sign", "sign", { payload: 0, key: 1, note: "synchronous: needs hashes.sha512 set first" }),
    op("signAsync", "sign", { payload: 0, key: 1 }),
    op("verify", "verify", { payload: 1, key: 2, note: "default options verify with ZIP-215 rules; { zip215: false } is the stricter RFC 8032 / FIPS 186-5 branch" }),
    op("verifyAsync", "verify", { payload: 1, key: 2, note: "default options verify with ZIP-215 rules; { zip215: false } is the stricter RFC 8032 / FIPS 186-5 branch" }),
    op("keygen", "keygen", { note: "without a seed the secret key is 32 random bytes" }),
    op("keygenAsync", "keygen", { note: "without a seed the secret key is 32 random bytes" }),
    op("utils.randomSecretKey", "keygen"),
    op("getPublicKey", "key-export"),
    op("getPublicKeyAsync", "key-export"),
    op("utils.getExtendedPublicKey", "key-export", { note: "also returns secret-derived values (head, prefix, scalar)" }),
    op("utils.getExtendedPublicKeyAsync", "key-export", { note: "also returns secret-derived values (head, prefix, scalar)" }),
    op("Point.fromBytes", "other", { note: "decodes an Ed25519 point (a public key)" }),
    op("Point.fromHex", "other", { note: "decodes an Ed25519 point (a public key)" }),
    outOfScope("hash", "SHA-512"),
    outOfScope("hashes.sha512", "SHA-512"),
    outOfScope("hashes.sha512Async", "SHA-512"),
    outOfScope("etc.randomBytes", "random bytes")
  ],
  inert: [
    "etc.bytesToHex",
    "etc.hexToBytes",
    "etc.concatBytes",
    "etc.mod",
    "etc.invert"
  ]
};

/**
 * @noble/ed25519 3. Every signing call is Ed25519: `sign`/`signAsync`, `verify`/`verifyAsync`, `keygen`/`keygenAsync`,
 * `getPublicKey`/`getPublicKeyAsync`. `hash`, `hashes.*` and `etc.randomBytes` are not public-key operations.
 */
export function nobleEd25519() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default nobleEd25519;
