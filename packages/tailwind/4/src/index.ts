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
  cssReferences: CssReferenceFact[];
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
export interface CssReferenceFact extends LocatedFact {
  variable: string;
}
export interface ConfigFact extends LocatedFact {
  format: "legacy-reference";
  source: string | null;
}
export interface ThemeVariable {
  variable: string;
  value: string;
}
export function readFile(
  root: SgRoot,
  path = root.relativeFilename(),
): FileFacts {
  const tree = root.root(),
    css = directives(tree, path),
    tokens: ThemeTokenFact[] = [];
  for (const d of css.filter((d) => d.name === "theme")) {
    const b = kids(d.node).find((n) => n.kind() === "block");
    for (const n of kids(b)) {
      const first = kids(n)[0],
        key = first?.text();
      if (n.kind() !== "declaration" || !key?.startsWith("--")) continue;
      const value = n
        .text()
        .slice(n.text().indexOf(":") + 1)
        .replace(/;\s*$/, "")
        .trim();
      const match =
        /^--(color|font-weight|font|text|spacing|radius|breakpoint|container|tracking|leading|shadow|drop-shadow|inset-shadow|ease|animate|blur)(?:-(.+))?$/.exec(
          key,
        );
      tokens.push({
        ...pos(path, n),
        name: match?.[2] ?? key.slice(2),
        namespace: match?.[1] ?? "custom",
        value,
      });
    }
  }
  const plugins = css
    .filter((d) => d.name === "plugin")
    .map((d) => ({
      node: d.node,
      location: d.location,
      form: "css" as const,
      source: d.argument.replace(/^['"]|['"]$/g, "") || null,
    }));
  const config = css.find((d) => d.name === "config");
  const cssReferences =
    tree.kind() !== "stylesheet"
      ? []
      : walk(tree).flatMap((n) => {
          if (n.kind() !== "declaration") return [];
          return Array.from(
            n.text().matchAll(/\bvar\(\s*(--[a-zA-Z0-9_-]+)/g),
            (m) => ({ ...pos(path, n), variable: m[1] }),
          );
        });
  return {
    path,
    classes: classes(tree, path),
    directives: css,
    tokens,
    plugins,
    cssReferences,
    config: config
      ? {
          node: config.node,
          location: config.location,
          format: "legacy-reference",
          source: config.argument.replace(/^['"]|['"]$/g, "") || null,
        }
      : null,
  };
}
export function editClassValue(
  node: SgNode,
  original: string,
  next: string,
): Edit | null {
  if (next === original || /['"\\<>]/.test(next)) return null;
  const raw = node.text(),
    q = raw[0];
  if (!["'", '"'].includes(q) || raw !== q + original + q) return null;
  return node.replace(q + next + q);
}
export function formatTheme(variables: readonly ThemeVariable[]): string {
  if (!variables.length) return "";
  const keys = new Set<string>();
  for (const { variable, value } of variables) {
    if (
      !/^--[a-z][a-z0-9-]*$/.test(variable) ||
      keys.has(variable) ||
      !value.trim() ||
      /[;{}<>\n\r\\]|\/\*|!\s*important/i.test(value)
    )
      throw new Error("Invalid or duplicate Tailwind CSS theme variable.");
    keys.add(variable);
  }
  return (
    "@theme {\n" +
    variables.map((x) => "  " + x.variable + ": " + x.value + ";").join("\n") +
    "\n}"
  );
}
export function replaceStylesheet(root: SgRoot, text: string): Edit {
  return root.root().replace(text);
}
export function renderImport(): string {
  return '@import "tailwindcss";';
}
export type ReviewSyntax = "js" | "css" | "html";
function reviewComment(message: string, syntax: ReviewSyntax): string {
  if (/\r|\n|\*\/|-->/.test(message))
    throw new Error("Use a single safe review message.");
  return syntax === "css"
    ? "/* " + message + " */"
    : syntax === "html"
      ? "<!-- " + message + " -->"
      : "// " + message;
}
export function prependReview(
  root: SgRoot,
  message: string,
  syntax: ReviewSyntax = "js",
): Edit | null {
  const source = root.root().text(),
    mark = reviewComment(message, syntax);
  if (source.includes(mark) || source.startsWith("#!")) return null;
  const bom = source.startsWith("\uFEFF") ? 1 : 0;
  const charset =
    syntax === "css"
      ? /^@charset\s+["'][^"']+["'];\r?\n?/.exec(source.slice(bom))
      : null;
  const at = bom + (charset?.[0].length ?? 0);
  return root
    .root()
    .replace(
      source.slice(0, at) +
        mark +
        (source.includes("\r\n") ? "\r\n" : "\n") +
        source.slice(at),
    );
}

export function stagedReview(
  root: SgRoot,
  edits: readonly Edit[],
  message: string,
  syntax: ReviewSyntax = "js",
): Edit | null {
  const tree = root.root();
  if (!edits.length) return prependReview(root, message, syntax);
  const original = tree.text(),
    next = tree.commitEdits([...edits]);
  if (original.includes(message) || original.startsWith("#!"))
    return tree.replace(next);
  const at = next.startsWith("\uFEFF") ? 1 : 0,
    eol = next.includes("\r\n") ? "\r\n" : "\n",
    review = reviewComment(message, syntax);
  return tree.replace(next.slice(0, at) + review + eol + next.slice(at));
}
