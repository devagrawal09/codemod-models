import type { Arg, CryptoOp, LibrarySecurity } from "@codemod-models/security-facts-1";

const KEY_DECIDES =
  "the signing key's WebCrypto algorithm decides: the generator spreads `signingKey.algorithm` (or `keys.privateKey.algorithm`) over `signingAlgorithm`, so the key's name and curve win and `signingAlgorithm` adds the hash";

/** A generator call signed by a key: the key first, then the `signingAlgorithm` name. */
function signs(api: string, key: Arg, protocol: string, note: string): CryptoOp {
  return {
    api,
    operation: "sign",
    function: "signature",
    protocol,
    algorithm: [{ fromKey: true }, { from: { arg: 0, option: ["signingAlgorithm", "name"] }, names: "webcrypto" }],
    key,
    note,
  };
}

const DATA = "the algorithm and key are data, not code";

const SECURITY: LibrarySecurity = {
  library: {
    name: "@peculiar/x509",
    ecosystem: "npm",
    modules: ["@peculiar/x509"],
    modeledFor: "1.x",
  },
  types: {
    "X509Certificate()": ["X509Certificate"],
    "X509Crl()": ["X509Crl"],
    "Pkcs10CertificateRequest()": ["Pkcs10CertificateRequest"],
    "PublicKey()": ["PublicKey"],
  },
  crypto: [
    signs(
      "X509CertificateGenerator.create",
      { arg: 0, option: "signingKey" },
      "X.509",
      `${KEY_DECIDES}; with no signingAlgorithm the hash is SHA-256 (\`defaultSigningAlgorithm = { hash: "SHA-256" }\`, build/x509.es.js:2947-2953); notAfter defaults to one year (build/x509.es.js:2922)`,
    ),
    signs(
      "X509CertificateGenerator.createSelfSigned",
      { arg: 0, option: "keys" },
      "X.509",
      `${KEY_DECIDES}; with no signingAlgorithm the hash is SHA-256 (createSelfSigned calls create: build/x509.es.js:2886-2904,2947-2953)`,
    ),
    signs("Pkcs10CertificateRequestGenerator.create", { arg: 0, option: "keys" }, "PKCS#10", `${KEY_DECIDES} (build/x509.es.js:2424-2426); signingAlgorithm is required`),
    signs("X509CrlGenerator.create", { arg: 0, option: "signingKey" }, "X.509", `${KEY_DECIDES} (build/x509.es.js:3324-3326); signingAlgorithm is required`),
    { api: "X509Certificate", operation: "cert-parse", function: "other", protocol: "X.509", note: DATA },
    {
      api: "X509Certificate().verify",
      operation: "cert-verify",
      function: "signature",
      protocol: "X.509",
      note: "the certificate's signature algorithm and the issuer key decide; with no `publicKey` it verifies with the certificate's own key (build/x509.es.js:2589-2598)",
    },
    { api: "X509Certificate().isSelfSigned", operation: "cert-verify", function: "signature", protocol: "X.509", note: "verifies the signature with the certificate's own key (build/x509.es.js:2667-2668)" },
    {
      api: "X509Certificate().publicKey.export",
      operation: "key-import",
      function: "other",
      protocol: "X.509",
      algorithm: [{ from: { arg: 0, option: "name" }, names: "webcrypto" }],
      note: "imports the certificate's public key into WebCrypto: the key's algorithm is the certificate's data; an algorithm argument names how it is imported",
    },
    { api: "X509Certificate().getThumbprint", operation: "other", scope: "symmetric", note: "a hash of the certificate (SHA-1 by default)" },
    { api: "X509Certificates", operation: "cert-parse", function: "other", protocol: "X.509", note: `a PKCS#7 bundle or a list of certificates: ${DATA}` },
    { api: "X509Crl", operation: "cert-parse", function: "other", protocol: "X.509", note: DATA },
    { api: "X509Crl().verify", operation: "cert-verify", function: "signature", protocol: "X.509", note: "the CRL's signature algorithm and the issuer key (`publicKey`) decide" },
    { api: "X509Crl().getThumbprint", operation: "other", scope: "symmetric", note: "a hash of the CRL (SHA-1 by default)" },
    { api: "Pkcs10CertificateRequest", operation: "cert-parse", function: "other", protocol: "PKCS#10", note: DATA },
    { api: "Pkcs10CertificateRequest().verify", operation: "cert-verify", function: "signature", protocol: "PKCS#10", note: "verifies the request's signature with its own public key; both are data" },
    { api: "PublicKey", operation: "key-import", function: "other", note: `a SubjectPublicKeyInfo: ${DATA}` },
    { api: "PublicKey.create", operation: "key-import", function: "other", algorithm: [{ fromKey: true }], key: 0, note: "a CryptoKey, a certificate or SPKI bytes: the key passed in decides" },
    {
      api: "PublicKey().export",
      operation: "key-import",
      function: "other",
      algorithm: [{ from: { arg: 0, option: "name" }, names: "webcrypto" }],
      note: "imports the key into WebCrypto: the key's algorithm is data; an algorithm argument names how it is imported",
    },
    { api: "PublicKey().getThumbprint", operation: "other", scope: "symmetric", note: "a hash of the key (SHA-1 by default)" },
    { api: "PublicKey().getKeyIdentifier", operation: "other", scope: "symmetric", note: "a hash of the key (RFC 5280 key identifier)" },
    { api: "X509ChainBuilder().build", operation: "cert-verify", function: "signature", protocol: "X.509", note: "builds a chain, verifying each issuer's signature; the certificates decide the algorithms" },
    { api: "SubjectKeyIdentifierExtension.create", operation: "other", scope: "symmetric", note: "hashes a public key for the extension's key identifier" },
    { api: "AuthorityKeyIdentifierExtension.create", operation: "other", scope: "symmetric", note: "hashes a public key (or takes an issuer and serial) for the extension's key identifier" },
  ],
  inert: [
    "cryptoProvider.set",
    "cryptoProvider.get",
    "X509ChainBuilder",
    "X509CrlEntry",
    "Name",
    "GeneralName",
    "GeneralNames",
    "Extension",
    "BasicConstraintsExtension",
    "KeyUsagesExtension",
    "ExtendedKeyUsageExtension",
    "SubjectAlternativeNameExtension",
    "CertificatePolicyExtension",
    "CRLDistributionPointsExtension",
    "AuthorityInfoAccessExtension",
    "IssuerAlternativeNameExtension",
    "SubjectKeyIdentifierExtension",
    "AuthorityKeyIdentifierExtension",
    "ExtensionFactory.create",
    "AttributeFactory.create",
    "ChallengePasswordAttribute",
    "ExtensionsAttribute",
    "PemConverter.encode",
    "PemConverter.decode",
    "PemConverter.decodeFirst",
  ],
};

/**
 * @peculiar/x509 1. Certificates, CSRs and CRLs over WebCrypto: the generators sign with a CryptoKey whose own
 * algorithm (name, curve, modulus) decides; `signingAlgorithm` adds the hash (SHA-256 by default for certificates).
 * Parsing and verification read algorithms from the data.
 */
export function peculiarX509() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default peculiarX509;
