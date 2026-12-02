// Small runtime modules generated into the migrated app under src/start/.

/** React.cache scoped to the incoming request, so a page that runs before its render shares memoized reads with it. */
export const requestCacheModule = `// Per-request memoization with React.cache's contract (same arguments, same result within one request).
// Written by the Next.js to TanStack Start codemod. React.cache only memoizes inside a server component
// render; route server functions also call pages and layouts before rendering them (so redirect() and
// notFound() can answer the request), and both calls must share one cache.
import { getRequest } from "@tanstack/react-start/server";

type Node = { value?: unknown; has?: boolean; primitives?: Map<unknown, Node>; objects?: WeakMap<object, Node> };

const requests = new WeakMap<Request, WeakMap<Function, Node>>();

function currentRequest(): Request | undefined {
  try {
    return getRequest();
  } catch {
    return undefined;
  }
}

function child(node: Node, key: unknown): Node {
  if ((typeof key === "object" && key !== null) || typeof key === "function") {
    node.objects ??= new WeakMap();
    let next = node.objects.get(key as object);
    if (!next) node.objects.set(key as object, (next = {}));
    return next;
  }
  node.primitives ??= new Map();
  let next = node.primitives.get(key);
  if (!next) node.primitives.set(key, (next = {}));
  return next;
}

export function cache<Args extends unknown[], Result>(fn: (...args: Args) => Result): (...args: Args) => Result {
  return (...args: Args): Result => {
    const request = currentRequest();
    if (!request) return fn(...args);
    let fns = requests.get(request);
    if (!fns) requests.set(request, (fns = new WeakMap()));
    let node = fns.get(fn);
    if (!node) fns.set(fn, (node = {}));
    for (const arg of args) node = child(node, arg);
    if (!node.has) {
      node.value = fn(...args);
      node.has = true;
    }
    return node.value as Result;
  };
}
`;

/** Search params kept as strings (and string arrays for repeated keys), like Next.js's searchParams. */
export const searchModule = `// Written by the Next.js to TanStack Start codemod. Next.js gives pages raw string search params;
// TanStack Router JSON-parses them by default (?page=2 becomes a number). These keep them as strings.
export function parseSearch(searchStr: string): Record<string, string | string[]> {
  const out: Record<string, string | string[]> = {};
  const params = new URLSearchParams(searchStr.startsWith("?") ? searchStr.slice(1) : searchStr);
  for (const [key, value] of params) {
    const existing = out[key];
    if (existing === undefined) out[key] = value;
    else out[key] = Array.isArray(existing) ? [...existing, value] : [existing, value];
  }
  return out;
}

export function stringifySearch(search: Record<string, unknown>): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(search)) {
    if (value === undefined || value === null) continue;
    for (const item of Array.isArray(value) ? value : [value]) {
      params.append(key, typeof item === "string" ? item : typeof item === "object" ? JSON.stringify(item) : String(item));
    }
  }
  const text = params.toString();
  return text ? \`?\${text}\` : "";
}
`;
