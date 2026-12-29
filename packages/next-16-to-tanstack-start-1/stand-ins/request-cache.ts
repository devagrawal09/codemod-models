// Per-request memoization with React.cache's contract (same arguments, same result within one request).
// Written by the Next.js to TanStack Start codemod. React.cache only memoizes inside a server component
// render; route server functions also call pages and layouts before rendering them (so redirect() and
// notFound() can answer the request), and both calls must share one cache.
import { createIsomorphicFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";

type Node = { value?: unknown; has?: boolean; primitives?: Map<unknown, Node>; objects?: WeakMap<object, Node> };

const requests = new WeakMap<Request, WeakMap<(...args: never[]) => unknown, Node>>();

// No request in the browser (client bundles may import this module), so no memoization there.
const currentRequest = createIsomorphicFn()
  .server((): Request | undefined => {
    try {
      return getRequest();
    } catch {
      return undefined;
    }
  })
  .client((): Request | undefined => undefined);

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
