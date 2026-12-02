// Part of next/headers. Written by the Next.js to TanStack Start codemod.
/**
 * A promise of `value` that can also be read synchronously, as Next.js 15 allowed: libraries written for
 * Next.js 14 (Clerk 5's `new Request(url, { headers: headers() })`) still call these without await.
 */
export function syncable<T extends object>(value: T): Promise<T> & T {
  const promise = Promise.resolve(value);
  return new Proxy(promise, {
    get(target, key) {
      if (key === "then" || key === "catch" || key === "finally") return Reflect.get(target, key).bind(target);
      const member = Reflect.get(value, key);
      return typeof member === "function" ? member.bind(value) : member;
    },
  }) as Promise<T> & T;
}

