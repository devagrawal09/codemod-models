import type { AssetTable, LibrarySecurity } from "@codemod-models/security-facts-1";

/** `options.keyType` (index.js:37-71): RSASSA-PKCS1-v1_5 or ECDSA keys and certificate signatures, by Web Crypto. */
const KEY_TYPES: AssetTable = {
  rsa: { family: "RSA", algorithm: "RSASSA-PKCS1-v1_5", key_bits: null, function: "signature" },
  ec: { family: "ECDSA", algorithm: "ECDSA", key_bits: null, function: "signature" },
};

const SECURITY: LibrarySecurity = {
  library: {
    name: "selfsigned",
    ecosystem: "npm",
    modules: ["selfsigned"],
    modeledFor: "5.x",
  },
  crypto: [
    {
      api: "generate",
      operation: "keygen",
      function: "signature",
      protocol: "X.509",
      algorithm: [{ from: { arg: 1, option: "keyType" }, names: KEY_TYPES }],
      keySize: { arg: 1, option: "keySize" },
      curve: { arg: 1, option: "curve" },
      note: "no `keyType` literal in reach. Defaults: keyType \"rsa\" (index.js:552), keySize 2048 (index.js:65), curve \"P-256\" for \"ec\" (index.js:56,553), and the certificate signed with SHA-1 (`algorithm` default \"sha1\", index.js:24-35,53,324); a client certificate (`clientCertificate`) gets the same key type, keySize 2048 and SHA-1 unless set (index.js:420-425). With `keyPair` the given PEM keys are imported instead; with `ca` the CA key signs",
    },
  ],
};

/**
 * selfsigned 5. `await generate(attrs, { keyType, keySize, curve, algorithm })` makes a key pair and a certificate
 * signed with it (Web Crypto, @peculiar/x509). Without options: RSA 2048, signed RSASSA-PKCS1-v1_5 with SHA-1.
 */
export function selfsigned() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default selfsigned;
