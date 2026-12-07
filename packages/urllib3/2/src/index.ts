import type { Arg, ConfigSwitch, CryptoOp, LibrarySecurity } from "@codemod-models/security-facts-1";

const arg = (option: string, arg = -1): Arg => ({ arg, option });
const endpoints = [
  "PoolManager", "poolmanager.PoolManager", "ProxyManager", "poolmanager.ProxyManager",
  "proxy_from_url", "poolmanager.proxy_from_url", "HTTPSConnectionPool",
  "connectionpool.HTTPSConnectionPool", "connection.HTTPSConnection",
];
const endpointArg = (api: string, option: string, poolIndex: number): Arg =>
  arg(option, api.endsWith("HTTPSConnectionPool") ? poolIndex : -1);
const factories = ["util.create_urllib3_context", "util.ssl_.create_urllib3_context"];
const wrap = ["util.ssl_wrap_socket", "util.ssl_.ssl_wrap_socket"];
const versions = (api: string) => [
  endpointArg(api, "ssl_version", 14), endpointArg(api, "ssl_minimum_version", 15),
  endpointArg(api, "ssl_maximum_version", 16),
];
const proxyContext = (api: string): Arg[] => api.endsWith("ProxyManager") ? [arg("proxy_ssl_context", 4)]
  : api.endsWith("proxy_from_url") ? [arg("proxy_ssl_context")] : [];
const identity = (api: string, cert: Arg, key: Arg): CryptoOp => ({
  api, whenArg: [cert], key, operation: "key-import", function: "signature", protocol: "TLS",
  note: "The HTTPS socket wrapper loads the configured certificate chain and private key before wrapping the socket. If a separate key file is omitted, it reads the key from the cert file. The files decide the algorithms; the configuration does not prove a handshake.",
});
const tls = (api: string, note: string, whenArg?: Arg[]): CryptoOp => ({
  api, whenArg, operation: "tls-config", function: "key_exchange", protocol: "TLS", note,
});
const legacyProtocol = ["PROTOCOL_SSLv2", "PROTOCOL_SSLv3", "PROTOCOL_TLSv1", "PROTOCOL_TLSv1_1"];
const legacyMinimum = ["SSLv3", "TLSv1", "TLSv1_1"];
const versionSwitch = (api: string, option: Arg, values: string[], prefix: string): ConfigSwitch => ({
  api, arg: option, concern: "tls-version", unsafe: values.flatMap((value) => [value, `${prefix}.${value}`]),
  note: "Allows a legacy protocol when this option is used to build the context and the runtime supports it. A supplied SSLContext takes precedence on connection and socket wrapper paths.",
});

const SECURITY: LibrarySecurity = {
  library: { name: "urllib3", ecosystem: "pypi", modules: ["urllib3"], modeledFor: "2.6.3" },
  results: Object.fromEntries(factories.map((api) => [api, { module: "ssl", api: "SSLContext()" }])),
  crypto: [
    ...endpoints.flatMap((api) => [
      identity(api, endpointArg(api, "cert_file", 10), endpointArg(api, "key_file", 9)),
      tls(api, "HTTPS uses the supplied origin SSLContext, or configures the new context using ssl_version (deprecated), ssl_minimum_version and ssl_maximum_version. proxy_ssl_context configures the HTTPS proxy separately. Version policy does not fix the negotiated algorithms.",
        [arg("ssl_context"), ...versions(api), ...proxyContext(api)]),
    ]),
    ...factories.map((api) => tls(api, "Creates a client SSLContext: ssl_minimum_version defaults to TLS 1.2, ssl_maximum_version can cap it, and deprecated ssl_version can pin an exact version. ciphers is passed to SSLContext.set_ciphers and does not configure TLS 1.3 cipher suites or establish the negotiated key exchange.")),
    ...wrap.flatMap((api) => [
      identity(api, arg("certfile", 2), arg("keyfile", 1)),
      tls(api, "Uses the supplied SSLContext or creates one with the selected version and pre-TLS-1.3 cipher list. Python/OpenSSL and the peer negotiate the algorithms.", [arg("ssl_version", 6), arg("ciphers", 7), arg("ssl_context", 8)]),
    ]),
  ],
  switches: [
    ...endpoints.flatMap((api) => [
      versionSwitch(api, versions(api)[0]!, legacyProtocol, "ssl"),
      versionSwitch(api, versions(api)[1]!, legacyMinimum, "ssl.TLSVersion"),
    ]),
    ...factories.flatMap((api) => [
      versionSwitch(api, arg("ssl_version", 0), legacyProtocol, "ssl"),
      versionSwitch(api, arg("ssl_minimum_version", 4), legacyMinimum, "ssl.TLSVersion"),
    ]),
    ...wrap.map((api) => versionSwitch(api, arg("ssl_version", 6), legacyProtocol, "ssl")),
  ],
};

export function urllib3() {
  return { security: (): LibrarySecurity[] => [SECURITY] };
}

export default urllib3;
