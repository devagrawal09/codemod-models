import type { SgNode } from "codemod/ast-grep";

/**
 * For a TypeScript source file, prove that this import call is in an erased
 * type position. The parser can use the same call and member nodes as for a
 * dynamic import. A surrounding cast, call or runtime `typeof` alone says
 * nothing about its value operands.
 */
export function isImportType(call: SgNode): boolean {
  if (call.kind() !== "call_expression" || call.field("function")?.kind() !== "import") return false;
  let node = call;
  for (let parent = node.parent(); parent; parent = node.parent()) {
    switch (parent.kind()) {
      case "member_expression":
        // The import may be qualified by name, but not in a computed key or
        // another expression nested inside the operand.
        if (!parent.field("object")?.equals(node) || parent.field("optional_chain")) return false;
        node = parent;
        break;
      case "type_alias_declaration":
        return parent.field("value")?.equals(node) === true;
      case "as_expression":
      case "satisfies_expression":
        return parent.children().filter(child => child.isNamed() && child.kind() !== "comment")[1]?.equals(node) === true;
      case "type_annotation":
      case "type_arguments":
      case "type_query":
      case "tuple_type":
      case "union_type":
        return true;
      default:
        // In particular, do not climb through argument lists, function
        // bodies, runtime typeof (unary_expression), or error recovery nodes.
        return false;
    }
  }
  return false;
}
