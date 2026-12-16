// Written by the Next.js to TanStack Start codemod.
/**
 * A promise of `value` that can also be read synchronously, as Next.js 15 allowed: code written for
 * Next.js 14 reads `params.slug` and calls `headers()` without await (Clerk 5's `new Request(url, { headers: headers() })`).
 */
export function syncable<T extends object>(value: T): Promise<T> & T {
  const promise = Promise.resolve(value);
  return new Proxy(promise, {
    get(target, key) {
      if (key === "then" || key === "catch" || key === "finally") return Reflect.get(target, key).bind(target);
      // React's use() keeps its status on the promise itself.
      if (!(key in value)) return Reflect.get(target, key);
      const member = Reflect.get(value, key);
      return typeof member === "function" ? member.bind(value) : member;
    },
  }) as Promise<T> & T;
}

