import type { SgNode } from "codemod/ast-grep";

/** A `<style jsx>` element. */
export interface StyleBlock {
  line: number;
  /** "none": the compiler leaves it as written (it is not a direct child of a JSX element or fragment). */
  scope: "scoped" | "global" | "none";
  /** A literal, a template with `${}`, or a binding or other expression (`{styles}`). */
  css: "literal" | "interpolated" | "external";
  /** The compiler accepts this tag's child grammar; not a CSS validity check. */
  readable: boolean;
}

/** A tagged template of a `styled-jsx/css` import: css`…`, css.global`…`, css.resolve`…`. */
export interface CssTag {
  line: number;
  kind: "css" | "global" | "resolve";
}

export interface Unknown {
  line: number;
  why: "macro" | "require" | "reexport" | "children";
}

export interface StyledJsxFile {
  blocks: StyleBlock[];
  /** `global` without `jsx`, or spread attributes that could supply compiler options. */
  ambiguousStyles: number[];
  cssTags: CssTag[];
  /** Static imports that need the compiler, even if the tag use is unresolved. */
  cssImports: number[];
  /** Lines calling `createStyleRegistry` or `useStyleRegistry`, which collect rules on the server. */
  registry: number[];
  /** Lines rendering `StyleRegistry`. */
  providers: number[];
  unknown: Unknown[];
  /** The compiler changes this file: it has a block it transforms or imports `styled-jsx/css`. */
  needsCompiler: boolean;
  /** The file has something of styled-jsx's: the app depends on the package. */
  usesStyledJsx: boolean;
}

const QUICK = /styled-jsx|<style\b[^]*?(?:\b(?:jsx|global)\b|\{\s*\.\.\.)/;

/** A cheap test before parsing: false means `readStyledJsx` would find nothing. */
export function mayUseStyledJsx(text: string): boolean {
  return QUICK.test(text);
}

/** The styled-jsx 5 model. `root` is the root node of a file parsed as tsx. */
export function styledJsx() {
  return { mayUseStyledJsx, readStyledJsx };
}

const line = (node: SgNode) => node.range().start.line + 1;
const unquote = (text: string) => text.slice(1, -1);
const isStyledJsx = (module: string) => module === "styled-jsx" || module.startsWith("styled-jsx/");

export function readStyledJsx(root: SgNode): StyledJsxFile {
  const out: StyledJsxFile = { blocks: [], ambiguousStyles: [], cssTags: [], cssImports: [], registry: [], providers: [], unknown: [], needsCompiler: false, usesStyledJsx: false };
  let importsCss = false;
  for (const element of root.findAll({ rule: { any: [{ kind: "jsx_element" }, { kind: "jsx_self_closing_element" }] } })) {
    const opening = element.is("jsx_element") ? element.children().find((c) => c.is("jsx_opening_element")) : element;
    if (opening?.field("name")?.text() !== "style") continue;
    const attributes = opening.children().filter((c) => c.is("jsx_attribute")).map((c) => c.child(0)?.text() ?? "");
    // The compiler looks at the attribute's presence only: jsx={false} is compiled like jsx.
    if (!attributes.includes("jsx")) {
      if (attributes.includes("global") || opening.children().some(c => c.is("jsx_expression")))
        out.ambiguousStyles.push(line(element));
      continue;
    }
    const children = element.is("jsx_element")
      ? element.children().filter((c) => !c.is("jsx_opening_element") && !c.is("jsx_closing_element") && !(c.is("jsx_text") && !c.text().trim()))
      : [];
    // A fragment parses as a jsx_element too.
    const scope = !element.parent()?.is("jsx_element") ? "none" : attributes.includes("global") ? "global" : "scoped";
    const inner = children.length === 1 && children[0]!.is("jsx_expression")
      ? children[0]!.children().find((c) => c.isNamed() && !c.is("comment"))
      : undefined;
    const literal = inner?.is("string") || (inner?.is("template_string") && !inner.find({ rule: { kind: "template_substitution" } }));
    const css = literal ? "literal" : inner?.is("template_string") ? "interpolated" : "external";
    const readable = Boolean(inner && (inner.is("string") || inner.is("template_string") || inner.is("identifier")));
    if (scope !== "none" && !readable) out.unknown.push({ line: line(element), why: "children" });
    out.blocks.push({ line: line(element), scope, css, readable });
  }
  for (const statement of root.findAll({ rule: { any: [{ kind: "import_statement" }, { kind: "export_statement" }] } })) {
    const source = statement.field("source");
    if (!source) continue;
    const module = unquote(source.text());
    if (!isStyledJsx(module) || /^(?:import|export)\s+type\b/.test(statement.text())) continue;
    out.usesStyledJsx = true;
    if (module === "styled-jsx/macro") out.unknown.push({ line: line(statement), why: "macro" });
    if (statement.is("export_statement")) {
      if (module === "styled-jsx/css") out.unknown.push({ line: line(statement), why: "reexport" });
      continue;
    }
    if (module === "styled-jsx/css") {
      importsCss = true;
      out.cssImports.push(line(statement));
      readCssTags(root, statement, out.cssTags);
    }
    if (module === "styled-jsx/css.js" || module === "styled-jsx/macro.js")
      out.unknown.push({ line: line(statement), why: "require" });
    if (module === "styled-jsx") readRegistry(root, statement, out);
  }
  for (const call of root.findAll({ rule: { kind: "call_expression" } })) {
    const fn = call.field("function")?.text();
    if (fn !== "require" && fn !== "import") continue;
    const argument = call.field("arguments")?.children().find((c) => c.is("string"));
    if (!argument || !isStyledJsx(unquote(argument.text()))) continue;
    out.usesStyledJsx = true;
    out.unknown.push({ line: line(call), why: "require" });
  }
  out.needsCompiler = importsCss || out.blocks.some((block) => block.scope !== "none");
  out.usesStyledJsx ||= out.blocks.length > 0;
  return out;
}

/** For diagnostics only: remove fenced Markdown examples while keeping the original line numbers. */
function withoutMarkdownFences(text: string): string {
  let fence: string | undefined;
  return text.split("\n").map(line => {
    const delimiter = /^ {0,3}(`{3,}|~{3,})/.exec(line)?.[1];
    if (fence) {
      if (delimiter?.[0] === fence[0] && delimiter.length >= fence.length &&
          line.trim() === delimiter) fence = undefined;
      return "";
    }
    if (delimiter) {
      fence = delimiter;
      return "";
    }
    return line;
  }).join("\n");
}

/** Likely MDX style sites. These are diagnostics, not a proof of MDX compilation. */
export function mdxStyleSites(raw: string): number[] {
  const text = withoutMarkdownFences(raw);
  const opening = /<style\b((?:"[^"]*"|'[^']*'|\{[^}]*\}|[^"'{}>])*)>/g;
  const tags = [...text.matchAll(opening)].filter(match =>
    /(?:^|\s)(?:jsx|global)(?=\s|[=/]|$)|\{\s*\.\.\./.test(
      match[1]!.replace(/"[^"]*"|'[^']*'/g, '""'),
    ));
  const modules = [...text.matchAll(/^\s*(?:import|export)\s[^"\n']*["']styled-jsx(?:\/(?:css|macro)(?:\.js)?)?["']/gm)];
  return [...new Set([...tags, ...modules].map(match =>
    text.slice(0, match.index + (match[0].match(/^\s*/)?.[0].length ?? 0)).split("\n").length,
  ))].sort((a, b) => a - b);
}

/** Local names an import binds, with the export each one is ("default" and "*" included). */
function importedBindings(statement: SgNode): [local: string, name: string][] {
  const clause = statement.children().find((c) => c.is("import_clause"));
  const found: [string, string][] = [];
  for (const child of clause?.children() ?? []) {
    if (child.is("identifier")) found.push([child.text(), "default"]);
    else if (child.is("namespace_import")) found.push([child.children().find((c) => c.is("identifier"))?.text() ?? "", "*"]);
    else if (child.is("named_imports"))
      for (const specifier of child.children().filter((c) => c.is("import_specifier"))) {
        const name = specifier.field("name")?.text() ?? "";
        found.push([specifier.field("alias")?.text() ?? name, name]);
      }
  }
  return found;
}

function readCssTags(root: SgNode, statement: SgNode, tags: CssTag[]) {
  const bindings = new Map(importedBindings(statement));
  for (const call of root.findAll({ rule: { kind: "call_expression" } })) {
    if (!call.field("arguments")?.is("template_string")) continue;
    const tag = call.field("function");
    if (!tag) continue;
    let name: string | undefined;
    if (tag.is("identifier")) name = bindings.get(tag.text());
    else if (tag.is("member_expression") && bindings.has(tag.field("object")?.text() ?? "")) name = tag.field("property")?.text();
    if (!name) continue;
    tags.push({ line: line(call), kind: name === "global" || name === "resolve" ? name : "css" });
  }
}

function readRegistry(root: SgNode, statement: SgNode, out: StyledJsxFile) {
  const uses = root.findAll({ rule: { any: [{ kind: "call_expression" }, { kind: "jsx_opening_element" }, { kind: "jsx_self_closing_element" }] } });
  for (const [local, name] of importedBindings(statement))
    for (const node of uses) {
      if ((node.field("function") ?? node.field("name"))?.text() !== local) continue;
      if (name === "createStyleRegistry" || name === "useStyleRegistry") out.registry.push(line(node));
      else if (name === "StyleRegistry") out.providers.push(line(node));
    }
}
