import { replace } from "codemod/ast-edit";
import type { SgNode } from "codemod/ast-grep";
import { orpc as orpc1 } from "@codemod-models/orpc-1";
import {
  addProperty, addPropertyBefore, argumentsOf, empty, note, objectArgument, propertyNamed, renameKey, unwrap,
  type Migration, type Property,
} from "./syntax.ts";

const ABSOLUTE = /^(https?:\/\/[^/]+)(\/.*)?$/;

/** A link's `url` split into oRPC 2's `origin` and `url`, as code; null when it can't be read. */
function splitUrl(value: SgNode): { origin: string; url: string } | null {
  const node = unwrap(value);
  if (node.kind() === "string") {
    const quote = node.text()[0];
    const match = ABSOLUTE.exec(node.text().slice(1, -1));
    if (!match) return null;
    return { origin: `${quote}${match[1]}${quote}`, url: `${quote}${match[2] ?? "/"}${quote}` };
  }
  if (node.kind() === "template_string") {
    const parts = node.children().filter((c) => c.kind() !== "`");
    const [first, ...rest] = parts;
    if (first?.kind() !== "template_substitution" || rest.some((p) => p.kind() === "template_substitution")) return null;
    const path = rest.map((p) => p.text()).join("");
    if (!path.startsWith("/")) return null;
    const expr = first.children().find((c) => c.isNamed());
    return expr ? { origin: expr.text(), url: JSON.stringify(path).replaceAll('"', "'") } : null;
  }
  if (node.kind() === "binary_expression" && node.field("operator")?.text() === "+") {
    const right = node.field("right");
    const left = node.field("left");
    const path = right?.kind() === "string" ? right.text().slice(1, -1) : null;
    if (!left || !path?.startsWith("/")) return null;
    return { origin: left.text(), url: right!.text() };
  }
  return null;
}

/**
 * Moves fetch links (`RPCLink`, `OpenAPILink`) to oRPC 2's options: an
 * absolute `url` splits into `origin` and a path `url`
 * (`url: \`${base}/rpc\`` → `origin: base, url: '/rpc'`), and
 * `clientInterceptors` → `transportInterceptors`. Reports a `url` it can't
 * split and a custom `fetch`, which takes `(url, init, options, path)` in oRPC 2.
 */
export function migrateLinks(root: SgNode): Migration {
  const out = empty();
  const model = orpc1({ checkVersion: false });
  for (const link of model.findLinks(root)) {
    if (!/\/fetch$/.test(link.module)) continue;
    const options = link.optionsNode?.kind() === "object" ? link.optionsNode : null;
    if (!options) {
      if (link.optionsNode) out.manual.push(note(link.node, "the link's options aren't an object literal; split url into origin and url by hand"));
      continue;
    }
    const url = propertyNamed(options, "url");
    if (url && !propertyNamed(options, "origin")) {
      const value = url.node.kind() === "pair" ? url.value : null;
      const split = value ? splitUrl(value) : null;
      const relative = value && unwrap(value).kind() === "string" && unwrap(value).text().slice(1).startsWith("/");
      if (split) {
        out.changes.push(addPropertyBefore(url.node, `origin: ${split.origin}`), replace(value!, split.url));
      } else if (!relative) {
        out.manual.push(note(url.node, "oRPC 2 links take an origin and a path url; split this url by hand"));
      }
    }
    const interceptors = propertyNamed(options, "clientInterceptors");
    if (interceptors) out.changes.push(renameKey(interceptors, "transportInterceptors"));
    const fetch = propertyNamed(options, "fetch");
    if (fetch) out.manual.push(note(fetch.node, "a link's fetch gets (url, init, options, path) in oRPC 2, not (request, init, options, path, input)"));
  }
  return out;
}

/** `exclude: f` → `filter: (o) => !f(o)` (or the negated body of an arrow). */
function invertExclude(exclude: Property): string {
  if (exclude.node.kind() !== "pair") return `filter: (options) => !${exclude.key}(options)`;
  const value = unwrap(exclude.value);
  if (value.kind() === "true" || value.kind() === "false") return `filter: ${value.kind() === "true" ? "false" : "true"}`;
  if (value.kind() === "arrow_function") {
    const params = value.field("parameters") ?? value.field("parameter");
    const body = value.field("body");
    if (params && body && body.kind() !== "statement_block") return `filter: ${params.text()} => !(${body.text()})`;
  }
  return `filter: (options) => !(${value.text()})(options)`;
}

/**
 * Moves plugin options oRPC 2 changed, keeping oRPC 1's behavior:
 *
 * - `BatchLinkPlugin` and `DedupeRequestsPlugin`: `exclude` → a negated `filter`;
 *   batches keep `mode: 'streaming'` (oRPC 2 defaults to buffered)
 * - `ClientRetryPlugin`: `default: { shouldRetry: true }` (oRPC 2 retries only
 *   retryable errors by default)
 * - `CORSPlugin`: `origin: (origin) => origin` (oRPC 1 echoed every origin,
 *   oRPC 2 defaults to `*`), reported so the allowed origins get narrowed
 */
export function migratePlugins(root: SgNode): Migration {
  const out = empty();
  const model = orpc1({ checkVersion: false });
  for (const plugin of model.findPlugins(root)) {
    const options = objectArgument(plugin.node, 0);
    const opaque = !options && argumentsOf(plugin.node).length > 0;
    switch (plugin.api) {
      case "BatchLinkPlugin":
      case "DedupeRequestsPlugin": {
        if (!options) {
          if (opaque) out.manual.push(note(plugin.node, `${plugin.api}'s options aren't an object literal; rename exclude to a negated filter${plugin.api === "BatchLinkPlugin" ? " and set mode: 'streaming'" : ""} by hand`));
          break;
        }
        const exclude = propertyNamed(options, "exclude");
        if (exclude && propertyNamed(options, "filter")) out.manual.push(note(exclude.node, "both exclude and filter are set; merge them into filter"));
        else if (exclude) out.changes.push(replace(exclude.node, invertExclude(exclude)));
        if (plugin.api === "BatchLinkPlugin" && !propertyNamed(options, "mode")) out.changes.push(addProperty(options, "mode: 'streaming'"));
        break;
      }
      case "ClientRetryPlugin": {
        if (opaque) {
          out.manual.push(note(plugin.node, "ClientRetryPlugin's options aren't an object literal; set default: { shouldRetry: true } to keep oRPC 1's retries"));
          break;
        }
        const defaults = options ? propertyNamed(options, "default") : null;
        const object = defaults?.node.kind() === "pair" ? unwrap(defaults.value) : null;
        if (defaults && object?.kind() !== "object") out.manual.push(note(defaults.node, "set shouldRetry: true in this default to keep oRPC 1's retries"));
        else if (object && !propertyNamed(object, "shouldRetry")) out.changes.push(addProperty(object, "shouldRetry: true"));
        else if (!defaults && options) out.changes.push(addProperty(options, "default: { shouldRetry: true }"));
        else if (!defaults) out.changes.push(replace(plugin.node.field("arguments") ?? plugin.node, "({ default: { shouldRetry: true } })"));
        break;
      }
      case "CORSPlugin": {
        if (opaque) {
          out.manual.push(note(plugin.node, "CORSPlugin's options aren't an object literal; oRPC 2 defaults origin to '*' where oRPC 1 echoed the request's origin"));
          break;
        }
        if (options && propertyNamed(options, "origin")) break;
        if (options) out.changes.push(addProperty(options, "origin: (origin) => origin"));
        else out.changes.push(replace(plugin.node.field("arguments")!, "({ origin: (origin) => origin })"));
        out.manual.push(note(plugin.node, "kept oRPC 1's CORS default of allowing every origin; list the origins you allow"));
        break;
      }
    }
  }
  return out;
}

const HANDLER_NOTES: Record<string, string> = {
  adapterInterceptors: "adapterInterceptors is gone in oRPC 2; move them to interceptors or routingInterceptors",
  customJsonSerializers: "customJsonSerializers is gone in oRPC 2; pass a serializer instead",
  eventIteratorKeepAliveEnabled: "oRPC 2 sets event stream keep-alive with keepAlive: boolean | { interval, comment }; move this option",
  eventIteratorKeepAliveInterval: "oRPC 2 sets event stream keep-alive with keepAlive: boolean | { interval, comment }; move this option",
  eventIteratorKeepAliveComment: "oRPC 2 sets event stream keep-alive with keepAlive: boolean | { interval, comment }; move this option",
  strictGetMethodPluginEnabled: "strictGetMethodPluginEnabled is gone in oRPC 2; GET needs openapi({ method: 'GET' }) meta",
};

/** Handler options oRPC 2 renamed: `rootInterceptors` → `routingInterceptors`. Reports options it dropped. */
export function migrateHandlers(root: SgNode): Migration {
  const out = empty();
  const model = orpc1({ checkVersion: false });
  for (const handler of model.findHandlers(root)) {
    const options = objectArgument(handler.node, 1);
    if (!options) continue;
    const rootInterceptors = propertyNamed(options, "rootInterceptors");
    if (rootInterceptors) out.changes.push(renameKey(rootInterceptors, "routingInterceptors"));
    for (const [key, message] of Object.entries(HANDLER_NOTES)) {
      const p = propertyNamed(options, key);
      if (p) out.manual.push(note(p.node, message));
    }
  }
  return out;
}

