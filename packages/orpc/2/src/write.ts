import { ensureImport, replace } from "codemod/ast-edit";
import type { SgNode } from "codemod/ast-grep";
import type { CommitChange } from "codemod/workflow";
import { lastStep, localSteps, chainOf, type Chain } from "./builders.ts";
import type { ClientCall } from "./clients.ts";
import { insertAt, setProperty } from "./edit.ts";
import type { ErrorDefinition, ThrownError } from "./errors.ts";
import { openapiPluginOf, type Procedure } from "./procedures.ts";
import type { RouterEntry } from "./routers.ts";
import { where } from "./syntax.ts";

const IDENTIFIER = /^[A-Za-z_$][\w$]*$/;

function keyText(name: string): string {
  return IDENTIFIER.test(name) ? name : JSON.stringify(name);
}

/** Renames a router key, keeping its value (`{ find }` becomes `{ lookup: find }`). */
export function renameEntry(entry: RouterEntry, to: string): CommitChange {
  if (entry.node.kind() === "shorthand_property_identifier") return replace(entry.node, `${keyText(to)}: ${entry.key}`);
  const key = entry.keyNode;
  if (key.kind() === "string") return replace(key, JSON.stringify(to).replace(/^"|"$/g, key.text()[0]!));
  return replace(key, keyText(to));
}

/** Renames the path segment at `index` in a client call (`client.planet.find()` → `client.planet.lookup()`). */
export function renameCallSegment(call: ClientCall, index: number, to: string): CommitChange {
  const node = call.keyNodes[index];
  if (!node) throw new Error(`renameProcedure(): ${where(call.node)} has no path segment ${index}`);
  if (!IDENTIFIER.test(to)) throw new Error(`renameProcedure(): '${to}' isn't an identifier, so ${where(call.node)} can't use it as a member name; rename it by hand`);
  return replace(node, to);
}

function chainOrThrow(procedure: Procedure, helper: string): Chain {
  const chain = chainOf(procedure.node);
  if (!chain) throw new Error(`${helper}: ${where(procedure.node)} isn't a builder chain`);
  return chain;
}

/** Inserts `.method(args)` into a procedure's own expression: before its `.handler(...)`, or at the end of a contract procedure. */
function insertStep(procedure: Procedure, chain: Chain, text: string): CommitChange {
  const handler = lastStep(chain, "handler");
  if (handler) {
    const property = handler.node.field("function")!.field("property")!;
    return insertAt(property, property.range().start.index, `${text}.`);
  }
  return insertAt(procedure.node, procedure.node.range().end.index, `.${text}`);
}

/**
 * Sets fields of a procedure's OpenAPI route (`method`, `path`, `summary`,
 * `tags`, …; values are code). Edits the `openapi({...})` (or the route
 * extension's `.route({...})`) written in the procedure's own expression, or
 * adds `.meta(openapi({...}))` before the handler, importing `openapi` from
 * `@orpc/openapi`. One set on a base builder stays, since meta merges.
 */
export function setRoute(procedure: Procedure, fields: Record<string, string>): CommitChange[] {
  const chain = chainOrThrow(procedure, "setRoute()");
  let object: SgNode | null = null;
  for (const step of localSteps(chain, procedure.node)) {
    if (step.method === "route" && step.argNodes[0]?.kind() === "object") object = step.argNodes[0];
    if (step.method !== "meta") continue;
    for (const arg of step.argNodes) {
      const plugin = openapiPluginOf(arg);
      if (plugin?.objectNode) object = plugin.objectNode;
    }
  }
  if (object) return Object.entries(fields).flatMap(([k, v]) => setProperty(object!, k, v));
  const { name, edit } = ensureImport(procedure.node, { from: "@orpc/openapi", name: "openapi" });
  const body = Object.entries(fields).map(([k, v]) => `${keyText(k)}: ${v}`).join(", ");
  const insert = insertStep(procedure, chain, `meta(${name}({ ${body} }))`);
  return edit ? [edit as unknown as CommitChange, insert] : [insert];
}

/** Adds `.use(middleware)` (code) to a procedure's own expression, right before its handler: after every middleware it already has. */
export function addMiddleware(procedure: Procedure, middleware: string): CommitChange[] {
  if (procedure.builder === "contract") throw new Error(`addMiddleware(): ${where(procedure.node)} is a contract procedure; add the middleware where it is implemented`);
  const chain = chainOrThrow(procedure, "addMiddleware()");
  return [insertStep(procedure, chain, `use(${middleware})`)];
}

/** Renames an error code where it is defined (`.errors({ CODE })`) and thrown (`new ORPCError("CODE")`, `errors.CODE()`). */
export function renameErrorCodes(definitions: ErrorDefinition[], thrown: ThrownError[], from: string, to: string): CommitChange[] {
  const changes: CommitChange[] = [];
  for (const d of definitions) {
    if (d.code !== from) continue;
    if (d.node.kind() === "shorthand_property_identifier") {
      throw new Error(`renameErrorCode(): '${from}' at ${where(d.node)} is a shorthand property; write it as '${from}: ${from}' first`);
    }
    changes.push(replace(d.codeNode, d.codeNode.kind() === "string" ? d.codeNode.text()[0] + to + d.codeNode.text()[0] : keyText(to)));
  }
  for (const t of thrown) {
    if (t.code !== from || !t.codeNode) continue;
    if (t.kind === "defined" && !IDENTIFIER.test(to)) throw new Error(`renameErrorCode(): '${to}' isn't an identifier, so ${where(t.node)} can't call errors.${to}()`);
    const quote = t.codeNode.text()[0];
    changes.push(replace(t.codeNode, t.kind === "defined" ? to : `${quote}${to}${quote}`));
  }
  return changes;
}
