import type { Asset, CryptoOp, LibrarySecurity } from "@codemod-models/security-facts-1";

/** node-rsa holds one RSA key per instance; its size is the `b` it was generated with, or the key data's. */
const RSA: Asset = { family: "RSA", algorithm: "RSA", key_bits: null, function: "other" };
const RSA_ENCRYPTION: Asset = { ...RSA, function: "public_key_encryption" };
const RSA_SIGNATURE: Asset = { ...RSA, function: "signature" };

/** The class is the module (`module.exports = NodeRSA`, src/NodeRSA.js:22,397); it may be called without `new` (src/NodeRSA.js:46-48). */
const MAKERS = ["default"];

const ENCRYPTION_DEFAULT = "the default scheme is RSA-OAEP with SHA-1 (`encryptionScheme: 'pkcs1_oaep'`, OAEP hash sha1: src/NodeRSA.js:30,60-64, src/schemes/oaep.js:25); options `encryptionScheme: 'pkcs1'` (constructor or setOptions) switch it to PKCS#1 v1.5";
const SIGNING_DEFAULT = "the default scheme is RSASSA-PKCS1-v1_5 with SHA-256 (`signingScheme: 'pkcs1'`, hash sha256: src/NodeRSA.js:31,55-59); 2.x defaults to PSS; options `signingScheme` (constructor or setOptions) change it";

function instanceMethods(maker: string): CryptoOp[] {
  const value = `${maker}()`;
  return [
    {
      api: `${value}.generateKeyPair`,
      operation: "keygen",
      algorithm: [
        { fixed: RSA },
        { absent: [0], default: { ...RSA, key_bits: 2048 }, note: "no bits argument: 2048 bits, public exponent 65537 (bits = bits || 2048; exp = exp || 65537, src/NodeRSA.js:156-158)" },
      ],
      keySize: 0,
      note: "a passed bits argument that is not a number is not 2048",
    },
    { api: `${value}.importKey`, operation: "key-import", function: "other", algorithm: [{ fixed: RSA }], note: "an RSA key; its size is in the key data" },
    { api: `${value}.exportKey`, operation: "key-export", function: "other", algorithm: [{ fromMaker: true }, { fixed: RSA }], note: "an RSA key; its size is the instance's" },
    { api: `${value}.encrypt`, operation: "encrypt", function: "public_key_encryption", algorithm: [{ fromMaker: true }, { fixed: RSA_ENCRYPTION }], payload: 0, note: ENCRYPTION_DEFAULT },
    { api: `${value}.decrypt`, operation: "decrypt", function: "public_key_encryption", algorithm: [{ fromMaker: true }, { fixed: RSA_ENCRYPTION }], note: ENCRYPTION_DEFAULT },
    {
      api: `${value}.encryptPrivate`,
      operation: "encrypt",
      function: "public_key_encryption",
      algorithm: [{ fromMaker: true }, { fixed: RSA_ENCRYPTION }],
      payload: 0,
      note: "the private key's operation with PKCS#1 v1.5 padding (a raw RSA signature in effect); decryptPublic reverses it",
    },
    {
      api: `${value}.decryptPublic`,
      operation: "decrypt",
      function: "public_key_encryption",
      algorithm: [{ fromMaker: true }, { fixed: RSA_ENCRYPTION }],
      note: "the public key's operation on data from encryptPrivate (PKCS#1 v1.5 padding)",
    },
    { api: `${value}.sign`, operation: "sign", function: "signature", algorithm: [{ fromMaker: true }, { fixed: RSA_SIGNATURE }], payload: 0, note: SIGNING_DEFAULT },
    { api: `${value}.verify`, operation: "verify", function: "signature", algorithm: [{ fromMaker: true }, { fixed: RSA_SIGNATURE }], note: SIGNING_DEFAULT },
    {
      api: `${value}.setOptions`,
      operation: "other",
      function: "other",
      algorithm: [{ fromMaker: true }, { fixed: RSA }],
      note: "sets the instance's `signingScheme` ('pkcs1' | 'pss', optionally '-<hash>') and `encryptionScheme` ('pkcs1' | 'pkcs1_oaep'); the key stays RSA",
    },
  ];
}

const SECURITY: LibrarySecurity = {
  library: {
    name: "node-rsa",
    ecosystem: "npm",
    modules: ["node-rsa"],
    modeledFor: "1.x",
  },
  types: {
    "default()": ["NodeRSA"],
  },
  crypto: [
    ...MAKERS.map(
      (api): CryptoOp => ({
        api,
        operation: "keygen",
        algorithm: [{ fixed: RSA }],
        keySize: { arg: 0, option: "b" },
        note: "`new NodeRSA({ b, e })` generates an RSA key: with no `b` it is 2048 bits and `e` 65537 (the constructor calls generateKeyPair(key.b, key.e): src/NodeRSA.js:72-76,156-158); `new NodeRSA(keyData, format)` imports a key instead, whose size is in the data; `new NodeRSA()` holds no key",
      }),
    ),
    ...MAKERS.flatMap(instanceMethods),
  ],
  inert: MAKERS.flatMap((maker) => ["isPrivate", "isPublic", "isEmpty", "getKeySize", "getMaxMessageSize"].map((method) => `${maker}().${method}`)),
};

/**
 * node-rsa 1. Every key is RSA: `new NodeRSA({ b: bits })` and `generateKeyPair(bits)` generate one (2048 bits
 * when no size is given); `new NodeRSA(pem)` and `importKey` read one. `encrypt` / `decrypt` default to RSA-OAEP
 * with SHA-1, `sign` / `verify` to RSASSA-PKCS1-v1_5 with SHA-256.
 */
export function nodeRsa() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default nodeRsa;
