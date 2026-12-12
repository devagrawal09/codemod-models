import type { Edit, SgNode, SgRoot } from "codemod/ast-grep";

export interface Location {
  path: string;
  start: number;
  end: number;
  line: number;
  column: number;
}
export interface LocatedFact {
  location: Location;
  node: SgNode;
}
export interface UtilityFact {
  raw: string;
  base: string;
  variants: string[];
  important: boolean;
}
export interface ClassFact extends LocatedFact {
  attribute: "class" | "className";
  value: string | null;
  utilities: UtilityFact[];
}
export interface DirectiveFact extends LocatedFact {
  name: string;
  argument: string;
  topLevel: boolean;
}
export interface ThemeTokenFact extends LocatedFact {
  name: string;
  namespace: string;
  value: string | string[] | null;
}
export interface PluginFact extends LocatedFact {
  source: string | null;
  form: "config" | "css";
}
export interface FileFacts {
  path: string;
  classes: ClassFact[];
  directives: DirectiveFact[];
  tokens: ThemeTokenFact[];
  plugins: PluginFact[];
  config: ConfigFact | null;
}

const kids = (n?: SgNode | null): SgNode[] =>
  n?.children().filter((c) => c.isNamed()) ?? [];
const withoutComments = (n?: SgNode | null) =>
  kids(n).filter((c) => c.kind() !== "comment");
function walk(root: SgNode): SgNode[] {
  const queue = [root];
  for (let i = 0; i < queue.length; i++) queue.push(...kids(queue[i]));
  return queue;
}
function attrValue(n?: SgNode): string | null {
  const t = n?.text() ?? "";
  if (!/^(["']).*\1$/s.test(t) || /\\|&(?:#\d+|#x[0-9a-f]+|[a-z]+);/i.test(t))
    return null;
  return t.slice(1, -1);
}
function pos(path: string, node: SgNode): LocatedFact {
  const { start, end } = node.range();
  return {
    node,
    location: {
      path,
      start: start.index,
      end: end.index,
      line: start.line + 1,
      column: start.column + 1,
    },
  };
}
export function splitUtility(raw: string): UtilityFact {
  const segments: string[] = [];
  let start = 0,
    depth = 0,
    escape = false;
  for (let i = 0; i < raw.length; i++) {
    const c = raw[i];
    if (escape) {
      escape = false;
      continue;
    }
    if (c === "\\") {
      escape = true;
      continue;
    }
    if (c === "[" || c === "(") depth++;
    else if (c === "]" || c === ")") depth--;
    else if (c === ":" && depth === 0) {
      segments.push(raw.slice(start, i));
      start = i + 1;
    }
  }
  const token = raw.slice(start),
    important = token.startsWith("!") || token.endsWith("!");
  return {
    raw,
    base: token.replace(/^!|!$/g, ""),
    variants: segments,
    important,
  };
}
function classes(root: SgNode, path: string): ClassFact[] {
  return walk(root).flatMap((n) => {
    const ch = kids(n);
    if (n.kind() === "jsx_attribute") {
      const attr = ch[0]?.text();
      if (attr !== "class" && attr !== "className") return [];
      const v = ch[1],
        literal = v?.kind() === "jsx_expression" ? withoutComments(v)[0] : v;
      const value =
        literal?.kind() === "string" && withoutComments(v).length <= 1
          ? attrValue(literal)
          : null;
      return [
        {
          ...pos(path, value === null ? n : literal!),
          attribute: attr,
          value,
          utilities:
            value?.split(/\s+/).filter(Boolean).map(splitUtility) ?? [],
        },
      ];
    }
    if (n.kind() === "attribute" && ch[0]?.text() === "class") {
      const v = ch[1],
        value = v?.kind() === "quoted_attribute_value" ? attrValue(v) : null;
      return [
        {
          ...pos(path, value === null ? n : v),
          attribute: "class" as const,
          value,
          utilities:
            value?.split(/\s+/).filter(Boolean).map(splitUtility) ?? [],
        },
      ];
    }
    return [];
  });
}
function directives(root: SgNode, path: string): DirectiveFact[] {
  if (root.kind() !== "stylesheet") return [];
  const all = walk(root);
  const direct = new Set(kids(root).map((node) => node.range().start.index));
  const found: DirectiveFact[] = all.flatMap((node) => {
    if (node.kind() === "import_statement") {
      const value = kids(node)[0];
      return [
        {
          ...pos(path, node),
          name: "import",
          argument: attrValue(value) ?? value?.text() ?? "",
          topLevel: direct.has(node.range().start.index),
        },
      ];
    }
    if (node.kind() === "ERROR" && direct.has(node.range().start.index)) {
      const children = kids(node);
      return children.flatMap((keyword, i) => {
        const name = keyword.text().slice(1),
          v = children[i + 1];
        if (
          keyword.kind() !== "at_keyword" ||
          !["plugin", "config", "source", "reference"].includes(name) ||
          v?.kind() !== "string_value"
        )
          return [];
        return [
          {
            ...pos(path, keyword),
            name,
            argument: attrValue(v) ?? "",
            topLevel: true,
          },
        ];
      });
    }
    if (node.kind() !== "at_rule" && node.kind() !== "postcss_statement") return [];
    const [keyword, ...rest] = kids(node);
    if (node.kind() === "postcss_statement" && keyword?.text() !== "@apply") return [];
    if (!keyword?.text().startsWith("@")) return [];
    const name = keyword.text().slice(1);
    /**
     * Tailwind-specific at rules with string arguments may be recovered as a
     * subsequent ERROR by the CSS grammar. Read only the immediately adjacent
     * same-line text, never another directive or a selector.
     */
    let arg = rest
      .filter((x) => x.kind() !== "block")
      .map((x) => x.text())
      .join(" ");
    if (!arg && ["plugin", "config", "source", "reference"].includes(name)) {
      const next = node.next();
      if (
        next?.kind() === "ERROR" &&
        next.range().start.line === node.range().end.line
      )
        arg = next.text().trim().replace(/;$/, "");
    }
    return [
      {
        ...pos(path, node),
        name,
        argument: arg,
        topLevel: direct.has(node.range().start.index),
      },
    ];
  });
  return found.sort((a, b) => a.location.start - b.location.start);
}
const key = (n?: SgNode | null): string | null =>
  n?.kind() === "property_identifier" ||
  (n?.kind() === "number" && /^\d+$/.test(n.text()))
    ? n.text().replace(/^\s+|\s+$/g, "")
    : attrValue(n ?? undefined);
const pair = (node: SgNode) => ({
  name: key(node.field("key")),
  value: node.field("value"),
});
function plainPairs(object?: SgNode | null): SgNode[] | null {
  if (object?.kind() !== "object") return null;
  const ps = withoutComments(object);
  const names = ps.map((p) => (p.kind() === "pair" ? pair(p).name : null));
  return names.some((x) => x === null) || new Set(names).size !== names.length
    ? null
    : ps;
}
function literal(n?: SgNode | null): string | string[] | null {
  if (n?.kind() === "string") return attrValue(n);
  if (n?.kind() === "number" && /^\d+(?:\.\d+)?$/.test(n.text()))
    return n.text();
  if (n?.kind() === "array") {
    const items = withoutComments(n).map((x) =>
      x.kind() === "string" ? attrValue(x) : null,
    );
    if (!items.length || items.some((x) => x === null)) return null;
    return items as string[];
  }
  return null;
}

export interface ConfigFact extends LocatedFact {
  format: "esm" | "commonjs" | "dynamic";
  options: string[];
  themeMode: "extend" | "none" | "unsupported";
  complete: boolean;
  dynamicContent: boolean;
}
const configPath = /(?:^|\/)tailwind\.config\.(?:js|cjs|mjs|ts|cts|mts)$/;
function configFacts(root: SgNode, path: string) {
  const matches = withoutComments(root).flatMap<{
    value: SgNode;
    format: "esm" | "commonjs";
  }>((node) => {
    if (
      node.kind() === "export_statement" &&
      node.children().some((c) => c.text() === "default")
    ) {
      const v = node.field("value");
      return v ? [{ value: v, format: "esm" as const }] : [];
    }
    const e = withoutComments(node)[0];
    if (
      node.kind() === "expression_statement" &&
      e?.kind() === "assignment_expression" &&
      e.field("left")?.text() === "module.exports"
    ) {
      const v = e.field("right");
      return v ? [{ value: v, format: "commonjs" as const }] : [];
    }
    return [];
  });
  const chosen = matches.length === 1 ? matches[0] : undefined;
  let configObject = chosen?.value;
  while (
    configObject &&
    [
      "satisfies_expression",
      "as_expression",
      "parenthesized_expression",
    ].includes(configObject.kind())
  )
    configObject = withoutComments(configObject)[0];
  const ps = plainPairs(configObject);
  const pick = (xs: SgNode[] | null, name: string) =>
    xs?.find((x) => pair(x).name === name);
  const theme = pick(ps, "theme"),
    themePairs = plainPairs(theme?.field("value")),
    extend = pick(themePairs, "extend");
  const extendPairs = plainPairs(extend?.field("value"));
  const themeMode: ConfigFact["themeMode"] =
    !theme || themePairs?.length === 0
      ? "none"
      : themePairs?.length === 1 && extendPairs !== null
        ? "extend"
        : "unsupported";
  const plugins: PluginFact[] = [];
  const p = pick(ps, "plugins")?.field("value");
  if (p?.kind() === "array") {
    for (const item of withoutComments(p)) {
      const args = withoutComments(item.field("arguments"));
      plugins.push({
        ...pos(path, item),
        source:
          attrValue(item) ??
          (item.field("function")?.text() === "require"
            ? attrValue(args[0])
            : null),
        form: "config",
      });
    }
  } else if (p) plugins.push({ ...pos(path, p), source: null, form: "config" });
  const tokens: ThemeTokenFact[] = [];
  let nonStatic = false;
  function flatten(
    site: SgNode,
    namespace: string,
    parts: string[],
    depth: number,
  ) {
    const { name, value } = pair(site);
    if (!name || name === "__proto__" || depth > 8) {
      nonStatic = true;
      return;
    }
    const names = name === "DEFAULT" && parts.length ? parts : [...parts, name];
    if (value?.kind() === "object") {
      const nested = plainPairs(value);
      if (nested === null) {
        nonStatic = true;
        return;
      }
      for (const e of nested) flatten(e, namespace, names, depth + 1);
    } else {
      const val = literal(value);
      if (val === null) nonStatic = true;
      tokens.push({
        ...pos(path, site),
        name: names.join("-"),
        namespace,
        value: val,
      });
    }
  }
  for (const group of extendPairs ?? []) {
    const { name, value } = pair(group);
    const entries = plainPairs(value);
    if (!name || entries === null) {
      nonStatic = true;
      continue;
    }
    for (const e of entries) flatten(e, name, [], 0);
  }
  const optionNames = ps?.map((x) => pair(x).name!) ?? [];
  const content = pick(ps, "content")?.field("value");
  const cfg: ConfigFact = {
    ...pos(path, configObject ?? root),
    format: chosen?.format ?? "dynamic",
    options: optionNames,
    themeMode,
    complete:
      ps !== null &&
      !nonStatic &&
      !walk(root).some((x) => x.kind() === "ERROR"),
    dynamicContent:
      !!content &&
      (content.kind() !== "array" ||
        withoutComments(content).some(
          (x) => x.kind() !== "string" || attrValue(x) === null,
        )),
  };
  return { config: cfg, tokens, plugins };
}
export function readFile(
  root: SgRoot,
  path = root.relativeFilename(),
): FileFacts {
  const tree = root.root(),
    css = directives(tree, path);
  const c = configPath.test(path) ? configFacts(tree, path) : undefined;
  return {
    path,
    classes: classes(tree, path),
    directives: css,
    tokens: c?.tokens ?? [],
    plugins: c?.plugins ?? [],
    config: c?.config ?? null,
  };
}
export function editClassValue(fact: ClassFact, value: string): Edit | null {
  if (fact.value === null || value === fact.value || /['"\\<>]/.test(value))
    return null;
  const q = fact.node.text()[0];
  return fact.node.replace(q + value + q);
}
export function editDirective(fact: DirectiveFact, text: string): Edit {
  return fact.node.replace(text);
}
