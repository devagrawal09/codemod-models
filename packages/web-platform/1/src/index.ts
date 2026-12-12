import type { AlgorithmRule, CryptoOp, LibrarySecurity } from "@codemod-models/security-facts-1";

const FETCH: LibrarySecurity = {
  library: { name: "web-platform", ecosystem: "platform", modules: [], globals: ["fetch", "URL", "URLSearchParams", "Request", "Headers", "Response", "FormData", "WebSocket", "EventSource"], modeledFor: "WHATWG Fetch, URL, WebSockets and Server-Sent Events, living standards" },
  sinks: [
    { api: "fetch", kind: "url", args: [0], note: "the URL, or the Request, is where the request goes" },
    { api: "Request", kind: "url", args: [0], note: "the URL of a Request that is fetched later" },
    { api: "WebSocket", kind: "url", args: [0], note: "the server the socket connects to" },
    { api: "EventSource", kind: "url", args: [0], note: "the URL the event stream is read from" },
  ],
  actions: [{ api: "fetch", kind: "outbound-request" }, { api: "WebSocket", kind: "outbound-request" }, { api: "EventSource", kind: "outbound-request" }],
  propagators: ["URL", "URL().toString", "URL().href", "URL().searchParams", "URLSearchParams", "URLSearchParams().toString", "URL.parse", "Request", "FormData"].map((api) => ({ api })),
  inert: ["Headers", "Response", "Response.json", "Response.redirect", "URL.canParse"],
};

/** The Web Crypto `SubtleCrypto` methods under a prefix (`crypto.subtle` as a global, `subtle` and `webcrypto.subtle` of `node:crypto`). */
export function subtleCrypto(prefix: string): CryptoOp[] {
  const name = (arg: number): AlgorithmRule[] => [{ from: { arg, option: "name" }, names: "webcrypto" }, { from: arg, names: "webcrypto" }];
  const absent = "the algorithm name is not a literal in reach: the key or a value from outside decides";
  return [
    { api: `${prefix}.generateKey`, operation: "keygen", function: "other", algorithm: name(0), curve: { arg: 0, option: "namedCurve" }, keySize: { arg: 0, option: "modulusLength" }, note: absent },
    { api: `${prefix}.importKey`, operation: "key-import", function: "other", algorithm: name(2), curve: { arg: 2, option: "namedCurve" }, note: absent },
    { api: `${prefix}.exportKey`, operation: "key-export", function: "other", algorithm: [{ fromKey: true }], key: 1, note: "key export: the key decides the algorithm" },
    { api: `${prefix}.sign`, operation: "sign", function: "signature", algorithm: [...name(0), { fromKey: true }], key: 1, note: absent },
    { api: `${prefix}.verify`, operation: "verify", function: "signature", algorithm: [...name(0), { fromKey: true }], key: 1, note: absent },
    { api: `${prefix}.encrypt`, operation: "encrypt", algorithm: [...name(0), { fromKey: true }], key: 1, note: absent },
    { api: `${prefix}.decrypt`, operation: "decrypt", algorithm: [...name(0), { fromKey: true }], key: 1, note: absent },
    { api: `${prefix}.deriveKey`, operation: "key-agreement", function: "key_exchange", algorithm: [...name(0), { fromKey: true }], key: 1, note: absent },
    { api: `${prefix}.deriveBits`, operation: "key-agreement", function: "key_exchange", algorithm: [...name(0), { fromKey: true }], key: 1, note: absent },
    { api: `${prefix}.wrapKey`, operation: "encrypt", algorithm: [...name(3), { fromKey: true }], key: 2, note: absent },
    { api: `${prefix}.unwrapKey`, operation: "decrypt", algorithm: name(3), key: 2, note: absent },
    { api: `${prefix}.getPublicKey`, operation: "key-export", function: "other", algorithm: [{ fromKey: true }], key: 0, note: "the private key passed in decides the algorithm" },
    ...["encapsulateBits", "encapsulateKey", "decapsulateBits", "decapsulateKey"].map((m): CryptoOp => ({ api: `${prefix}.${m}`, operation: "kem", function: "key_exchange", algorithm: [...name(0), { fromKey: true }], key: 1, note: absent })),
    { api: `${prefix}.digest`, operation: "other", scope: "symmetric", note: "hash API: outside a public-key inventory" },
  ];
}

const WEB_CRYPTO: LibrarySecurity = {
  library: { name: "WebCrypto", ecosystem: "platform", modules: [], globals: ["crypto"], modeledFor: "W3C Web Cryptography API" },
  crypto: [
    ...subtleCrypto("crypto.subtle"),
    { api: "crypto.getRandomValues", operation: "other", scope: "symmetric", note: "random API" },
    { api: "crypto.randomUUID", operation: "other", scope: "symmetric", note: "random API" },
  ],
};

/**
 * The web platform's shared APIs. `fetch(url)` sends a request wherever `url` points;
 * `new URL(x)` carries `x`.
 */
export function webPlatform() {
  return {
    /** `fetch`, `Request`, `WebSocket`, `EventSource`, `URL` and `URLSearchParams`. */
    fetch: (): LibrarySecurity => FETCH,
    /** Web Crypto: `crypto.subtle` and what fixes the algorithm of each of its methods. */
    webCrypto: (): LibrarySecurity => WEB_CRYPTO,
    /** Every group. */
    security: (): LibrarySecurity[] => [FETCH, WEB_CRYPTO],
  };
}

export default webPlatform;

export {
  declaresName,
  fetchCallAt,
  fetchCalleeText,
  fetchCallText,
  fetchInitText,
  findFetchCalls,
  jsonBodyText,
  objectProperties,
  objectText,
  replaceCalleeWithFetch,
  replaceWithFetch,
  responseBodyText,
  responseOkText,
  responseReads,
  stringValue,
  throwUnlessOkText,
  timeoutSignalText,
  withQueryText,
} from "./fetch.ts";
export type { FetchCall, FetchCallee, FetchParts, ResponseRead } from "./fetch.ts";

export {
  replaceWithUrl, replaceWithUrlBinding, urlBindingText, urlFieldText, urlPathAndSearchText, urlQueryText, urlSearchParamText, urlText,
} from "./url.ts";
export type { UrlField, UrlParts } from "./url.ts";
