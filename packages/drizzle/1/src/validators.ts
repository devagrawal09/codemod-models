import type { SgNode } from "codemod/ast-grep";
import { args, findApiCalls, VALIDATOR_MODULES } from "./bindings.ts";

/** A schema made from a table: `createInsertSchema(users)`. */
export interface Validator {
  node: SgNode;
  /** `createSelectSchema`, `createInsertSchema`, `createUpdateSchema` or `createSchemaFactory`. */
  api: string;
  /** The schema library: `zod`, `valibot`, `typebox`, `arktype`, `effect`. */
  library: string;
  /** The entry point it is imported from: `drizzle-orm/zod`. */
  module: string;
  /** The table (or view, or enum) argument; null for `createSchemaFactory`. */
  tableNode: SgNode | null;
  /** The refinements argument, or null. */
  refineNode: SgNode | null;
}

const APIS = ["createSelectSchema", "createInsertSchema", "createUpdateSchema", "createSchemaFactory"];

/** Every validator schema made from a table in `node`'s subtree, through Drizzle's validator entry points. */
export function findValidators(node: SgNode): Validator[] {
  return findApiCalls(node, APIS)
    .filter((c) => c.api.module in VALIDATOR_MODULES)
    .map(({ node: call, api }) => {
      const [first, second] = args(call);
      const factory = api.name === "createSchemaFactory";
      return {
        node: call,
        api: api.name,
        library: VALIDATOR_MODULES[api.module]!,
        module: api.module,
        tableNode: factory ? null : (first ?? null),
        refineNode: factory ? null : (second ?? null),
      };
    });
}
