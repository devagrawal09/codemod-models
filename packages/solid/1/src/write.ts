import type { Edit, SgNode } from "codemod/ast-grep";
import { code, ensureImport, freshName, insertBefore, replace } from "codemod/ast-edit";
import { type FileChange } from "codemod/files";
import { fail, unquote, usesOf } from "./bindings.ts";
import { moduleFor } from "./modules.ts";
import type { Component } from "./read.ts";

export type Change = Edit | FileChange;

/** Make Solid's `name` available in `node`'s file, under a fresh local name if taken. */
export function ensureSolidImport(node: SgNode, name: string): { name: string; edit: Edit | null } {
  return ensureImport(node, { from: moduleFor(name), name });
}

/**
 * `function Card({ title, size = "md", ...rest })` → `function Card(props)`
 * with `props.title`, defaults through `mergeProps` and the rest through
 * `splitProps`. Destructured props lose reactivity in Solid; this keeps every
 * read live.
 *
 * @throws for nested patterns or computed keys.
 */
export function migrateDestructuredProps(component: Component): Change[] {
  const pattern = component.propsNode;
  if (!pattern?.is("object_pattern")) return [];
  const body = component.node.field("body");
  if (!body) fail(component.node, "a component without a body");
  const propsName = freshName(component.node, "props");
  const changes: Change[] = [];
  const defaults: string[] = [];
  const keys: string[] = [];
  let restName: string | null = null;
  for (const entry of pattern.children().filter((n) => n.isNamed())) {
    let key: string;
    let local: SgNode;
    if (entry.is("shorthand_property_identifier_pattern")) {
      key = entry.text();
      local = entry;
    } else if (entry.is("object_assignment_pattern")) {
      local = entry.field("left")!;
      key = local.text();
      defaults.push(`${key}: ${entry.field("right")!.text()}`);
    } else if (entry.is("pair_pattern")) {
      const keyNode = entry.field("key")!;
      if (keyNode.is("computed_property_name")) fail(keyNode, "a computed prop key needs a hand rewrite");
      key = unquote(keyNode.text());
      let value = entry.field("value")!;
      if (value.is("assignment_pattern")) {
        defaults.push(`${JSON.stringify(key)}: ${value.field("right")!.text()}`);
        value = value.field("left")!;
      }
      if (!value.is("identifier")) fail(value, "a nested props pattern needs a hand rewrite");
      local = value;
    } else if (entry.is("rest_pattern")) {
      restName = entry.children().find((n) => n.is("identifier"))!.text();
      continue;
    } else {
      fail(entry, "an unsupported props pattern");
    }
    keys.push(key);
    const access = /^[A-Za-z_$][\w$]*$/.test(key) ? `${propsName}.${key}` : `${propsName}[${JSON.stringify(key)}]`;
    for (const use of usesOf(local)) {
      const parent = use.parent();
      if (parent?.is("shorthand_property_identifier")) changes.push(use.replace(`${key}: ${access}`));
      else if (use.is("shorthand_property_identifier")) changes.push(use.replace(`${use.text()}: ${access}`));
      else changes.push(use.replace(access));
    }
  }
  const lines: string[] = [];
  let paramName = propsName;
  if (defaults.length) {
    const { name, edit } = ensureSolidImport(component.node, "mergeProps");
    if (edit) changes.push(edit);
    paramName = freshName(component.node, `_${propsName}`);
    lines.push(`const ${propsName} = ${name}({ ${defaults.join(", ")} }, ${paramName});`);
  }
  if (restName) {
    const quoted = keys.map((k) => JSON.stringify(k));
    const { name, edit } = ensureSolidImport(component.node, "splitProps");
    if (edit) changes.push(edit);
    lines.push(`const [, ${restName}] = ${name}(${propsName}, [${quoted.join(", ")}]);`);
  }
  changes.push(pattern.replace(paramName));
  if (lines.length) {
    if (body.is("statement_block")) {
      const first = body.children().find((n) => n.isNamed());
      if (first) changes.push(insertBefore(first, code(lines.join("\n"))));
      else changes.push(body.replace(`{\n${lines.join("\n")}\n}`));
    } else {
      changes.push(replace(body, code(`{\n${lines.join("\n")}\nreturn ${body.text()};\n}`)));
    }
  }
  return changes;
}
