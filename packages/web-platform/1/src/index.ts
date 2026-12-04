import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const FETCH: LibrarySecurity = {
  library: { name: "web-platform", ecosystem: "platform", modules: [], globals: ["fetch", "URL", "URLSearchParams", "Request", "Headers", "Response", "FormData"], modeledFor: "WHATWG Fetch and URL, living standards" },
  sinks: [
    { api: "fetch", kind: "url", args: [0], note: "the URL, or the Request, is where the request goes" },
    { api: "Request", kind: "url", args: [0], note: "the URL of a Request that is fetched later" },
  ],
  actions: [{ api: "fetch", kind: "outbound-request" }],
  propagators: ["URL", "URL().toString", "URL().href", "URL().searchParams", "URLSearchParams", "URLSearchParams().toString", "URL.parse", "Request", "FormData"].map((api) => ({ api })),
  inert: ["Headers", "Response", "Response.json", "Response.redirect", "URL.canParse"],
};

/**
 * The web platform's shared APIs. `fetch(url)` sends a request wherever `url` points;
 * `new URL(x)` carries `x`.
 */
export function webPlatform() {
  return {
    /** `fetch`, `Request`, `URL` and `URLSearchParams`. */
    fetch: (): LibrarySecurity => FETCH,
    /** Every group. */
    security: (): LibrarySecurity[] => [FETCH],
  };
}

export default webPlatform;
