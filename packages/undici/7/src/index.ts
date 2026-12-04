import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "undici",
    ecosystem: "npm",
    modules: [
      "undici"
    ],
    modeledFor: "7.x"
  },
  sinks: [
    {
      api: "request",
      kind: "url",
      args: [
        0,
        {
          arg: 0,
          option: "origin"
        },
        {
          arg: 1,
          option: "path"
        }
      ]
    },
    {
      api: "fetch",
      kind: "url",
      args: [
        0,
        {
          arg: 0,
          option: "origin"
        },
        {
          arg: 1,
          option: "path"
        }
      ]
    },
    {
      api: "stream",
      kind: "url",
      args: [
        0,
        {
          arg: 0,
          option: "origin"
        },
        {
          arg: 1,
          option: "path"
        }
      ]
    },
    {
      api: "pipeline",
      kind: "url",
      args: [
        0,
        {
          arg: 0,
          option: "origin"
        },
        {
          arg: 1,
          option: "path"
        }
      ]
    },
    {
      api: "connect",
      kind: "url",
      args: [
        0,
        {
          arg: 0,
          option: "origin"
        },
        {
          arg: 1,
          option: "path"
        }
      ]
    },
    {
      api: "upgrade",
      kind: "url",
      args: [
        0,
        {
          arg: 0,
          option: "origin"
        },
        {
          arg: 1,
          option: "path"
        }
      ]
    },
    {
      api: "Client",
      kind: "url",
      args: [
        0
      ]
    },
    {
      api: "Pool",
      kind: "url",
      args: [
        0
      ]
    },
    {
      api: "BalancedPool",
      kind: "url",
      args: [
        0
      ]
    },
    {
      api: "RoundRobinPool",
      kind: "url",
      args: [
        0
      ]
    },
    {
      api: "H2CClient",
      kind: "url",
      args: [
        0
      ]
    },
    {
      api: "Request",
      kind: "url",
      args: [
        0
      ]
    },
    {
      api: "WebSocket",
      kind: "url",
      args: [
        0
      ]
    },
    {
      api: "WebSocketStream",
      kind: "url",
      args: [
        0
      ]
    },
    {
      api: "EventSource",
      kind: "url",
      args: [
        0
      ]
    }
  ],
  actions: [
    {
      api: "request",
      kind: "outbound-request"
    },
    {
      api: "fetch",
      kind: "outbound-request"
    },
    {
      api: "stream",
      kind: "outbound-request"
    },
    {
      api: "pipeline",
      kind: "outbound-request"
    },
    {
      api: "connect",
      kind: "outbound-request"
    },
    {
      api: "upgrade",
      kind: "outbound-request"
    },
    {
      api: "WebSocket",
      kind: "outbound-request"
    },
    {
      api: "WebSocketStream",
      kind: "outbound-request"
    },
    {
      api: "EventSource",
      kind: "outbound-request"
    }
  ],
  inert: [
    "Agent",
    "setGlobalDispatcher",
    "getGlobalDispatcher",
    "Headers",
    "Response",
    "FormData"
  ]
};

/**
 * undici 7. `request(url, options)`, `fetch(url)`, `stream`, `pipeline`, `connect` and `upgrade` send a request to
 * `url` (with `options.path`, to that path on the URL's origin). `new Client(origin)` and `new Pool(origin)` are bound
 * to `origin`; their requests take only a path. `new WebSocket(url)` and `new EventSource(url)` connect to `url`.
 */
export function undici() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default undici;
