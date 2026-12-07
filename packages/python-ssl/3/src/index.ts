import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: { name: "ssl", ecosystem: "platform", modules: ["ssl"], modeledFor: "CPython 3.10+" },
  types: { "SSLContext()": ["SSLContext"], "create_default_context()": ["SSLContext"] },
  crypto: [
    { api: "SSLContext", operation: "tls-config", protocol: "TLS", function: "key_exchange", note: "Creates a context. Its protocol argument selects the role and initial verification policy, not the negotiated key or certificate algorithm." },
    { api: "create_default_context", operation: "tls-config", protocol: "TLS", function: "key_exchange", note: "Creates a context with defaults for the specified purpose. Defaults depend on the Python and OpenSSL versions and can be changed before connecting." },
  ],
};

export function pythonSsl() {
  return { security: (): LibrarySecurity[] => [SECURITY] };
}

export default pythonSsl;
