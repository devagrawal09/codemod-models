import type { Asset, CryptoOp, LibrarySecurity } from "@codemod-models/security-facts-1";

const P256: Asset = { family: "ECDSA", algorithm: "ECDSA P-256 with SHA-256", parameters: "P-256", key_bits: 256, function: "signature" };

const SECURITY: LibrarySecurity = {
  library: { name: "sigstore", ecosystem: "pypi", modules: ["sigstore"], modeledFor: "4.x" },
  types: { "sign.Signer()": ["Signer"] },
  crypto: [
    {
      api: "sign.Signer().sign_artifact",
      operation: "sign",
      function: "signature",
      protocol: "Sigstore",
      algorithm: [{ fixed: P256 }],
      payload: { arg: 0, option: "input_" },
      note: "hashes with SHA-256 and signs ECDSA (sign.py:255-258). Fulcio certificates are P-256. No algorithm argument",
    },
    {
      api: "sign.Signer().sign_dsse",
      operation: "sign",
      function: "signature",
      protocol: "DSSE",
      algorithm: [{ fixed: P256 }],
      note: "DSSE envelope over an in-toto statement, same key (sign.py:211)",
    },
    {
      api: "verify.verifier.Verifier().verify_artifact",
      operation: "verify",
      function: "signature",
      protocol: "Sigstore",
      algorithm: [{ fromKey: true }],
      note: "verifies the bundle's certificate signature",
    },
  ],
  guards: [
    { api: "verify.verifier.Verifier().verify_artifact", as: "check", proves: "authentication", note: "raises on a bad signature" },
  ],
  inert: ["sign", "verify", "models", "oidc"],
};

/**
 * sigstore 4 (`import sigstore`). `Signer.sign_artifact` hashes with SHA-256 and signs ECDSA.
 * There is no algorithm argument. No post-quantum signature in this package.
 */
export function sigstore() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default sigstore;
