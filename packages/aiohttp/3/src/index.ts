import type { Arg, ConfigSwitch, CryptoOp, LibrarySecurity } from "@codemod-models/security-facts-1";

const sessions = ["ClientSession", "client.ClientSession"];
const connectors = ["TCPConnector", "connector.TCPConnector"];
const requests = ["request", "client.request",
  ...sessions.flatMap((api) => ["request", "get", "options", "head", "post", "put", "patch", "delete", "ws_connect"]
    .map((method) => `${api}().${method}`)),
];
const arg = (option: string): Arg => ({ arg: -1, option });
const tls = (api: string, where: string): CryptoOp => ({
  api, whenArg: [arg("ssl"), arg("ssl_context"), arg("verify_ssl"), arg("fingerprint")],
  operation: "tls-config", function: "key_exchange", protocol: "TLS",
  note: `${where} On a TLS URL, an SSLContext supplies the policy, False skips peer verification without disabling encryption, and Fingerprint selects certificate pinning. No handshake, negotiated algorithm or verification outcome is proved.`,
});
const switches = (api: string): ConfigSwitch => ({
  api, arg: arg("ssl"), concern: "tls-verify", unsafe: [false],
  note: "For HTTPS/WSS, ssl=False uses an unverified context rather than disabling TLS.",
});

const SECURITY: LibrarySecurity = {
  library: { name: "aiohttp", ecosystem: "pypi", modules: ["aiohttp"], modeledFor: "3.13.3" },
  types: Object.fromEntries(sessions.map((api) => [`${api}()`, ["ClientSession"]])),
  crypto: [
    ...connectors.map((api) => tls(api, "Sets the connector's default TLS policy; a per-request SSLContext or other explicit override takes precedence.")),
    ...requests.map((api) => tls(api, "Uses the per-request TLS policy in preference to the connector default.")),
  ],
  switches: [...connectors, ...requests].map(switches),
  inert: [...sessions, ...sessions.map((api) => `${api}().close`)],
};

export function aiohttp() {
  return { security: (): LibrarySecurity[] => [SECURITY] };
}

export default aiohttp;
