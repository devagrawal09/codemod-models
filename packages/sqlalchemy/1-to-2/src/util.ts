import type { Edit, SgNode } from "codemod/ast-grep";
import { ensureImport } from "codemod/ast-edit";
import { files } from "codemod/files";
import { sqlalchemy as sqlalchemy1 } from "@codemod-models/sqlalchemy-1";

/** The 1.x model, reading files the workflow has already checked are on 1.x. */
export const sa1 = () => sqlalchemy1({ checkVersion: false });

/** What a rewrite gives: the edits to commit, and what it couldn't rewrite, one message each. */
export interface Rewrite {
  edits: Edit[];
  left: string[];
}

export const empty = (): Rewrite => ({ edits: [], left: [] });

const relative = new Map<string, string>();

/** A step's file name relative to the target (names may come absolute). */
export function relativePath(filename: string): string {
  const hit = relative.get(filename);
  if (hit) return hit;
  const parts = filename.replace(/^\/+/, "").split("/");
  let out = parts.join("/");
  for (let i = 0; i < parts.length; i++) {
    const rest = parts.slice(i).join("/");
    let exists = false;
    try {
      exists = files.exists(rest);
    } catch {
      exists = false;
    }
    if (exists) {
      out = rest;
      break;
    }
  }
  relative.set(filename, out);
  return out;
}

/** A message from a model, with the file name it starts with made relative. */
export function relativeMessage(error: unknown): string {
  const text = String(error instanceof Error ? error.message : error);
  return text.replace(/^(\/[^:\s]+)(?=:)/, (path) => relativePath(path));
}

/** `file:line:column` of `node`, for messages. */
export function where(node: SgNode): string {
  const { start } = node.range();
  return `${relativePath(node.getRoot().filename())}:${start.line + 1}:${start.column + 1}`;
}

/** A call's argument nodes as written, keyword arguments and splats included. */
export function argumentNodes(call: SgNode): SgNode[] {
  const list = call.field("arguments");
  if (!list?.is("argument_list")) return list ? [list] : [];
  return list.children().filter((c) => c.isNamed() && !c.is("comment"));
}

/** A keyword argument's value by name, else null. */
export function keyword(call: SgNode, name: string): SgNode | null {
  for (const a of argumentNodes(call)) if (a.is("keyword_argument") && a.field("name")?.text() === name) return a.field("value");
  return null;
}

/** Strip parentheses. */
export function unwrap(node: SgNode): SgNode {
  let n = node;
  while (n.is("parenthesized_expression")) {
    const inner = n.children().find((c) => c.isNamed() && !c.is("comment"));
    if (!inner) break;
    n = inner;
  }
  return n;
}

export function methodName(call: SgNode): string | null {
  const fn = call.field("function");
  return fn?.is("attribute") ? fn.field("attribute")?.text() ?? null : null;
}

export function receiverOf(call: SgNode): SgNode | null {
  const fn = call.field("function");
  return fn?.is("attribute") ? fn.field("object") : null;
}

/** A string literal's text without its quotes and prefix (f-strings included), else null. */
export function literalText(node: SgNode | null): string | null {
  if (!node) return null;
  const n = unwrap(node);
  if (n.is("concatenated_string")) return n.children().filter((c) => c.is("string")).map((c) => literalText(c) ?? "").join("");
  if (!n.is("string")) return null;
  return n.children().filter((c) => c.is("string_content") || c.is("interpolation")).map((c) => c.text()).join("");
}

/**
 * Imports for one file, asked for once each: `ensureImport` gives a second
 * ask for the same name a fresh alias (`text2`), so the first answer is kept.
 */
export function importer(node: SgNode) {
  const names = new Map<string, string>();
  const edits: Edit[] = [];
  const known = sa1().localNameFor;
  return {
    edits,
    name(module: string, name: string): string {
      const key = `${module}:${name}`;
      const hit = names.get(key);
      if (hit) return hit;
      let local = module.startsWith("sqlalchemy") ? known(node, module, name) : null;
      if (!local) {
        const made = ensureImport(node, { from: module, name });
        local = made.name;
        if (made.edit) edits.push(made.edit);
      }
      names.set(key, local);
      return local;
    },
  };
}

/** Holes for a template: `hole(node)` gives `$A0`, `$A1`... and keeps the node under that name. */
export function holes() {
  const values: Record<string, SgNode> = {};
  let n = 0;
  return {
    values,
    hole(node: SgNode): string {
      const key = `H${n++}`;
      values[key] = node;
      return `$${key}`;
    },
  };
}
