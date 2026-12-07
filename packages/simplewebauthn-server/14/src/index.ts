import type { Asset, AssetTable, CryptoOp, LibrarySecurity } from "@codemod-models/security-facts-1";

const rsa = (algorithm: string): Asset => ({ family: "RSA", algorithm, key_bits: null, function: "signature" });
const ec = (algorithm: string, parameters: string, bits: number): Asset => ({ family: "ECDSA", algorithm, parameters, key_bits: bits, function: "signature" });
const mldsa = (algorithm: string): Asset => ({ family: "ML-DSA", algorithm, parameters: algorithm, key_bits: null, function: "signature" });

/**
 * COSE algorithm identifiers (IANA), as `COSEALG` holds them (esm/helpers/cose.d.ts:120-136), by number and by
 * enum member name. WebAuthn's `supportedAlgorithmIDs` are numbers.
 */
const ALGORITHMS: Record<string, Asset> = {
  ES256: ec("ECDSA P-256 with SHA-256", "P-256", 256),
  EdDSA: { family: "EdDSA", algorithm: "EdDSA", key_bits: null, function: "signature" },
  ES384: ec("ECDSA P-384 with SHA-384", "P-384", 384),
  ES512: ec("ECDSA P-521 with SHA-512", "P-521", 521),
  PS256: rsa("RSASSA-PSS with SHA-256"),
  PS384: rsa("RSASSA-PSS with SHA-384"),
  PS512: rsa("RSASSA-PSS with SHA-512"),
  ES256K: ec("ECDSA secp256k1 with SHA-256", "secp256k1", 256),
  ML_DSA_44: mldsa("ML-DSA-44"),
  ML_DSA_65: mldsa("ML-DSA-65"),
  ML_DSA_87: mldsa("ML-DSA-87"),
  RS256: rsa("RSASSA-PKCS1-v1_5 with SHA-256"),
  RS384: rsa("RSASSA-PKCS1-v1_5 with SHA-384"),
  RS512: rsa("RSASSA-PKCS1-v1_5 with SHA-512"),
  RS1: rsa("RSASSA-PKCS1-v1_5 with SHA-1"),
};
const IDS: Record<string, keyof typeof ALGORITHMS> = {
  "-7": "ES256",
  "-8": "EdDSA",
  "-35": "ES384",
  "-36": "ES512",
  "-37": "PS256",
  "-38": "PS384",
  "-39": "PS512",
  "-47": "ES256K",
  "-48": "ML_DSA_44",
  "-49": "ML_DSA_65",
  "-50": "ML_DSA_87",
  "-257": "RS256",
  "-258": "RS384",
  "-259": "RS512",
  "-65535": "RS1",
};
const COSE: AssetTable = { ...ALGORITHMS, ...Object.fromEntries(Object.entries(IDS).map(([id, name]) => [id, ALGORITHMS[name]!])) };

const DEFAULT_IDS =
  "no supportedAlgorithmIDs: getDefaultSupportedAlgorithmIDs() gives [-8, -7, -257] (EdDSA, ES256, RS256), with -48 (ML-DSA-44) first when the runtime's WebCrypto supports ML-DSA-44 (esm/registration/generateRegistrationOptions.js:22-27; esm/services/settingsService.js:42-45)";

const ROOT: LibrarySecurity = {
  library: {
    name: "@simplewebauthn/server",
    ecosystem: "npm",
    modules: ["@simplewebauthn/server"],
    modeledFor: "14.x",
  },
  crypto: [
    {
      api: "generateRegistrationOptions",
      operation: "other",
      function: "signature",
      protocol: "WebAuthn",
      algorithm: [{ from: { arg: 0, option: "supportedAlgorithmIDs" }, names: COSE, list: true }],
      note: `the credential algorithms offered to the authenticator (pubKeyCredParams); ${DEFAULT_IDS}, esm/registration/generateRegistrationOptions.js:48`,
    },
    {
      api: "getDefaultSupportedAlgorithmIDs",
      operation: "other",
      function: "signature",
      protocol: "WebAuthn",
      note: "returns [-8, -7, -257] (EdDSA, ES256, RS256), with -48 (ML-DSA-44) first when the runtime supports ML-DSA-44: the runtime decides (esm/registration/generateRegistrationOptions.js:22-27)",
    },
    {
      api: "verifyRegistrationResponse",
      operation: "verify",
      function: "signature",
      protocol: "WebAuthn",
      algorithm: [{ from: { arg: 0, option: "supportedAlgorithmIDs" }, names: COSE, list: true }],
      note: `verifies the attestation and accepts a credential whose COSE alg is in the list; ${DEFAULT_IDS}, esm/registration/verifyRegistrationResponse.js:39,131`,
    },
    {
      api: "verifyAuthenticationResponse",
      operation: "verify",
      function: "signature",
      protocol: "WebAuthn",
      note: "the stored credential's COSE public key (`credential.publicKey`) carries the algorithm; it is data, not code",
    },
    {
      api: "MetadataService.initialize",
      operation: "jwt-verify",
      function: "signature",
      protocol: "FIDO MDS",
      note: "downloads and verifies FIDO Metadata Service BLOBs, JWTs whose header alg (ES256, ES384, ES512, RS256, RS384, RS512) and FIDO's certificate decide (esm/services/metadataService.js:138; esm/metadata/verifyJWT.js:16-23)",
    },
    {
      api: "BaseMetadataService().initialize",
      operation: "jwt-verify",
      function: "signature",
      protocol: "FIDO MDS",
      note: "downloads and verifies FIDO Metadata Service BLOBs, JWTs whose header alg (ES256, ES384, ES512, RS256, RS384, RS512) and FIDO's certificate decide (esm/services/metadataService.js:138; esm/metadata/verifyJWT.js:16-23)",
    },
  ],
  inert: [
    "generateAuthenticationOptions",
    "BaseMetadataService",
    "MetadataService.getStatement",
    "MetadataService.getProviderMetadata",
    "BaseMetadataService().getStatement",
    "BaseMetadataService().getProviderMetadata",
    "ConvenienceMetadataService.initialize",
    "ConvenienceMetadataService.getProviderMetadata",
    "BaseConvenienceMetadataService",
    "SettingsService.setRootCertificates",
    "SettingsService.getRootCertificates",
    "SettingsService.runtimeSupportsPQC",
    "SimpleWebAuthnError",
    "PQCNotSupportedError",
  ],
};

const COSE_KEY = "the COSE public key's alg decides; it is data, not code";

const HELPERS: LibrarySecurity = {
  library: {
    name: "@simplewebauthn/server",
    ecosystem: "npm",
    modules: ["@simplewebauthn/server/helpers"],
    modeledFor: "14.x",
  },
  crypto: [
    {
      api: "verifySignature",
      operation: "verify",
      function: "signature",
      protocol: "WebAuthn",
      note: "`credentialPublicKey` (COSE) or `x509Certificate` decides the algorithm; `hashAlgorithm` overrides the hash",
    },
    { api: "isoCrypto.verify", operation: "verify", function: "signature", protocol: "WebAuthn", note: `${COSE_KEY}; EC2, OKP, RSA and AKP (ML-DSA) keys (esm/helpers/iso/isoCrypto/verify.js)` },
    { api: "decodeCredentialPublicKey", operation: "key-import", function: "other", protocol: "WebAuthn", note: COSE_KEY },
    { api: "convertCOSEtoPKCS", operation: "key-export", function: "other", protocol: "WebAuthn", note: COSE_KEY },
    { api: "validateCertificatePath", operation: "cert-verify", function: "signature", protocol: "X.509", note: "the certificates and trust anchors decide the algorithms" },
    { api: "isCertRevoked", operation: "cert-verify", function: "signature", protocol: "X.509", note: "checks the issuer's CRL; the certificates decide the algorithms" },
    { api: "getCertificateInfo", operation: "cert-parse", function: "other", protocol: "X.509", note: "the certificate's key and signature algorithm are data, not code" },
    {
      api: "verifyMDSBlob",
      operation: "jwt-verify",
      function: "signature",
      protocol: "FIDO MDS",
      note: "a FIDO Metadata Service BLOB: the JWT header alg (ES256, ES384, ES512, RS256, RS384, RS512) and FIDO's certificate decide (esm/metadata/verifyJWT.js:16-23)",
    },
    { api: "toHash", operation: "other", scope: "symmetric", note: "a hash; SHA-256 when no algorithm is given (`algorithm = -7`, esm/helpers/toHash.js:6)" },
    { api: "isoCrypto.digest", operation: "other", scope: "symmetric", note: "a hash" },
    { api: "isoCrypto.getRandomValues", operation: "other", scope: "symmetric", note: "random bytes" },
    { api: "generateChallenge", operation: "other", scope: "symmetric", note: "random bytes" },
    { api: "generateUserID", operation: "other", scope: "symmetric", note: "random bytes" },
  ],
  inert: [
    "convertCertBufferToPEM",
    "decodeAttestationObject",
    "decodeClientDataJSON",
    "parseAuthenticatorData",
    "cose.isCOSEPublicKeyOKP",
    "cose.isCOSEPublicKeyEC2",
    "cose.isCOSEPublicKeyRSA",
    "cose.isCOSEPublicKeyAKP",
    "cose.isCOSEKty",
    "cose.isCOSECrv",
    "cose.isCOSEAlg",
    "cose.isPQCCOSEAlg",
    "isoBase64URL.toBuffer",
    "isoBase64URL.fromBuffer",
    "isoBase64URL.toBase64",
    "isoBase64URL.fromUTF8String",
    "isoBase64URL.toUTF8String",
    "isoBase64URL.isBase64",
    "isoBase64URL.isBase64URL",
    "isoBase64URL.trimPadding",
    "isoCBOR.decodeFirst",
    "isoCBOR.encode",
    "isoUint8Array.areEqual",
    "isoUint8Array.toHex",
    "isoUint8Array.fromHex",
    "isoUint8Array.concat",
    "isoUint8Array.toUTF8String",
    "isoUint8Array.fromUTF8String",
    "isoUint8Array.fromASCIIString",
    "isoUint8Array.toDataView",
  ],
};

/**
 * @simplewebauthn/server 14. A passkey's algorithm is the credential's: `generateRegistrationOptions` and
 * `verifyRegistrationResponse` take an allow-list of COSE algorithm ids (`supportedAlgorithmIDs`, by default EdDSA,
 * ES256 and RS256, with ML-DSA-44 first when the runtime supports it); `verifyAuthenticationResponse` verifies with
 * the stored COSE key. `/helpers` holds the lower-level signature and certificate checks.
 */
export function simplewebauthnServer() {
  return {
    /** The library's security facts: the package root and `@simplewebauthn/server/helpers`. */
    security: (): LibrarySecurity[] => [ROOT, HELPERS],
  };
}

export default simplewebauthnServer;
