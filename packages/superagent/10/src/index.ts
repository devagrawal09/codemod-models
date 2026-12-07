import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "superagent",
    ecosystem: "npm",
    modules: [
      "superagent"
    ],
    modeledFor: "10.x"
  },
  types: {
    "agent()": [
      "SuperAgentStatic",
      "Agent"
    ]
  },
  sinks: [
    {
      api: "default",
      kind: "url",
      args: [
        0,
        1
      ]
    },
    {
      api: "get",
      kind: "url",
      args: [
        0
      ]
    },
    {
      api: "post",
      kind: "url",
      args: [
        0
      ]
    },
    {
      api: "put",
      kind: "url",
      args: [
        0
      ]
    },
    {
      api: "patch",
      kind: "url",
      args: [
        0
      ]
    },
    {
      api: "del",
      kind: "url",
      args: [
        0
      ]
    },
    {
      api: "delete",
      kind: "url",
      args: [
        0
      ]
    },
    {
      api: "head",
      kind: "url",
      args: [
        0
      ]
    },
    {
      api: "options",
      kind: "url",
      args: [
        0
      ]
    },
    {
      api: "agent().get",
      kind: "url",
      args: [
        0
      ]
    },
    {
      api: "agent().post",
      kind: "url",
      args: [
        0
      ]
    },
    {
      api: "agent().put",
      kind: "url",
      args: [
        0
      ]
    },
    {
      api: "agent().patch",
      kind: "url",
      args: [
        0
      ]
    },
    {
      api: "agent().del",
      kind: "url",
      args: [
        0
      ]
    },
    {
      api: "agent().delete",
      kind: "url",
      args: [
        0
      ]
    },
    {
      api: "agent().head",
      kind: "url",
      args: [
        0
      ]
    },
    {
      api: "agent().options",
      kind: "url",
      args: [
        0
      ]
    },
    {
      api: "Request",
      kind: "url",
      args: [
        1
      ]
    }
  ],
  actions: [
    {
      api: "default",
      kind: "outbound-request"
    },
    {
      api: "get",
      kind: "outbound-request"
    },
    {
      api: "post",
      kind: "outbound-request"
    },
    {
      api: "put",
      kind: "outbound-request"
    },
    {
      api: "patch",
      kind: "outbound-request"
    },
    {
      api: "del",
      kind: "outbound-request"
    },
    {
      api: "delete",
      kind: "outbound-request"
    },
    {
      api: "head",
      kind: "outbound-request"
    },
    {
      api: "options",
      kind: "outbound-request"
    },
    {
      api: "agent().get",
      kind: "outbound-request"
    },
    {
      api: "agent().post",
      kind: "outbound-request"
    },
    {
      api: "agent().put",
      kind: "outbound-request"
    },
    {
      api: "agent().patch",
      kind: "outbound-request"
    },
    {
      api: "agent().del",
      kind: "outbound-request"
    },
    {
      api: "agent().delete",
      kind: "outbound-request"
    },
    {
      api: "agent().head",
      kind: "outbound-request"
    },
    {
      api: "agent().options",
      kind: "outbound-request"
    }
  ],
  inert: [
    "agent",
    "Response",
    "serialize",
    "parse",
    "buffer",
    "protocols"
  ]
};

/**
 * superagent. `request(url)`, `request(method, url)` and `request.get(url)` (also `post`, `put`, `patch`, `del`,
 * `delete`, `head`, `options`) send a request to `url`; an agent from `request.agent()` has the same helpers.
 *
 * ```js
 * await request.get(url).query({ q }); // the request goes to url
 * ```
 */
export function superagent() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default superagent;
