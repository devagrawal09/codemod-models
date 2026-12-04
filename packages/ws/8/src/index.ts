import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "ws",
    ecosystem: "npm",
    modules: [
      "ws"
    ],
    modeledFor: "8.x"
  },
  sinks: [
    {
      api: "WebSocket",
      kind: "url",
      args: [
        0
      ]
    },
    {
      api: "default",
      kind: "url",
      args: [
        0
      ]
    },
    {
      api: "createWebSocketStream",
      kind: "url",
      args: [
        0
      ]
    }
  ],
  actions: [
    {
      api: "WebSocket",
      kind: "outbound-request"
    },
    {
      api: "default",
      kind: "outbound-request"
    }
  ],
  inert: [
    "WebSocketServer",
    "Server"
  ]
};

/**
 * ws. `new WebSocket(address, protocols, options)` connects to `address`.
 */
export function ws() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default ws;
