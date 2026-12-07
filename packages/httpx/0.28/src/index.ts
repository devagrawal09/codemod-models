import type { Arg, ConfigSwitch, CryptoOp, LibrarySecurity } from "@codemod-models/security-facts-1";

const aliases = (module: string, names: string[]) => names.flatMap((name) => [name, `${module}.${name}`]);
const requests = aliases("_api", ["request", "stream", "get", "options", "head", "post", "put", "patch", "delete"]);
const clients = aliases("_client", ["Client", "AsyncClient"]);
const transports = aliases("_transports.default", ["HTTPTransport", "AsyncHTTPTransport"])
  .concat(["_transports.HTTPTransport", "_transports.AsyncHTTPTransport"]);
const factories = aliases("_config", ["create_ssl_context"]);
const verify = (arg: number): Arg => ({ arg, option: "verify" });
const identity = (api: string, arg: number): CryptoOp => ({
  api, whenArg: [{ arg, option: "cert" }], operation: "key-import", function: "signature", protocol: "TLS",
  note: "The built-in transport's SSL context factory loads cert (a PEM path or a tuple of paths and optional password). Deprecated: load the certificate and private key into an SSLContext and pass it as verify instead. A custom transport or deprecated verify CA-path string can bypass this load. The identity's files decide the algorithms.",
});
const tls = (api: string, arg: number): CryptoOp => ({
  api, whenArg: [verify(arg)], operation: "tls-config", function: "key_exchange", protocol: "TLS",
  note: "The built-in transport uses the SSLContext passed as verify; booleans select verification defaults and a deprecated string selects CA trust material. A custom transport may bypass this setting. No negotiated algorithms or verification outcome are established.",
});
const switches = (api: string, arg: number): ConfigSwitch => ({
  api, arg: verify(arg), concern: "tls-verify", unsafe: [false],
  note: "verify=False disables peer certificate and hostname verification in the built-in transport.",
});

const SECURITY: LibrarySecurity = {
  library: { name: "httpx", ecosystem: "pypi", modules: ["httpx"], modeledFor: "0.28.1" },
  types: Object.fromEntries(clients.map((api) => [`${api}()`, [api.split(".").at(-1)!]])),
  results: Object.fromEntries(factories.map((api) => [api, { module: "ssl", api: "SSLContext()" }])),
  crypto: [
    ...[...clients, ...transports].flatMap((api) => [identity(api, -1), tls(api, -1)]),
    ...requests.map((api) => tls(api, -1)),
    ...factories.flatMap((api): CryptoOp[] => [
      identity(api, 1),
      { ...tls(api, 0), whenArg: undefined, note: "Creates an SSLContext or returns the context passed as verify. No TLS handshake or negotiated algorithms at this call." },
    ]),
  ],
  switches: [
    ...[...clients, ...transports, ...requests].map((api) => switches(api, -1)),
    ...factories.map((api) => switches(api, 0)),
  ],
  inert: clients.flatMap((api) => ["build_request", "send", "request", "stream", "get", "options", "head", "post", "put", "patch", "delete"]
    .map((method) => `${api}().${method}`)),
};

export function httpx() {
  return { security: (): LibrarySecurity[] => [SECURITY] };
}

export default httpx;
