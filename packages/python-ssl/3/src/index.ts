import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: { name: "ssl", ecosystem: "platform", modules: ["ssl"], modeledFor: "CPython 3.10+" },
  types: { "SSLContext()": ["SSLContext"] },
  results: { create_default_context: "SSLContext()" },
  crypto: [
    { api: "SSLContext", operation: "tls-config", protocol: "TLS", function: "key_exchange", note: "Creates a context. Its protocol argument selects the role and initial verification policy, not the negotiated key or certificate algorithm." },
    { api: "create_default_context", operation: "tls-config", protocol: "TLS", function: "key_exchange", note: "Creates a context with defaults for the specified purpose. Defaults depend on the Python and OpenSSL versions and can be changed before connecting." },
    { api: "SSLContext().load_cert_chain", operation: "key-import", protocol: "TLS", function: "signature", key: { arg: 1, option: "keyfile" }, note: "Loads a certificate chain and its private key. If keyfile is omitted, the key is read from certfile. The external files decide the algorithms." },
    { api: "SSLContext().set_ciphers", operation: "tls-config", protocol: "TLS", function: "key_exchange", note: "Configures the pre-TLS-1.3 cipher list, not TLS 1.3 ciphers or a key exchange group. The peer and the TLS stack negotiate the algorithms." },
  ],
};

export function pythonSsl() {
  return { security: (): LibrarySecurity[] => [SECURITY] };
}

export default pythonSsl;
