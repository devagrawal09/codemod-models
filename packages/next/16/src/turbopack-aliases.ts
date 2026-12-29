import type { SgNode } from "codemod/ast-grep";
import { propertyName } from "./syntax.ts";

type AliasTarget =
  | { kind: "string" | "list" | "unknown" }
  | { kind: "conditions"; conditions: AliasEntry[] };

interface AliasEntry {
  node: SgNode;
  name: string | null;
  wildcard: boolean;
  target: AliasTarget;
}

const members = (node: SgNode) => node.children().filter(child => child.isNamed() && child.kind() !== "comment");
const nameOf = (member: SgNode) => propertyName(member.field("key") ?? member.field("name") ?? member);

function aliasTarget(node: SgNode | null, depth: number): AliasTarget {
  switch (node?.kind()) {
    case "string":
    case "template_string":
      return { kind: "string" };
    case "array":
      return { kind: "list" };
    case "object":
      if (depth < 2) return { kind: "conditions", conditions: entriesOf(node, depth + 1) };
  }
  return { kind: "unknown" };
}

function entriesOf(object: SgNode, depth: number): AliasEntry[] {
  return members(object).map(node => {
    const name = nameOf(node);
    return { node, name, wildcard: name?.includes("*") ?? false, target: aliasTarget(node.field("value"), depth) };
  });
}

export interface TurbopackAliasFacts {
  /** Last visible `resolveAlias` member, if any. */
  member: SgNode | null;
  /** A computed option or another member could supply or replace `resolveAlias`. */
  unknownOption: boolean;
  /** There are definitely no other options in this literal `turbopack` object. */
  onlyAlias: boolean;
  /** null when the alias table itself is not an object literal. */
  entries: AliasEntry[] | null;
}

/** Source syntax only: Turbopack aliases can match a wildcard and have list or per-condition targets. */
export function turbopackAliasFacts(option: SgNode): TurbopackAliasFacts {
  const value = option.field("value");
  if (value?.kind() !== "object") return { member: null, unknownOption: true, onlyAlias: false, entries: null };
  const properties = members(value);
  const member = [...properties].reverse().find(child => nameOf(child) === "resolveAlias") ?? null;
  const aliases = member?.field("value");
  return {
    member,
    unknownOption: properties.some(child => nameOf(child) === null),
    onlyAlias: member !== null && properties.length === 1,
    entries: aliases?.kind() === "object" ? entriesOf(aliases, 0) : null,
  };
}
