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
      algorithm: [{ fixed: { family: "RSA", algorithm: "RSASSA-PKCS1-v1_5", key_bits: null, function: "signature" } }],
      keySize: { arg: 1, option: "keySize" },
      note: "RSA only (node-forge `pki.rsa.generateKeyPair`, index.js:187-205). Defaults: keySize 1024 (index.js:187), the certificate signed with SHA-1 unless `algorithm` is \"sha256\" (index.js:17-24,105); a client certificate (`clientCertificate: true`) gets an RSA key of `clientCertificateKeySize` or 1024 bits, signed by the root key with node-forge's default digest (index.js:129,155). With `keyPair` the given PEM keys are imported instead (index.js:201-204)",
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
