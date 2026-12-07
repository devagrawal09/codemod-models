import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "selfsigned",
    ecosystem: "npm",
    modules: ["selfsigned"],
    modeledFor: "2.x",
  },
  crypto: [
    {
      api: "generate",
      operation: "keygen",
      function: "signature",
      protocol: "X.509",
      algorithm: [
        { fixed: { family: "RSA", algorithm: "RSASSA-PKCS1-v1_5", key_bits: null, function: "signature" } },
        {
          absent: [{ arg: 1, option: "keySize" }, { arg: 1, option: "keyPair" }],
          default: { family: "RSA", algorithm: "RSASSA-PKCS1-v1_5", key_bits: 1024, function: "signature" },
          note: "no keySize and no keyPair: keySize 1024 (index.js:187)",
        },
        {
          absent: [{ arg: 1, option: "algorithm" }, { arg: 1, option: "keyPair" }],
          default: { family: "RSA", algorithm: "RSASSA-PKCS1-v1_5 with SHA-1", key_bits: null, function: "signature" },
          note: "no algorithm and no keyPair: the certificate is signed SHA-1 (index.js:17-24,105)",
        },
      ],
      keySize: { arg: 1, option: "keySize" },
      note: "RSA only (node-forge `pki.rsa.generateKeyPair`, index.js:187-205). A client certificate (`clientCertificate: true`) gets an RSA key of `clientCertificateKeySize` or 1024 bits, signed by the root key with node-forge's default digest (index.js:129,155). With `keyPair` the given PEM keys are imported instead (index.js:201-204)",
    },
  ],
};

/**
 * selfsigned 2. `generate(attrs, { keySize, algorithm }, done?)` makes an RSA key pair and a certificate signed with
 * it (node-forge). Without options: RSA 1024, signed with SHA-1.
 */
export function selfsigned() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default selfsigned;
