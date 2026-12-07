import type { Arg, Asset, AssetTable, CryptoOp, LibrarySecurity } from "@codemod-models/security-facts-1";

const p = (arg: number, option: string): Arg => ({ arg, option });
const rsa = (algorithm: string): Asset => ({ family: "RSA", algorithm, key_bits: null, function: "signature" });
const digest = (name: string): Asset => ({ family: name, algorithm: name, key_bits: null, function: "other" });

const RSA_SHA1 = rsa("RSASSA-PKCS1-v1_5 with SHA-1");
const SHA1 = digest("SHA-1");
const DES192: Asset = { family: "3DES", algorithm: "TripleDES-CBC", key_bits: 192, function: "other" };
const RSA_OAEP: Asset = { family: "RSA", algorithm: "RSAES-OAEP with SHA-1", key_bits: null, function: "public_key_encryption" };

/**
 * Signature method URIs (`xmldsig/__init__.py:35-57`). `sig_default` is RSA-SHA1.
 * `digest_default` is SHA-1. RSA-SHA1 is in `SIG_ALLOWED_ALG`, so verification accepts it.
 */
export const SAML_SIGS: AssetTable = {
  SIG_RSA_SHA1: RSA_SHA1,
  SIG_RSA_SHA224: rsa("RSASSA-PKCS1-v1_5 with SHA-224"),
  SIG_RSA_SHA256: rsa("RSASSA-PKCS1-v1_5 with SHA-256"),
  SIG_RSA_SHA384: rsa("RSASSA-PKCS1-v1_5 with SHA-384"),
  SIG_RSA_SHA512: rsa("RSASSA-PKCS1-v1_5 with SHA-512"),
  "http://www.w3.org/2000/09/xmldsig#rsa-sha1": RSA_SHA1,
  "http://www.w3.org/2001/04/xmldsig-more#rsa-sha224": rsa("RSASSA-PKCS1-v1_5 with SHA-224"),
  "http://www.w3.org/2001/04/xmldsig-more#rsa-sha256": rsa("RSASSA-PKCS1-v1_5 with SHA-256"),
  "http://www.w3.org/2001/04/xmldsig-more#rsa-sha384": rsa("RSASSA-PKCS1-v1_5 with SHA-384"),
  "http://www.w3.org/2001/04/xmldsig-more#rsa-sha512": rsa("RSASSA-PKCS1-v1_5 with SHA-512"),
};

const SIGN_NOTE = "falls back to DefaultSignature: RSA-SHA1 and SHA-1, unless config.signing_algorithm / digest_algorithm is set (xmldsig/__init__.py:24,49, entity.py:143-144)";

const signOp = (api: string, signArg: Arg, digestArg?: Arg): CryptoOp => ({
  api,
  operation: "sign",
  function: "signature",
  protocol: "SAML",
  algorithm: [
    { from: signArg, names: SAML_SIGS },
    { fromMaker: true },
    { absent: [signArg], default: RSA_SHA1, note: SIGN_NOTE },
    ...(digestArg ? [{ absent: [digestArg], default: SHA1, note: "digest defaults to SHA-1 (xmldsig/__init__.py:24)" }] : []),
  ],
});

const SECURITY: LibrarySecurity = {
  library: { name: "pysaml2", ecosystem: "pypi", modules: ["saml2"], modeledFor: "7.x" },
  types: {
    "client.Saml2Client()": ["Saml2Client"],
    "client_base.Base()": ["Base"],
    "server.Server()": ["Server"],
    "entity.Entity()": ["Entity"],
    "config.Config()": ["Config"],
    "config.SPConfig()": ["SPConfig"],
    "config.IdPConfig()": ["IdPConfig"],
    "sigver.SecurityContext()": ["SecurityContext"],
    "xmldsig.DefaultSignature()": ["DefaultSignature"],
    "response.AuthnResponse()": ["AuthnResponse"],
  },
  crypto: [
    {
      api: "xmldsig.DefaultSignature",
      operation: "other",
      protocol: "SAML",
      algorithm: [
        { from: p(0, "sign_alg"), names: SAML_SIGS },
        { absent: [p(0, "sign_alg")], default: RSA_SHA1, note: "sign_alg defaults to sig_default, RSA-SHA1 (xmldsig/__init__.py:49,81-82)" },
        { absent: [p(1, "digest_alg")], default: SHA1, note: "digest_alg defaults to digest_default, SHA-1 (xmldsig/__init__.py:24,85-86)" },
      ],
    },
    {
      api: "sigver.pre_signature_part",
      operation: "sign",
      function: "signature",
      protocol: "SAML",
      algorithm: [
        { from: p(4, "sign_alg"), names: SAML_SIGS },
        { absent: [p(4, "sign_alg")], default: RSA_SHA1, note: "a missing or empty sign_alg uses DefaultSignature, RSA-SHA1 (sigver.py:1775-1776)" },
        { absent: [p(3, "digest_alg")], default: SHA1, note: "a missing or empty digest_alg uses DefaultSignature, SHA-1 (sigver.py:1773-1774)" },
      ],
    },
    {
      api: "sigver.pre_encryption_part",
      operation: "encrypt",
      function: "public_key_encryption",
      protocol: "SAML",
      algorithm: [
        { absent: [{ arg: -1, option: "msg_enc" }], default: DES192, note: "msg_enc defaults to tripledes-cbc (sigver.py:1837). The shipped template is the same (data/templates/template_enc.xml:5)" },
        { absent: [{ arg: -1, option: "key_enc" }], default: RSA_OAEP, note: "key_enc defaults to rsa-oaep-mgf1p, RSA-OAEP with SHA-1 (sigver.py:1838, template_enc.xml:8)" },
      ],
    },
    {
      api: "sigver.SecurityContext",
      operation: "other",
      protocol: "SAML",
      algorithm: [{ absent: [p(7, "encrypt_key_type")], default: DES192, note: "encrypt_key_type defaults to des-192, a 192-bit 3DES session key (sigver.py:1185)" }],
    },
    {
      api: "sigver.SecurityContext().encrypt_assertion",
      operation: "encrypt",
      function: "other",
      protocol: "SAML",
      algorithm: [{ absent: [p(3, "key_type")], default: DES192, note: "key_type defaults to des-192 (sigver.py:1276)" }],
    },
    {
      api: "sigver.CryptoBackendXmlSec1().encrypt_assertion",
      operation: "encrypt",
      function: "other",
      protocol: "SAML",
      algorithm: [{ absent: [p(3, "key_type")], default: DES192, note: "key_type defaults to des-192 (sigver.py:688)" }],
    },
    ...["config.Config().load", "config.SPConfig().load", "config.IdPConfig().load"].map((api): CryptoOp => ({
      api,
      operation: "other",
      protocol: "SAML",
      algorithm: [
        { from: { arg: 0, option: "signing_algorithm" }, names: SAML_SIGS },
        { absent: [{ arg: 0, option: "signing_algorithm" }], default: RSA_SHA1, note: "signing_algorithm defaults to None; Entity then uses RSA-SHA1 (config.py:230, entity.py:143)" },
        { absent: [{ arg: 0, option: "digest_algorithm" }], default: SHA1, note: "digest_algorithm defaults to None; Entity then uses SHA-1 (config.py:231, entity.py:144)" },
      ],
    })),
    ...["entity.Entity", "client.Saml2Client", "client_base.Base", "server.Server"].map((api): CryptoOp => ({
      api,
      operation: "other",
      protocol: "SAML",
      algorithm: [{ fromMaker: true }, { absent: [p(0, "signing_algorithm")], default: RSA_SHA1, note: `${SIGN_NOTE}. want_assertions_signed defaults to False (client_base.py:167). verify_ssl_cert defaults to False (config.py:186)` }],
    })),
    signOp("entity.Entity().sign", p(4, "sign_alg"), p(5, "digest_alg")),
    signOp("client.Saml2Client().sign", p(4, "sign_alg"), p(5, "digest_alg")),
    signOp("client_base.Base().sign", p(4, "sign_alg"), p(5, "digest_alg")),
    signOp("server.Server().sign", p(4, "sign_alg"), p(5, "digest_alg")),
    signOp("entity.Entity().apply_binding", p(6, "sigalg")),
    signOp("client.Saml2Client().apply_binding", p(6, "sigalg")),
    signOp("server.Server().apply_binding", p(6, "sigalg")),
    signOp("client.Saml2Client().prepare_for_authenticate", p(9, "sigalg"), p(10, "digest_alg")),
    signOp("client.Saml2Client().create_authn_request", p(11, "sign_alg"), p(12, "digest_alg")),
    signOp("client_base.Base().create_authn_request", p(11, "sign_alg"), p(12, "digest_alg")),
    signOp("client.Saml2Client().global_logout", p(4, "sign_alg"), p(5, "digest_alg")),
    signOp("client.Saml2Client().do_logout", p(6, "sign_alg"), p(7, "digest_alg")),
    signOp("server.Server().create_authn_response", p(17, "sign_alg"), p(18, "digest_alg")),
    {
      api: "response.AuthnResponse().verify",
      operation: "verify",
      function: "signature",
      protocol: "SAML",
      algorithm: [{ fromKey: true }],
      note: "the signature method is in the XML. SIG_ALLOWED_ALG includes RSA-SHA1, so a SHA-1 signature verifies (xmldsig/__init__.py:50-51)",
    },
    {
      api: "sigver.SecurityContext().verify_signature",
      operation: "verify",
      function: "signature",
      protocol: "SAML",
      algorithm: [{ fromKey: true }],
      note: "the signature method is in the XML. RSA-SHA1 is allowed",
    },
    {
      api: "client.Saml2Client().parse_authn_request_response",
      operation: "verify",
      function: "signature",
      protocol: "SAML",
      algorithm: [{ fromMaker: true }, { fromKey: true }],
      note: "verifies the response. RSA-SHA1 is in the allow-list. want_assertions_signed defaults to False (client_base.py:167)",
    },
  ],
  switches: [
    ...["config.Config().load", "config.SPConfig().load", "config.IdPConfig().load"].flatMap((api) => [
      { api, arg: { arg: 0, option: "verify_ssl_cert" }, concern: "tls-verify" as const, unsafe: "absent" as const, note: "verify_ssl_cert defaults to False (config.py:186)" },
      { api, arg: { arg: 0, option: "verify_ssl_cert" }, concern: "tls-verify" as const, unsafe: [false], note: "False skips TLS certificate checks (config.py:186)" },
    ]),
  ],
  guards: [
    { api: "response.AuthnResponse().verify", as: "check", proves: "authentication", note: "raises on a bad signature" },
    { api: "sigver.SecurityContext().verify_signature", as: "check", proves: "authentication" },
    { api: "client.Saml2Client().parse_authn_request_response", as: "check", proves: "authentication" },
  ],
  inert: ["xmldsig", "sigver", "entity", "client", "client_base", "server", "config", "response", "metadata", "saml", "samlp"],
};

/**
 * pysaml2 7 (`import saml2`). `DefaultSignature` signs **RSA-SHA1** and digests **SHA-1** unless
 * `sign_alg` / `digest_alg` (or `config.signing_algorithm` / `digest_algorithm`) is set.
 * Assertion encryption defaults to **TripleDES** (`des-192`) and RSA-OAEP with SHA-1.
 * `verify_ssl_cert` defaults to False. No post-quantum algorithm.
 */
export function pysaml2() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default pysaml2;
