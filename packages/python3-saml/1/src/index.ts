import type { Arg, Asset, AssetTable, CryptoOp, LibrarySecurity } from "@codemod-models/security-facts-1";

const p = (arg: number, option: string): Arg => ({ arg, option });
const opt = (arg: number, option: string | string[]): Arg => ({ arg, option });
const rsa = (algorithm: string): Asset => ({ family: "RSA", algorithm, key_bits: null, function: "signature" });
const digest = (algorithm: string): Asset => ({ family: algorithm, algorithm, key_bits: null, function: "other" });

const RSA_SHA1 = rsa("RSASSA-PKCS1-v1_5 with SHA-1");
const RSA_SHA256 = rsa("RSASSA-PKCS1-v1_5 with SHA-256");
const SHA1 = digest("SHA-1");
const SHA256 = digest("SHA-256");
const AES128: Asset = { family: "AES", algorithm: "AES-128", key_bits: 128, function: "other" };
const RSA_OAEP: Asset = { family: "RSA", algorithm: "RSAES-OAEP", key_bits: null, function: "public_key_encryption" };

/**
 * Signature method URIs (`constants.py:97-106`). Signing defaults to RSA-SHA256, not SHA-1.
 * SHA-1 methods are accepted unless `rejectDeprecatedAlgorithm` is set.
 */
export const SAML_ALGS: AssetTable = {
  RSA_SHA1,
  RSA_SHA256,
  RSA_SHA384: rsa("RSASSA-PKCS1-v1_5 with SHA-384"),
  RSA_SHA512: rsa("RSASSA-PKCS1-v1_5 with SHA-512"),
  DSA_SHA1: { family: "DSA", algorithm: "DSA with SHA-1", key_bits: null, function: "signature" },
  "http://www.w3.org/2000/09/xmldsig#rsa-sha1": RSA_SHA1,
  "http://www.w3.org/2001/04/xmldsig-more#rsa-sha256": RSA_SHA256,
  "http://www.w3.org/2001/04/xmldsig-more#rsa-sha384": rsa("RSASSA-PKCS1-v1_5 with SHA-384"),
  "http://www.w3.org/2001/04/xmldsig-more#rsa-sha512": rsa("RSASSA-PKCS1-v1_5 with SHA-512"),
  "http://www.w3.org/2000/09/xmldsig#dsa-sha1": { family: "DSA", algorithm: "DSA with SHA-1", key_bits: null, function: "signature" },
};

export const FINGERPRINT_ALGS: AssetTable = {
  sha1: SHA1,
  sha256: SHA256,
  sha384: digest("SHA-384"),
  sha512: digest("SHA-512"),
};

const SIGN_NOTE = "signatureAlgorithm defaults to RSA-SHA256; digestAlgorithm defaults to SHA-256 (settings.py:310-313). certFingerprintAlgorithm defaults to sha1 (settings.py:326). rejectDeprecatedAlgorithm defaults to False, so RSA-SHA1 and SHA-1 are accepted (settings.py:316)";

const settingsAlg = (arg: number): CryptoOp["algorithm"] => [
  { from: opt(arg, ["security", "signatureAlgorithm"]), names: SAML_ALGS },
  { absent: [opt(arg, ["security", "signatureAlgorithm"])], default: RSA_SHA256, note: SIGN_NOTE },
  { absent: [opt(arg, ["security", "digestAlgorithm"])], default: SHA256, note: "digestAlgorithm defaults to SHA-256 (settings.py:313)" },
  { absent: [opt(arg, ["idp", "certFingerprintAlgorithm"])], default: SHA1, note: "certFingerprintAlgorithm defaults to sha1 (settings.py:326)" },
];

const signed = (api: string, signArg: number, digestArg: number, note: string): CryptoOp => ({
  api,
  operation: "sign",
  function: "signature",
  protocol: "SAML",
  algorithm: [
    { from: p(signArg, "sign_algorithm"), names: SAML_ALGS },
    { absent: [p(signArg, "sign_algorithm")], default: RSA_SHA256, note },
    { absent: [p(digestArg, "digest_algorithm")], default: SHA256, note: "digest_algorithm defaults to SHA-256" },
  ],
});

const SECURITY: LibrarySecurity = {
  library: { name: "python3-saml", ecosystem: "pypi", modules: ["onelogin"], modeledFor: "1.x" },
  types: {
    "saml2.auth.OneLogin_Saml2_Auth()": ["OneLogin_Saml2_Auth"],
    "saml2.settings.OneLogin_Saml2_Settings()": ["OneLogin_Saml2_Settings"],
    "saml2.response.OneLogin_Saml2_Response()": ["OneLogin_Saml2_Response"],
  },
  crypto: [
    { api: "saml2.settings.OneLogin_Saml2_Settings", operation: "other", protocol: "SAML", algorithm: settingsAlg(0), note: "wantAssertionsSigned and authnRequestsSigned default to False (settings.py:293,300)" },
    { api: "saml2.auth.OneLogin_Saml2_Auth", operation: "other", protocol: "SAML", algorithm: settingsAlg(1), note: "a dict in old_settings is handed to Settings (auth.py:57)" },
    signed("saml2.utils.OneLogin_Saml2_Utils.add_sign", 4, 5, "sign_algorithm defaults to RSA-SHA256 (utils.py:698)"),
    signed("saml2.metadata.OneLogin_Saml2_Metadata.sign_metadata", 3, 4, "sign_algorithm defaults to RSA-SHA256 (metadata.py:194)"),
    {
      api: "saml2.utils.OneLogin_Saml2_Utils.sign_binary",
      operation: "sign",
      function: "signature",
      protocol: "SAML",
      algorithm: [
        { from: p(2, "algorithm"), names: SAML_ALGS },
        { absent: [p(2, "algorithm")], default: RSA_SHA256, note: "algorithm defaults to RSA-SHA256 (utils.py:984)" },
      ],
      key: p(1, "key"),
      payload: p(0, "msg"),
    },
    {
      api: "saml2.utils.OneLogin_Saml2_Utils.generate_name_id",
      operation: "encrypt",
      function: "public_key_encryption",
      protocol: "SAML",
      algorithm: [{ fixed: RSA_OAEP }, { fixed: AES128 }],
      note: "when cert is passed, the NameID is AES-128 and the key is RSA-OAEP. No algorithm argument (utils.py:606-616)",
    },
    {
      api: "saml2.auth.OneLogin_Saml2_Auth().login",
      operation: "sign",
      function: "signature",
      protocol: "SAML",
      algorithm: [{ fromMaker: true }, { absent: [opt(1, ["security", "signatureAlgorithm"])], default: RSA_SHA256, note: SIGN_NOTE }],
      note: "signs only if authnRequestsSigned, which defaults to False (auth.py:432-433, settings.py:293)",
    },
    {
      api: "saml2.auth.OneLogin_Saml2_Auth().logout",
      operation: "sign",
      function: "signature",
      protocol: "SAML",
      algorithm: [{ fromMaker: true }, { absent: [opt(1, ["security", "signatureAlgorithm"])], default: RSA_SHA256, note: SIGN_NOTE }],
      note: "signs only if logoutRequestSigned, which defaults to False (auth.py:491-492, settings.py:294)",
    },
    ...["saml2.auth.OneLogin_Saml2_Auth().validate_request_signature", "saml2.auth.OneLogin_Saml2_Auth().validate_response_signature"].map((api): CryptoOp => ({
      api,
      operation: "verify",
      function: "signature",
      protocol: "SAML",
      algorithm: [
        { from: opt(0, "SigAlg"), names: SAML_ALGS },
        { absent: [opt(0, "SigAlg")], default: RSA_SHA1, note: "a missing SigAlg is treated as RSA-SHA1 (auth.py:689). rejectDeprecatedAlgorithm defaults to False, so that SHA-1 signature is accepted (auth.py:694)" },
      ],
    })),
    {
      api: "saml2.utils.OneLogin_Saml2_Utils.validate_binary_sign",
      operation: "verify",
      function: "signature",
      protocol: "SAML",
      algorithm: [
        { from: p(3, "algorithm"), names: SAML_ALGS },
        { absent: [p(3, "algorithm")], default: RSA_SHA256, note: "algorithm defaults to RSA-SHA256 (utils.py:1010). Auth's redirect check passes RSA-SHA1 when SigAlg is missing, before this default applies (auth.py:689)" },
      ],
    },
    ...["saml2.utils.OneLogin_Saml2_Utils.validate_sign", "saml2.utils.OneLogin_Saml2_Utils.validate_metadata_sign", "saml2.utils.OneLogin_Saml2_Utils.validate_node_sign"].map((api): CryptoOp => ({
      api,
      operation: "verify",
      function: "signature",
      protocol: "SAML",
      algorithm: [
        { fromKey: true },
        { absent: [p(3, "fingerprintalg")], default: SHA1, note: "the signature method is in the XML. fingerprintalg defaults to sha1 (utils.py:790). SHA-1 signatures are accepted unless rejectDeprecatedAlgorithm is set (response.py:700-716)" },
      ],
    })),
    {
      api: "saml2.utils.OneLogin_Saml2_Utils.calculate_x509_fingerprint",
      operation: "other",
      algorithm: [
        { from: p(1, "alg"), names: FINGERPRINT_ALGS },
        { absent: [p(1, "alg")], default: SHA1, note: "alg defaults to sha1, and any other name also hashes SHA-1 (utils.py:496,536-543)" },
      ],
    },
    {
      api: "saml2.response.OneLogin_Saml2_Response().is_valid",
      operation: "verify",
      function: "signature",
      protocol: "SAML",
      algorithm: [{ fromKey: true }],
      note: "the signature method is in the XML. rejectDeprecatedAlgorithm defaults to False, so RSA-SHA1 and SHA-1 are accepted (response.py:655,700-716). wantAssertionsSigned defaults to False",
    },
    {
      api: "saml2.auth.OneLogin_Saml2_Auth().process_response",
      operation: "verify",
      function: "signature",
      protocol: "SAML",
      algorithm: [{ fromMaker: true }, { fromKey: true }],
      note: "calls Response.is_valid. Unsigned assertions are accepted unless wantAssertionsSigned is set (settings.py:300)",
    },
  ],
  guards: [
    { api: "saml2.utils.OneLogin_Saml2_Utils.validate_sign", as: "check", proves: "authentication", note: "returns False on a bad signature" },
    { api: "saml2.utils.OneLogin_Saml2_Utils.validate_binary_sign", as: "check", proves: "authentication", note: "returns False on a bad signature" },
    { api: "saml2.utils.OneLogin_Saml2_Utils.validate_metadata_sign", as: "check", proves: "authentication" },
    { api: "saml2.utils.OneLogin_Saml2_Utils.validate_node_sign", as: "check", proves: "authentication" },
    { api: "saml2.response.OneLogin_Saml2_Response().is_valid", as: "check", proves: "authentication", note: "returns False on a bad response" },
    { api: "saml2.auth.OneLogin_Saml2_Auth().process_response", as: "check", proves: "authentication", note: "records invalid_response; does not raise for a bad signature" },
    { api: "saml2.auth.OneLogin_Saml2_Auth().validate_request_signature", as: "check", proves: "authentication" },
    { api: "saml2.auth.OneLogin_Saml2_Auth().validate_response_signature", as: "check", proves: "authentication" },
  ],
  inert: ["saml2", "saml2.auth", "saml2.settings", "saml2.utils", "saml2.constants", "saml2.metadata", "saml2.response", "saml2.xml_utils"],
};

/**
 * python3-saml 1 (`import onelogin.saml2`). Signing defaults to **RSA-SHA256** and digest **SHA-256**,
 * not SHA-1. A redirect signature with no `SigAlg` is verified as **RSA-SHA1**. Certificate fingerprints
 * default to **SHA-1**. `rejectDeprecatedAlgorithm` defaults to False, so SHA-1 signatures are accepted.
 * No post-quantum algorithm.
 */
export function python3Saml() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default python3Saml;
