import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: { name: "asn1crypto", ecosystem: "pypi", modules: ["asn1crypto"], modeledFor: "1.x" },
  none: "ASN.1 parsing of keys, certificates and CMS. No key generation, signature or key-agreement operation",
  inert: ["core", "algos", "x509", "x509.Certificate", "keys", "pem", "cms", "csr", "crl", "ocsp"],
};

/**
 * asn1crypto 1. Parses ASN.1 (keys, certificates, CMS). Nothing here signs, verifies or generates
 * a key. The model exists so an import is known, not "not modeled".
 */
export function asn1crypto() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default asn1crypto;
