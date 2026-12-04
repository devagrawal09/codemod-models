import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "@anthropic-ai/sdk",
    ecosystem: "npm",
    modules: [
      "@anthropic-ai/sdk"
    ],
    modeledFor: "1.x"
  },
  types: {
    "default()": [
      "Anthropic"
    ],
    "Anthropic()": [
      "Anthropic"
    ]
  },
  actions: [
    {
      api: "default().messages.create",
      kind: "outbound-request"
    },
    {
      api: "default().messages.parse",
      kind: "outbound-request"
    },
    {
      api: "default().messages.stream",
      kind: "outbound-request"
    },
    {
      api: "default().messages.batches.create",
      kind: "outbound-request"
    },
    {
      api: "default().messages.countTokens",
      kind: "outbound-request"
    },
    {
      api: "default().beta.messages.create",
      kind: "outbound-request"
    },
    {
      api: "default().beta.messages.parse",
      kind: "outbound-request"
    },
    {
      api: "default().beta.messages.stream",
      kind: "outbound-request"
    },
    {
      api: "default().beta.messages.countTokens",
      kind: "outbound-request"
    },
    {
      api: "default().beta.messages.toolRunner",
      kind: "outbound-request"
    },
    {
      api: "Anthropic().messages.create",
      kind: "outbound-request"
    },
    {
      api: "Anthropic().messages.parse",
      kind: "outbound-request"
    },
    {
      api: "Anthropic().messages.stream",
      kind: "outbound-request"
    },
    {
      api: "Anthropic().messages.batches.create",
      kind: "outbound-request"
    },
    {
      api: "Anthropic().messages.countTokens",
      kind: "outbound-request"
    },
    {
      api: "Anthropic().beta.messages.create",
      kind: "outbound-request"
    },
    {
      api: "Anthropic().beta.messages.parse",
      kind: "outbound-request"
    },
    {
      api: "Anthropic().beta.messages.stream",
      kind: "outbound-request"
    },
    {
      api: "Anthropic().beta.messages.countTokens",
      kind: "outbound-request"
    },
    {
      api: "Anthropic().beta.messages.toolRunner",
      kind: "outbound-request"
    }
  ],
  inert: [
    "default",
    "Anthropic",
    "toFile"
  ]
};

/**
 * @anthropic-ai/sdk. `new Anthropic().messages.create(...)` and its relatives send a request to the API,
 * billed to the account whose key the client holds.
 */
export function anthropicAiSdk() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default anthropicAiSdk;
