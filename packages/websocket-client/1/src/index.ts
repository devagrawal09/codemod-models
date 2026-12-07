import type { ConfigSwitch, CryptoOp, LibrarySecurity } from "@codemod-models/security-facts-1";

const TLS_DEFAULTS =
  "For wss:// with the library-created context: ssl.PROTOCOL_TLS_CLIENT, ssl.CERT_REQUIRED and hostname checking by default; " +
  "an sslopt context delegates protocol and verification settings to the supplied SSLContext. " +
  "Python/OpenSSL and the peer negotiate the algorithms; certificates and keys are external (_http.py:252–368).";
const CONNECTION =
  "ws:// is plaintext; a preconnected socket bypasses the library TLS wrapper (_http.py:136–166).";

// The public API is re-exported at `websocket`; direct imports from the defining modules also occur.
const core = (name: string) => [name, `_core.${name}`];
const app = (name: string) => [name, `_app.${name}`];
const factory = core("create_connection");
const lowLevel = core("WebSocket");
const highLevel = app("WebSocketApp");
const configure = [
  ...factory.map((api) => ({ api, arg: -1, note: CONNECTION })),
  ...lowLevel.map((api) => ({ api, arg: 2, note: "Stores sslopt for connect(); the constructor does not open a connection." })),
  ...highLevel.map((api) => ({ api: `${api}().run_forever`, arg: 1, note: CONNECTION })),
];
const lowLevelConnect = lowLevel.map((api) => `${api}().connect`);
const tls = (api: string, note: string): CryptoOp => ({
  api, operation: "tls-config", function: "key_exchange", protocol: "TLS", note: `${note} ${TLS_DEFAULTS}`,
});

const switches = configure.flatMap(({ api, arg }): ConfigSwitch[] => [
  {
    api, arg: { arg, option: ["sslopt", "cert_reqs"] }, concern: "tls-verify",
    unsafe: ["CERT_NONE", "ssl.CERT_NONE", 0],
    note: "CERT_NONE skips certificate and hostname verification on library-wrapped wss:// with no custom context. Explicit check_hostname=True with CERT_NONE raises an error (_http.py:293–310).",
  },
  {
    api, arg: { arg, option: ["sslopt", "check_hostname"] }, concern: "tls-verify", unsafe: [false],
    note: "Disables hostname matching on library-wrapped wss:// with no custom context; does not by itself disable certificate verification (_http.py:293–310).",
  },
  {
    api, arg: { arg, option: ["sslopt", "ssl_version"] }, concern: "tls-version",
    unsafe: ["PROTOCOL_SSLv2", "ssl.PROTOCOL_SSLv2", "PROTOCOL_SSLv3", "ssl.PROTOCOL_SSLv3", "PROTOCOL_TLSv1", "ssl.PROTOCOL_TLSv1", "PROTOCOL_TLSv1_1", "ssl.PROTOCOL_TLSv1_1"],
    note: "Pins a legacy protocol where the runtime supports that constant; a supplied SSLContext takes precedence (_http.py:255–257).",
  },
]);

const socketIO = [
  "next", "fileno", "set_mask_key", "gettimeout", "settimeout", "getsubprotocol", "getstatus",
  "getheaders", "is_ssl", "send", "send_text", "send_bytes", "send_frame", "send_binary", "ping",
  "pong", "recv", "recv_data", "recv_data_frame", "recv_frame", "send_close", "close", "abort", "shutdown",
];
const appIO = ["send", "send_text", "send_bytes", "close", "ready", "create_dispatcher"];

const SECURITY: LibrarySecurity = {
  library: { name: "websocket-client", ecosystem: "pypi", modules: ["websocket"], modeledFor: "1.x" },
  types: Object.fromEntries([
    ...lowLevel.map((api) => [`${api}()`, ["WebSocket"]]),
    ...highLevel.map((api) => [`${api}()`, ["WebSocketApp"]]),
  ]),
  crypto: [
    ...configure.map(({ api, note }) => tls(api, note)),
    ...lowLevelConnect.map((api) => tls(api, `Uses sslopt saved by the constructor, not a connect keyword (_core.py:278–281). ${CONNECTION}`)),
  ],
  switches,
  inert: [
    ...highLevel,
    ...[...lowLevel, ...factory].flatMap((api) => socketIO.map((method) => `${api}().${method}`)),
    ...highLevel.flatMap((api) => appIO.map((method) => `${api}().${method}`)),
    "ABNF.create_frame", "enableTrace", "getdefaulttimeout", "setdefaulttimeout", "set_reconnect",
  ],
};

/** Public-key inventory facts for the Python distribution `websocket-client` (`import websocket`). */
export function websocketClient() {
  return { security: (): LibrarySecurity[] => [SECURITY] };
}

export default websocketClient;
