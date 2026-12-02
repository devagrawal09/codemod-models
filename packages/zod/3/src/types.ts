import type { SgNode } from "codemod/ast-grep";

import { apiOf, namedChildren } from "./bindings.ts";
import { schemaOf, type Schema } from "./schemas.ts";

export interface InferredType {
  /** The type, `z.infer<typeof User>`. */
  node: SgNode;
  kind: "infer" | "input" | "output";
  /** The type argument, `typeof User`. */
  argumentNode: SgNode | null;
  /** `User` in `typeof User`, or null for anything but a `typeof` of a name. */
  schemaNameNode: SgNode | null;
  /** The schema the name holds, or null. */
  schema: Schema | null;
}

const KINDS: Record<string, InferredType["kind"]> = { infer: "infer", TypeOf: "infer", input: "input", output: "output" };

/** Every `z.infer`/`z.TypeOf`/`z.input`/`z.output` type under `node`. */
export function findInferredTypes(node: SgNode): InferredType[] {
  const out: InferredType[] = [];
  for (const ref of findTypeReferences(node)) {
    const kind = KINDS[ref.name];
    if (!kind) continue;
    const argumentNode = ref.typeArgumentNodes[0] ?? null;
    const query = argumentNode?.is("type_query") ? namedChildren(argumentNode)[0] ?? null : null;
    const schemaNameNode = query?.is("identifier") ? query : null;
    out.push({ node: ref.node, kind, argumentNode, schemaNameNode, schema: schemaNameNode ? schemaOf(schemaNameNode) : null });
  }
  return out;
}

export interface TypeReference {
  /** The type: `z.ZodType<string>` (with its arguments) or `ZodError`. */
  node: SgNode;
  /** The export: `ZodType`, `ZodTypeAny`, `ZodError`, `infer`... */
  name: string;
  /** The name as written, `z.ZodType`. */
  nameNode: SgNode;
  typeArgumentNodes: SgNode[];
}

/** Every type that names a Zod export under `node` (`z.ZodTypeAny`, `ZodError`, `z.infer<...>`). */
export function findTypeReferences(node: SgNode): TypeReference[] {
  const out: TypeReference[] = [];
  const names = node.findAll({ rule: { any: [{ kind: "nested_type_identifier" }, { kind: "type_identifier" }] } });
  for (const nameNode of names) {
    if (nameNode.parent()?.is("nested_type_identifier")) continue;
    const text = nameNode.text();
    const last = text.split(".").pop()!;
    if (!(last.startsWith("Zod") || last in KINDS || nameNode.is("nested_type_identifier"))) continue;
    const api = apiOf(nameNode);
    if (!api || api.name === "*") continue;
    const parent = nameNode.parent();
    const generic = parent?.is("generic_type") && parent.field("name")?.equals(nameNode) ? parent : null;
    const args = generic ? namedChildren(generic.field("type_arguments") ?? generic.children().find((c) => c.is("type_arguments"))) : [];
    out.push({ node: generic ?? nameNode, name: api.name, nameNode, typeArgumentNodes: args });
  }
  return out.sort((a, b) => a.node.range().start.index - b.node.range().start.index);
}
