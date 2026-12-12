import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "node-fetch",
    ecosystem: "npm",
    modules: [
      "node-fetch"
    ],
    modeledFor: "2.x"
  },
  sinks: [
    {
      api: "default",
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
      api: "default",
      kind: "outbound-request"
    }
  ],
  inert: [
    "Headers",
    "Response",
    "AbortError",
    "FetchError",
    "isRedirect"
  ]
};

/**
 * node-fetch 2 (CommonJS `module.exports = fetch`, with `fetch.default`; `lib/index.mjs` for ESM). `fetch(url, options)`
 * sends a request to `url`, or to the URL of a `Request`.
 */
export function nodeFetch() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default nodeFetch;

export {
  EXPORTS,
  EXTRA_OPTIONS,
  MODULE,
  RESPONSE_EXTRAS,
  STANDARD_OPTIONS,
  callAt,
  findBindings,
  findCalls,
  literal,
  responseUses,
  sameNamed,
  usesOf,
} from "./reads.ts";
export type { BindingForm, NodeFetchBinding, NodeFetchCall } from "./reads.ts";
