import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "undici",
    ecosystem: "npm",
    modules: [
      "undici"
    ],
    modeledFor: "8.x"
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
      api: "Request",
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
 * undici. `request(url, options)`, `fetch(url)`, `stream`, `pipeline`, `connect` and `upgrade` send a request to
 * `url`. `new Client(origin)` and `new Pool(origin)` are bound to `origin`; their requests take only a path.
 */
export function undici() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default undici;
