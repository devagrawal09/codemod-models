import appConfig from "virtual:next-to-start/config";
import * as proxyModule from "../../proxy";
import { type Pipeline, type Proxy, type ProxyMatcher } from "./next/request";

// proxy.ts exports its function as `proxy` or as the default; middleware.ts as `middleware`.
const { default: defaultProxy, proxy: namedProxy, middleware, config: proxyConfig } = proxyModule as unknown as {
  default?: Proxy;
  proxy?: Proxy;
  middleware?: Proxy;
  config?: { matcher?: ProxyMatcher | ProxyMatcher[] };
};
const proxy = defaultProxy ?? namedProxy ?? middleware;
if (proxy !== undefined && typeof proxy !== "function") throw new TypeError("The migrated proxy must export a request handler");
export const pipeline: Pipeline = { config: appConfig, proxy, matcher: proxyConfig?.matcher };
