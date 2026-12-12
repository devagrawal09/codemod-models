import type { Edit, SgNode } from "codemod/ast-grep";

export interface UrlParts {
  /** Input expression text. */
  input: string;
  /** Optional base expression text. */
  base?: string;
  /** Constructor reference, e.g. `globalThis.URL` or an imported alias. Defaults to `URL`. */
  constructorRef?: string;
}

/** Build a WHATWG `new URL(input[, base])` expression from parts. */
export function urlText({ input, base, constructorRef = "URL" }: UrlParts): string {
  return `new ${constructorRef}(${input}${base === undefined ? "" : `, ${base}`})`;
}

/** Replace a node with a WHATWG URL expression. */
export function replaceWithUrl(node: SgNode, parts: UrlParts): Edit {
  return node.replace(urlText(parts));
}

export type UrlField = "href" | "origin" | "protocol" | "username" | "password" | "host" | "hostname" |
  "port" | "pathname" | "search" | "hash" | "searchParams";

/** Read a property of a URL receiver. `whenEmpty` supplies expression text for the empty string case. */
export function urlFieldText(receiver: string, field: UrlField, whenEmpty?: string): string {
  const read = `${receiver}.${field}`;
  return whenEmpty === undefined ? read : `(${read} || ${whenEmpty})`;
}

/** Read the query text without its `?`. A bare `?` and no query both produce an empty string. */
export function urlQueryText(receiver: string, whenEmpty?: string): string {
  const read = `${urlFieldText(receiver, "search")}.slice(1)`;
  return whenEmpty === undefined ? read : `(${read} || ${whenEmpty})`;
}

/** Read one decoded parameter by name; absent means `null` by default. Does not preserve repeated values. */
export function urlSearchParamText(receiver: string, key: string, whenMissing?: string): string {
  const read = `${urlFieldText(receiver, "searchParams")}.get(${JSON.stringify(key)})`;
  return whenMissing === undefined ? read : `(${read} ?? ${whenMissing})`;
}

/** Read pathname plus search, evaluating `receiver` once. Pass a fresh parameter name. */
export function urlPathAndSearchText(receiver: string, local: string, whenSearchEmpty?: string): string {
  return `((${local} = ${receiver}) => ${urlFieldText(local, "pathname")} + ${urlFieldText(local, "search", whenSearchEmpty)})()`;
}

/** The named binding of `URL` for a caller-selected module source. `source` includes quotes. */
export function urlBindingText(form: "import" | "destructure" | "member", alias: string, source: string): string {
  if (form === "import") return `import { URL as ${alias} } from ${source};`;
  if (form === "destructure") return `const { URL: ${alias} } = require(${source});`;
  return `const ${alias} = require(${source}).URL;`;
}

/** Replace just the import specifier, destructured property or require declarator, keeping siblings. */
export function replaceWithUrlBinding(
  node: SgNode, form: "import" | "destructure" | "member", alias: string, source: string,
): Edit {
  if (form === "import") return node.replace(`URL as ${alias}`);
  if (form === "destructure") return node.replace(`URL: ${alias}`);
  return node.replace(`${alias} = require(${source}).URL`);
}
