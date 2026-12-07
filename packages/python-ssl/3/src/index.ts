import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const versions = {
  SSLv3: "SSL 3.0", TLSv1: "TLS 1.0", TLSv1_1: "TLS 1.1", TLSv1_2: "TLS 1.2", TLSv1_3: "TLS 1.3",
};
const versionValues = Object.fromEntries([
  ...Object.entries(versions).map(([name, label]) => [`ssl.TLSVersion.${name}`, label]),
  ["ssl.TLSVersion.MINIMUM_SUPPORTED", "MINIMUM_SUPPORTED"],
  ["ssl.TLSVersion.MAXIMUM_SUPPORTED", "MAXIMUM_SUPPORTED"],
]);
const versionFlags = Object.fromEntries([
  ...Object.keys(versions).map((name) => [`ssl.OP_NO_${name}`, `OP_NO_${name}`]),
  ["ssl.OP_NO_SSLv2", "OP_NO_SSLv2"],
]);

const SECURITY: LibrarySecurity = {
  library: { name: "ssl", ecosystem: "platform", modules: ["ssl"], modeledFor: "CPython 3.10+" },
  types: { "SSLContext()": ["SSLContext"] },
  results: { create_default_context: "SSLContext()" },
  crypto: [
    { api: "SSLContext", operation: "tls-config", protocol: "TLS", function: "key_exchange", note: "Creates a context. Its protocol argument selects the role and initial verification policy, not the negotiated key or certificate algorithm." },
    { api: "create_default_context", operation: "tls-config", protocol: "TLS", function: "key_exchange", note: "Creates a context with defaults for the specified purpose. Defaults depend on the Python and OpenSSL versions and can be changed before connecting." },
    { api: "SSLContext().load_cert_chain", operation: "key-import", protocol: "TLS", function: "signature", key: { arg: 1, option: "keyfile" }, note: "Loads a certificate chain and its private key. If keyfile is omitted, the key is read from certfile. The external files decide the algorithms." },
    { api: "SSLContext().set_ciphers", operation: "tls-config", protocol: "TLS", function: "key_exchange", note: "Configures the pre-TLS-1.3 cipher list, not TLS 1.3 ciphers or a key exchange group. The peer and the TLS stack negotiate the algorithms." },
    { api: "SSLContext().minimum_version", access: "property-write", writeValue: { kind: "enum", names: versionValues }, operation: "tls-config", protocol: "TLS", function: "key_exchange", note: "Sets the lower bound on protocol versions. The options mask, TLS stack and peer still affect the handshake; the bound does not identify a negotiated algorithm." },
    { api: "SSLContext().maximum_version", access: "property-write", writeValue: { kind: "enum", names: versionValues }, operation: "tls-config", protocol: "TLS", function: "key_exchange", note: "Sets the upper bound on protocol versions. The options mask, TLS stack and peer still affect the handshake; the bound does not identify a negotiated algorithm." },
    { api: "SSLContext().options", access: "property-write", writeValue: { kind: "flags", names: versionFlags }, operation: "tls-config", protocol: "TLS", function: "key_exchange", note: "Edits protocol-disable flags. The runtime may not support all versions, and minimum_version and maximum_version independently constrain them; this edit does not identify a negotiated algorithm." },
  ],
};

export function pythonSsl() {
  return { security: (): LibrarySecurity[] => [SECURITY] };
}

export default pythonSsl;
