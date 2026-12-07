import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "socks-proxy-agent",
    ecosystem: "npm",
    modules: [
      "socks-proxy-agent"
    ],
    modeledFor: "8.x"
  },
  inert: [
    "SocksProxyAgent"
  ],
  none: "the agent's options take no TLS setting; TLS to the target uses the request's options"
};

/**
 * socks-proxy-agent 8. `new SocksProxyAgent(url, options)`. Its options are the SOCKS proxy's and Node's agent
 * options; TLS to the target takes the request's own options, not the agent's.
 */
export function socksProxyAgent() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default socksProxyAgent;
