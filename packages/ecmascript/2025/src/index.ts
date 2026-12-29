import type { LibrarySecurity, SinkKind } from "@codemod-models/security-facts-1";

export { isImportType } from "./import-type.ts";

const EVERY: SinkKind[] = ["sql", "nosql", "command", "path", "url", "html", "code", "redirect"];

const BUILT_INS: LibrarySecurity = {
  library: {
    name: "ecmascript",
    ecosystem: "platform",
    modules: [],
    globals: ["Number", "parseInt", "parseFloat", "BigInt", "Boolean", "String", "JSON", "Object", "Array", "encodeURIComponent", "encodeURI", "decodeURIComponent", "decodeURI", "escape", "unescape", "structuredClone", "eval", "Function", "Symbol", "Math", "Date", "Promise", "Reflect", "Intl", "RegExp", "Map", "Set"],
    modeledFor: "ES2025",
  },
  sanitizers: [
    ...["Number", "parseInt", "parseFloat", "BigInt", "Boolean", "Number.parseInt", "Number.parseFloat", "Math.floor", "Math.round", "Math.trunc", "Math.abs", "Math.min", "Math.max"].map((api) => ({ api, for: EVERY, note: "the result is a number, a bigint or a boolean" })),
    { api: "encodeURIComponent", for: ["url"], note: "the result cannot add a host, a path separator or a query separator; a bare `..` comes back as it is and climbs one URL path segment" },
  ],
  propagators: [
    ...["String", "encodeURIComponent", "JSON.stringify", "JSON.parse", "decodeURIComponent", "decodeURI", "encodeURI", "unescape", "escape", "Object.assign", "Object.values", "Object.entries", "Object.fromEntries", "Array.from", "Array.of", "structuredClone", "Promise.resolve", "Promise.all"].map((api) => ({ api })),
    ...["trim", "trimStart", "trimEnd", "toLowerCase", "toUpperCase", "toLocaleLowerCase", "toLocaleUpperCase", "toString", "valueOf", "slice", "substring", "substr", "concat", "replace", "replaceAll", "split", "join", "normalize", "padStart", "padEnd", "at", "charAt", "repeat", "map", "filter", "flat", "flatMap", "reverse", "sort", "toSorted", "toReversed", "find", "pop", "shift", "then", "catch", "finally", "text", "json", "get", "getAll", "entries", "values"].map((method) => ({ method })),
  ],
  sinks: [
    { api: "eval", kind: "code", args: [0] },
    { api: "Function", kind: "code", args: [0, 1, 2, 3] },
  ],
};

/**
 * The JavaScript language's built-ins: `Number(x)` and its relatives make a value safe for any
 * sink, `String(x)`, `x.trim()` and the other string and array methods carry their input.
 */
export function ecmascript() {
  return {
    /** Sanitizers, propagators and code-evaluation sinks of the language itself. */
    security: (): LibrarySecurity[] => [BUILT_INS],
  };
}

export default ecmascript;
