// Use the encoded pathname the router matched, not its already-decoded
// params. A splat's "a%2Fb/c" and "a/b/c" don't have the same boundaries.
export type ParamSegment = readonly [name: string, index: number, rest?: true];

export function pathOfHref(href: string): string {
  const end = href.search(/[?#]/);
  return end < 0 ? href : href.slice(0, end);
}

export function readRouteParams(pathname: string, segments: readonly ParamSegment[], encode = true): Record<string, string | string[]> {
  const parts = pathname.slice(1).split("/");
  if (parts.at(-1) === "") parts.pop();
  const value = (part: string) => {
    const decoded = decodeURIComponent(part);
    return encode ? encodeURIComponent(decoded) : decoded;
  };
  return Object.fromEntries(segments.flatMap(([key, index, rest]): [string, string | string[]][] => {
    const part = parts[index];
    if (part === undefined) return [];
    return [[key, rest ? parts.slice(index).map(value) : value(part)]];
  }));
}
