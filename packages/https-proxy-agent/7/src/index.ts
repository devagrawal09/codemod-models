import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "https-proxy-agent",
    ecosystem: "npm",
    modules: [
      "https-proxy-agent"
    ],
    modeledFor: "7.x"
  },
  switches: [
    {
      api: "HttpsProxyAgent",
      arg: {
        arg: 1,
        option: "rejectUnauthorized"
      },
      concern: "tls-verify",
      unsafe: [
        false
      ],
      note: "the TLS connection to an https proxy"
    }
  ],
  inert: [
    "HttpsProxyAgent"
  ]
};

/**
 * https-proxy-agent 7. `new HttpsProxyAgent(proxyUrl, options)`; for an `https:` proxy the options are Node's
 * `tls.ConnectionOptions`, so `rejectUnauthorized: false` stops verifying the proxy's certificate.
 */
export function httpsProxyAgent() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default httpsProxyAgent;
