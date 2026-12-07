import type { Asset, AssetTable, CryptoOp, LibrarySecurity } from "@codemod-models/security-facts-1";

const ED25519: Asset = { family: "EdDSA", algorithm: "Ed25519", parameters: "Ed25519", key_bits: 256, function: "signature" };
const X25519: Asset = { family: "X25519", algorithm: "X25519", parameters: "X25519", key_bits: 256, function: "key_exchange" };

/** sshpk's key type names (`Key#type`, `generatePrivateKey(type)`, `Signature.parse(data, type)`, `derive(newType)`): lib/algs.js `info`. */
const KEY_TYPES: AssetTable = {
  rsa: { family: "RSA", algorithm: "RSA", key_bits: null, function: "signature" },
  dsa: { family: "DSA", algorithm: "DSA", key_bits: null, function: "signature" },
  ecdsa: { family: "ECDSA", algorithm: "ECDSA", key_bits: null, function: "signature" },
  ed25519: ED25519,
  curve25519: X25519,
};

/** sshpk's curve names (`options.curve`, `Key#curve`): lib/algs.js:53-121. */
const CURVES: AssetTable = {
  nistp256: { family: "ECDSA", algorithm: "ECDSA P-256", parameters: "P-256", key_bits: 256, function: "signature" },
  nistp384: { family: "ECDSA", algorithm: "ECDSA P-384", parameters: "P-384", key_bits: 384, function: "signature" },
  nistp521: { family: "ECDSA", algorithm: "ECDSA P-521", parameters: "P-521", key_bits: 521, function: "signature" },
};

/** Calls that return a `PrivateKey`. */
const PRIVATE = ["parsePrivateKey", "PrivateKey.parse", "generatePrivateKey", "PrivateKey.generate"];
/** Calls that return a public `Key`. */
const PUBLIC = ["parseKey", "Key.parse"];
/** Calls that return a `Certificate` read from data. */
const PARSED_CERTIFICATES = ["parseCertificate", "Certificate.parse"];

const DATA_KEY = "the key's type (RSA, DSA, ECDSA, Ed25519 or X25519) is in the key data, not in code; `format` ('auto' by default, key.js:237-238, private-key.js:175-176) names a container, not an algorithm";
const SIGN_HASH = "the key that made the signer decides the algorithm; with no hash argument the hash is the key's default (key.js:145-162: RSA sha256, DSA sha1 or sha256 above 1024 bits, ECDSA sha256/sha384/sha512 by curve, Ed25519 sha512), private-key.js:130-133, key.js:164-166";

/** The methods of a key value. */
function keyMethods(maker: string, isPrivate: boolean): CryptoOp[] {
  const out: CryptoOp[] = [];
  if (isPrivate)
    out.push({ api: `${maker}().createSign`, operation: "sign", function: "signature", algorithm: [{ fromMaker: true }], note: SIGN_HASH });
  out.push({ api: `${maker}().createVerify`, operation: "verify", function: "signature", algorithm: [{ fromMaker: true }], note: SIGN_HASH });
  for (const method of ["createDiffieHellman", "createDH"])
    out.push({
      api: `${maker}().${method}`,
      operation: "key-agreement",
      function: "key_exchange",
      algorithm: [{ fromMaker: true }],
      note: "ECDH on the key's curve for an ECDSA key, X25519 for a curve25519 key, finite-field DH for a DSA key; an RSA or Ed25519 key throws (key.js:226-232, dhe.js:25-82)",
    });
  for (const method of ["toBuffer", "toString"])
    out.push({
      api: `${maker}().${method}`,
      operation: "key-export",
      function: "other",
      algorithm: [{ fromMaker: true }],
      note: `the key decides the algorithm; \`format\` defaults to '${isPrivate ? "pkcs1" : "ssh"}' (${isPrivate ? "private-key.js:48-50" : "key.js:83-85"})`,
    });
  if (isPrivate)
    out.push({
      api: `${maker}().derive`,
      operation: "keygen",
      algorithm: [{ from: 0, names: KEY_TYPES }],
      note: "converts an Ed25519 key to its X25519 (curve25519) key or back (private-key.js:87-124)",
    });
  return out;
}

/** The methods of a certificate read from data. */
function certificateMethods(maker: string): CryptoOp[] {
  return [
    { api: `${maker}().isSignedBy`, operation: "cert-verify", function: "signature", protocol: "X.509", note: "the issuer certificate's key and the certificate's signature algorithm decide (certificate.js:110-121)" },
    { api: `${maker}().isSignedByKey`, operation: "cert-verify", function: "signature", protocol: "X.509", note: "the issuer key and the certificate's signature algorithm decide (certificate.js:154-167)" },
    {
      api: `${maker}().signWith`,
      operation: "sign",
      function: "signature",
      protocol: "X.509",
      algorithm: [{ fromKey: true }],
      key: 0,
      note: "the signing key decides: X.509 signs with `<key type>-<default hash>` (formats/x509.js:459-464), OpenSSH with sha1 for RSA and DSA keys (formats/openssh-cert.js:189-202)",
    },
  ];
}

const SECURITY: LibrarySecurity = {
  library: {
    name: "sshpk",
    ecosystem: "npm",
    modules: ["sshpk"],
    modeledFor: "1.x",
  },
  types: {
    "parseKey()": ["Key"],
    "parsePrivateKey()": ["PrivateKey"],
    "parseCertificate()": ["Certificate"],
  },
  crypto: [
    { api: "parseKey", operation: "key-import", function: "other", note: DATA_KEY },
    { api: "Key.parse", operation: "key-import", function: "other", note: DATA_KEY },
    { api: "parsePrivateKey", operation: "key-import", function: "other", note: DATA_KEY },
    { api: "PrivateKey.parse", operation: "key-import", function: "other", note: DATA_KEY },
    { api: "Key", operation: "key-import", function: "other", algorithm: [{ from: { arg: 0, option: "type" }, names: KEY_TYPES }], note: "a key built from its parts: `type` names the algorithm" },
    { api: "PrivateKey", operation: "key-import", function: "other", algorithm: [{ from: { arg: 0, option: "type" }, names: KEY_TYPES }], note: "a key built from its parts: `type` names the algorithm" },
    ...["generatePrivateKey", "PrivateKey.generate"].map(
      (api): CryptoOp => ({
        api,
        operation: "keygen",
        algorithm: [
          { from: { arg: 1, option: "curve" }, names: CURVES },
          { from: 0, names: KEY_TYPES },
        ],
        note: "only 'ecdsa' and 'ed25519' are generated, anything else throws; an 'ecdsa' key with no `options.curve` is nistp256 (P-256) (private-key.js:206-223)",
      }),
    ),
    ...PRIVATE.flatMap((maker) => keyMethods(maker, true)),
    ...PUBLIC.flatMap((maker) => keyMethods(maker, false)),
    { api: "parseCertificate", operation: "cert-parse", function: "other", protocol: "X.509", note: "an X.509 or OpenSSH certificate: its key and signature algorithm are data, not code" },
    { api: "Certificate.parse", operation: "cert-parse", function: "other", protocol: "X.509", note: "an X.509 or OpenSSH certificate: its key and signature algorithm are data, not code" },
    ...["createCertificate", "Certificate.create"].map(
      (api): CryptoOp => ({
        api,
        operation: "sign",
        function: "signature",
        protocol: "X.509",
        algorithm: [{ fromKey: true }],
        key: 3,
        note: "the issuer key (argument 3) signs it: X.509 with `<key type>-<default hash>` (formats/x509.js:459-464), OpenSSH with sha1 for RSA and DSA keys (formats/openssh-cert.js:189-202); certificate.js:279-370",
      }),
    ),
    ...["createSelfSignedCertificate", "Certificate.createSelfSigned"].map(
      (api): CryptoOp => ({
        api,
        operation: "sign",
        function: "signature",
        protocol: "X.509",
        algorithm: [{ fromKey: true }],
        key: 1,
        note: "the key (argument 1) signs its own certificate: X.509 with `<key type>-<default hash>` (formats/x509.js:459-464), OpenSSH with sha1 for RSA and DSA keys (formats/openssh-cert.js:189-202); certificate.js:186-277",
      }),
    ),
    ...PARSED_CERTIFICATES.flatMap(certificateMethods),
    ...["parseSignature", "Signature.parse"].map(
      (api): CryptoOp => ({
        api,
        operation: "other",
        function: "signature",
        algorithm: [{ from: 1, names: KEY_TYPES }],
        note: "reads a signature's encoding for the key type in argument 1; it neither signs nor verifies",
      }),
    ),
  ],
  inert: [
    "parseFingerprint",
    "Fingerprint.parse",
    "Fingerprint",
    "Fingerprint.isFingerprint",
    "Identity",
    "identityFromDN",
    "identityForHost",
    "identityForUser",
    "identityForEmail",
    "identityFromArray",
    "Identity.parseDN",
    "Identity.forHost",
    "Identity.forUser",
    "Identity.forEmail",
    "Identity.fromArray",
    "Signature",
    "Signature.isSignature",
    "Certificate",
    "Certificate.isCertificate",
    "Key.isKey",
    "PrivateKey.isPrivateKey",
    "FingerprintFormatError",
    "InvalidAlgorithmError",
    "KeyParseError",
    "SignatureParseError",
    "KeyEncryptedError",
    "CertificateParseError",
  ],
};

/**
 * sshpk. `generatePrivateKey(type, { curve })` makes an ECDSA (nistp256 by default) or Ed25519 key; keys read with
 * `parseKey` and `parsePrivateKey` carry their type in the data. A key's `createSign` / `createVerify` /
 * `createDH` follow the key that made them. Certificates are signed by the issuer key. Fingerprints and identities
 * are not cryptography.
 */
export function sshpk() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default sshpk;
