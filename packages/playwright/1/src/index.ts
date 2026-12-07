import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "playwright",
    ecosystem: "npm",
    modules: [
      "playwright",
      "playwright-core",
      "@playwright/test"
    ],
    modeledFor: "1.x"
  },
  types: {
    "chromium.launch().newPage()": [
      "Page"
    ],
    "request.newContext()": [
      "APIRequestContext"
    ]
  },
  sinks: [
    {
      api: "chromium.launch().newPage().goto",
      kind: "url",
      args: [
        0
      ]
    },
    {
      api: "chromium.launch().newContext().newPage().goto",
      kind: "url",
      args: [
        0
      ]
    },
    {
      api: "chromium.launchPersistentContext().newPage().goto",
      kind: "url",
      args: [
        0
      ]
    },
    {
      api: "firefox.launch().newPage().goto",
      kind: "url",
      args: [
        0
      ]
    },
    {
      api: "firefox.launch().newContext().newPage().goto",
      kind: "url",
      args: [
        0
      ]
    },
    {
      api: "firefox.launchPersistentContext().newPage().goto",
      kind: "url",
      args: [
        0
      ]
    },
    {
      api: "webkit.launch().newPage().goto",
      kind: "url",
      args: [
        0
      ]
    },
    {
      api: "webkit.launch().newContext().newPage().goto",
      kind: "url",
      args: [
        0
      ]
    },
    {
      api: "webkit.launchPersistentContext().newPage().goto",
      kind: "url",
      args: [
        0
      ]
    },
    {
      api: "request.newContext().get",
      kind: "url",
      args: [
        0
      ]
    },
    {
      api: "request.newContext().post",
      kind: "url",
      args: [
        0
      ]
    },
    {
      api: "request.newContext().put",
      kind: "url",
      args: [
        0
      ]
    },
    {
      api: "request.newContext().patch",
      kind: "url",
      args: [
        0
      ]
    },
    {
      api: "request.newContext().delete",
      kind: "url",
      args: [
        0
      ]
    },
    {
      api: "request.newContext().head",
      kind: "url",
      args: [
        0
      ]
    },
    {
      api: "request.newContext().fetch",
      kind: "url",
      args: [
        0
      ]
    }
  ],
  actions: [
    {
      api: "chromium.launch().newPage().goto",
      kind: "outbound-request"
    },
    {
      api: "chromium.launch().newContext().newPage().goto",
      kind: "outbound-request"
    },
    {
      api: "chromium.launchPersistentContext().newPage().goto",
      kind: "outbound-request"
    },
    {
      api: "firefox.launch().newPage().goto",
      kind: "outbound-request"
    },
    {
      api: "firefox.launch().newContext().newPage().goto",
      kind: "outbound-request"
    },
    {
      api: "firefox.launchPersistentContext().newPage().goto",
      kind: "outbound-request"
    },
    {
      api: "webkit.launch().newPage().goto",
      kind: "outbound-request"
    },
    {
      api: "webkit.launch().newContext().newPage().goto",
      kind: "outbound-request"
    },
    {
      api: "webkit.launchPersistentContext().newPage().goto",
      kind: "outbound-request"
    },
    {
      api: "request.newContext().get",
      kind: "outbound-request"
    },
    {
      api: "request.newContext().post",
      kind: "outbound-request"
    },
    {
      api: "request.newContext().put",
      kind: "outbound-request"
    },
    {
      api: "request.newContext().patch",
      kind: "outbound-request"
    },
    {
      api: "request.newContext().delete",
      kind: "outbound-request"
    },
    {
      api: "request.newContext().head",
      kind: "outbound-request"
    },
    {
      api: "request.newContext().fetch",
      kind: "outbound-request"
    }
  ]
};

/**
 * Playwright (`playwright`, `playwright-core`, `@playwright/test`). `page.goto(url)` navigates a browser to `url`,
 * and `request.newContext()` returns a client whose `get`, `post` and `fetch` send a request to a URL.
 */
export function playwright() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default playwright;
