import { isDeepStrictEqual } from "node:util";

export function pathMatches(pattern, path) {
  const wanted = pattern.split(".");
  const parts = path.split(".");
  return parts.length >= wanted.length && wanted.every((part, i) => part === "*" || part === parts[i]);
}

/** A pinned pair is a single changed leaf, never a wildcard or subtree. */
export function acceptsDifference(entry, path, expected, actual) {
  if (!Object.hasOwn(entry, "exact")) return pathMatches(entry.at, path);
  return entry.at === path && !isDeepStrictEqual(expected, actual) &&
    isDeepStrictEqual(entry.exact, { expected, actual });
}
