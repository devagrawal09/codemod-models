import type { Arg, Asset, AssetTable, CryptoOp, LibrarySecurity } from "@codemod-models/security-facts-1";

const rsa = (algorithm: string): Asset => ({ family: "RSA", algorithm, key_bits: null, function: "signature" });
const slh = (algorithm: string): Asset => ({ family: "SLH-DSA", algorithm, parameters: algorithm, key_bits: null, function: "signature" });

/**
 * The WebCrypto signature algorithm names a `signingAlgorithm` or an import may name: the Web Crypto names, the
 * Ed25519 / Ed448 keys `EdAlgorithm` maps, ML-DSA (`MlDsaAlgorithm`, build/index.js:1937) and SLH-DSA
 * (`SlhDsaAlgorithm`, build/index.js:1964-2019). The shared `webcrypto` vocabulary has no SLH-DSA, so this table is
 * the library's own.
 */
const SIGNATURE_ALGORITHMS: AssetTable = {
  "RSASSA-PKCS1-v1_5": rsa("RSASSA-PKCS1-v1_5"),
  "RSA-PSS": rsa("RSA-PSS"),
  ECDSA: { family: "ECDSA", algorithm: "ECDSA", key_bits: null, function: "signature" },
  Ed25519: { family: "EdDSA", algorithm: "Ed25519", parameters: "Ed25519", key_bits: 256, function: "signature" },
  Ed448: { family: "EdDSA", algorithm: "Ed448", parameters: "Ed448", key_bits: 448, function: "signature" },
  "ML-DSA-44": { family: "ML-DSA", algorithm: "ML-DSA-44", parameters: "ML-DSA-44", key_bits: null, function: "signature" },
  "ML-DSA-65": { family: "ML-DSA", algorithm: "ML-DSA-65", parameters: "ML-DSA-65", key_bits: null, function: "signature" },
  "ML-DSA-87": { family: "ML-DSA", algorithm: "ML-DSA-87", parameters: "ML-DSA-87", key_bits: null, function: "signature" },
  ...Object.fromEntries(
    ["SHA2-128s", "SHA2-128f", "SHA2-192s", "SHA2-192f", "SHA2-256s", "SHA2-256f", "SHAKE-128s", "SHAKE-128f", "SHAKE-192s", "SHAKE-192f", "SHAKE-256s", "SHAKE-256f"].map((set) => [`SLH-DSA-${set}`, slh(`SLH-DSA-${set}`)]),
  ),
  HMAC: "symmetric",
};

const KEY_DECIDES =
  "the signing key's WebCrypto algorithm decides: the generator spreads `signingKey.algorithm` (or `keys.privateKey.algorithm`) over `signingAlgorithm`, so the key's name and curve win and `signingAlgorithm` adds the hash";

/** A generator call signed by a key: the key first, then the `signingAlgorithm` name. */
function signs(api: string, key: Arg, protocol: string, note: string): CryptoOp {
  return {
    api,
    operation: "sign",
    function: "signature",
    protocol,
    algorithm: [{ fromKey: true }, { from: { arg: 0, option: ["signingAlgorithm", "name"] }, names: SIGNATURE_ALGORITHMS }],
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
    modeledFor: "3.x",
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
      `${KEY_DECIDES}; with no signingAlgorithm the hash is SHA-256 (\`defaultSigningAlgorithm = { hash: "SHA-256" }\`, build/index.js:2765-2773); notAfter defaults to one year (build/index.js:2746)`,
    ),
    signs(
      "X509CertificateGenerator.createSelfSigned",
      { arg: 0, option: "keys" },
      "X.509",
      `${KEY_DECIDES}; with no signingAlgorithm the hash is SHA-256 (createSelfSigned calls create: build/index.js:2720-2733,2765-2773)`,
    ),
    signs("Pkcs10CertificateRequestGenerator.create", { arg: 0, option: "keys" }, "PKCS#10", `${KEY_DECIDES} (build/index.js:2161-2167); signingAlgorithm is required`),
    signs("X509CrlGenerator.create", { arg: 0, option: "signingKey" }, "X.509", `${KEY_DECIDES} (build/index.js:3051-3058); signingAlgorithm is required`),
    { api: "X509Certificate", operation: "cert-parse", function: "other", protocol: "X.509", note: DATA },
    {
      api: "X509Certificate().verify",
      operation: "cert-verify",
      function: "signature",
      protocol: "X.509",
      note: "the certificate's signature algorithm and the issuer key decide; with no `publicKey` it verifies with the certificate's own key (build/index.js:2280-2290)",
    },
    { api: "X509Certificate().isSelfSigned", operation: "cert-verify", function: "signature", protocol: "X.509", note: "verifies the signature with the certificate's own key (build/index.js:2347-2348)" },
    {
      api: "X509Certificate().publicKey.export",
      operation: "key-import",
      function: "other",
      protocol: "X.509",
      algorithm: [{ from: { arg: 0, option: "name" }, names: SIGNATURE_ALGORITHMS }],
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
      algorithm: [{ from: { arg: 0, option: "name" }, names: SIGNATURE_ALGORITHMS }],
      note: "imports the key into WebCrypto: the key's algorithm is data; an algorithm argument names how it is imported",
    },
    { api: "PublicKey().getThumbprint", operation: "other", scope: "symmetric", note: "a hash of the key (SHA-1 by default)" },
    { api: "PublicKey().getKeyIdentifier", operation: "other", scope: "symmetric", note: "a hash of the key (RFC 5280 key identifier)" },
    { api: "X509ChainBuilder().build", operation: "cert-verify", function: "signature", protocol: "X.509", note: "builds a chain, verifying each issuer's signature; the certificates decide the algorithms" },
    { api: "X509ChainBuilder().buildToAnchor", operation: "cert-verify", function: "signature", protocol: "X.509", note: "a signature-verified path to a trusted anchor; the certificates decide the algorithms" },
    { api: "SubjectKeyIdentifierExtension.create", operation: "other", scope: "symmetric", note: "hashes a public key for the extension's key identifier" },
    { api: "AuthorityKeyIdentifierExtension.create", operation: "other", scope: "symmetric", note: "hashes a public key (or takes an issuer and serial) for the extension's key identifier" },
  ],
  inert: [
    "cryptoProvider.set",
    "cryptoProvider.get",
    "X509ChainBuilder",
    "X509ChainBuildError",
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
 * @peculiar/x509 3. Certificates, CSRs and CRLs over WebCrypto: the generators sign with a CryptoKey whose own
 * algorithm (name, curve, modulus) decides; `signingAlgorithm` adds the hash (SHA-256 by default for certificates).
 * Parsing and verification read algorithms from the data. ML-DSA and SLH-DSA keys are supported.
 */
export function peculiarX509() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default peculiarX509;
