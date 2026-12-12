// @codemod-models/next-14-to-15: helpers that rewrite Next.js 14 code into Next.js 15 code.
// Each reads with the Next.js 14 model and writes with the Next.js 15 one,
// which is created with { checkVersion: false } because the app's
// package.json still declares 14 until the migration bumps it.
import type { Edit, SgNode } from "codemod/ast-grep";
import { next as next14 } from "@codemod-models/next-14";
import { next as next15 } from "@codemod-models/next-15";

/**
 * Awaits every request API the file reads synchronously (`cookies().get()`,
 * `params.id`), which Next.js 15 makes asynchronous, and makes the functions
 * around them async. Throws, naming the file and line, for a read it can't
 * await safely: in a client component, or in a function Next.js doesn't call
 * itself. Throws too when the file's app isn't on Next.js 14.
 *
 * ```ts
 * commitChanges(migrateRequestApis(root));
 * ```
 */
export function migrateRequestApis(node: SgNode): Edit[] {
  // The 14 model throws for an app that isn't on 14; what it finds, the 15 model edits.
  next14().findRequestApis(node);
  const model = next15({ checkVersion: false });
  return [...model.promiseRouteProps(node), ...model.awaitRequestApis(node, { unwrapProps: true })];
}
