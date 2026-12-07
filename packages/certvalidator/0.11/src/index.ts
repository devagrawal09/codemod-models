import type { CryptoOp, LibrarySecurity } from "@codemod-models/security-facts-1";

const verify = (api: string): CryptoOp => ({
  api,
  operation: "cert-verify",
  algorithm: [{ fromKey: true }],
  note: "the certificate's key decides. This package does not generate keys or choose an algorithm",
});

const SECURITY: LibrarySecurity = {
  library: { name: "certvalidator", ecosystem: "pypi", modules: ["certvalidator"], modeledFor: "0.11.x" },
  types: { "CertificateValidator()": ["CertificateValidator"] },
  crypto: [
    verify("CertificateValidator().validate_tls"),
    verify("CertificateValidator().validate_usage"),
  ],
  guards: [
    { api: "CertificateValidator().validate_tls", as: "check", proves: "authentication", note: "raises on a bad chain" },
  ],
  inert: ["validate", "context", "errors", "path"],
};

/**
 * certvalidator 0.11 (`import certvalidator`). Validates a certificate chain. The algorithm is the
 * certificate's. No key generation and no post-quantum algorithm of its own.
 */
export function certvalidator() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default certvalidator;
