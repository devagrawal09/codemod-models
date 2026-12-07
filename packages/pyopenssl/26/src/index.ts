import type { Arg, AssetTable, CryptoOp, LibrarySecurity } from "@codemod-models/security-facts-1";

const p = (arg: number, option: string): Arg => ({ arg, option });

/** `crypto.PKey().generate_key(type, bits)` key types (crypto.py:112-115, 350-405): RSA and DSA only. */
export const KEY_TYPES: AssetTable = {
  TYPE_RSA: { family: "RSA", algorithm: "RSA", key_bits: null, function: "other" },
  TYPE_DSA: { family: "DSA", algorithm: "DSA", key_bits: null, function: "signature" },
};

const C = "crypto";
const KEY_NOTE = "the key material decides the algorithm and size";
const TLS_NOTE = "TLS: the key exchange and certificate algorithms are negotiated; the OpenSSL build's defaults decide the groups. A new Context verifies nothing until set_verify(VERIFY_PEER) (OpenSSL's SSL_CTX default mode is VERIFY_NONE)";

const SECURITY: LibrarySecurity = {
  library: { name: "pyopenssl", ecosystem: "pypi", modules: ["OpenSSL"], modeledFor: "26.x" },
  types: { [`${C}.PKey()`]: ["PKey"], [`${C}.X509()`]: ["X509"], [`${C}.X509StoreContext()`]: ["X509StoreContext"], "SSL.Context()": ["Context"], "SSL.Connection()": ["Connection"] },
  crypto: [
    { api: `${C}.PKey().generate_key`, operation: "keygen", function: "other", algorithm: [{ from: p(0, "type"), names: KEY_TYPES }], keySize: p(1, "bits"), note: "no default: type (TYPE_RSA or TYPE_DSA) and bits are required; deprecated in favor of cryptography" },
    { api: `${C}.PKey.from_cryptography_key`, operation: "key-import", function: "other", algorithm: [{ fromKey: true }], key: p(0, "crypto_key"), note: "the cryptography key passed in decides" },
    ...[`${C}.load_privatekey`, `${C}.load_publickey`].map((api): CryptoOp => ({ api, operation: "key-import", function: "other", algorithm: [{ fromKey: true }], note: KEY_NOTE })),
    { api: `${C}.load_certificate`, operation: "cert-parse", function: "other", protocol: "X.509", note: "the certificate's key and signature algorithm are data, not code" },
    ...[`${C}.X509()`, `${C}.load_certificate()`].map((r): CryptoOp => ({ api: `${r}.sign`, operation: "sign", function: "signature", protocol: "X.509", algorithm: [{ fromKey: true }], key: p(0, "pkey"), note: "the signing key's type decides; deprecated in favor of cryptography's CertificateBuilder" })),
    { api: `${C}.X509StoreContext().verify_certificate`, operation: "cert-verify", function: "signature", protocol: "X.509", note: "the chain's certificates decide" },
    { api: `${C}.dump_privatekey`, operation: "key-export", function: "other", algorithm: [{ fromKey: true }], key: p(1, "pkey") },
    { api: `${C}.dump_publickey`, operation: "key-export", function: "other", algorithm: [{ fromKey: true }], key: p(1, "pkey") },
    { api: "SSL.Context", operation: "tls-config", function: "key_exchange", protocol: "TLS", note: TLS_NOTE },
    ...["use_privatekey", "use_privatekey_file"].map((m): CryptoOp => ({ api: `SSL.Context().${m}`, operation: "key-import", function: "signature", protocol: "TLS", algorithm: [{ fromKey: true }], key: p(0, m === "use_privatekey" ? "pkey" : "keyfile"), note: "the server or client key's type decides" })),
  ],
  switches: [{ api: "SSL.Context().set_verify", arg: p(0, "mode"), concern: "tls-verify", unsafe: ["VERIFY_NONE"], note: "VERIFY_NONE accepts any peer certificate (SSL.py:1332)" }],
  inert: ["rand", "version", "crypto.Error", "crypto.X509Name", "crypto.X509Store", "crypto.FILETYPE_PEM", "crypto.FILETYPE_ASN1", "crypto.dump_certificate", "SSL.Connection", "SSL.Error", "SSL.VERIFY_PEER", "SSL.VERIFY_NONE", "SSL.TLS_METHOD", "SSL.TLS_CLIENT_METHOD", "SSL.TLS_SERVER_METHOD"],
};

/**
 * pyOpenSSL 26 (`import OpenSSL`): `crypto.PKey().generate_key(TYPE_RSA | TYPE_DSA, bits)`, key and
 * certificate loading, `X509.sign`, and `SSL.Context` (TLS, negotiated; no peer verification until
 * `set_verify(VERIFY_PEER)`). Most of `crypto` is deprecated in favor of pyca/cryptography.
 */
export function pyopenssl() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default pyopenssl;
