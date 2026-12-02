import { remove, replace } from "codemod/ast-edit";
import type { SgNode } from "codemod/ast-grep";
import { orpc as orpc1 } from "@codemod-models/orpc-1";
import { addImport, addProperty, empty, insertAt, note, objectArgument, propertyNamed, propertiesOf, removeProperty, unwrap, where, type Migration } from "./syntax.ts";

/** oRPC 1's status for each common code; any other code was 500. */
export const V1_STATUSES: Readonly<Record<string, number>> = {
  BAD_REQUEST: 400, UNAUTHORIZED: 401, FORBIDDEN: 403, NOT_FOUND: 404, METHOD_NOT_SUPPORTED: 405, NOT_ACCEPTABLE: 406,
  TIMEOUT: 408, CONFLICT: 409, PRECONDITION_FAILED: 412, PAYLOAD_TOO_LARGE: 413, UNSUPPORTED_MEDIA_TYPE: 415,
  UNPROCESSABLE_CONTENT: 422, TOO_MANY_REQUESTS: 429, CLIENT_CLOSED_REQUEST: 499, INTERNAL_SERVER_ERROR: 500,
  NOT_IMPLEMENTED: 501, BAD_GATEWAY: 502, SERVICE_UNAVAILABLE: 503, GATEWAY_TIMEOUT: 504,
};
/** oRPC 2's `COMMON_ERROR_STATUSES`; any other code is 400. */
export const V2_STATUSES: Readonly<Record<string, number>> = {
  ...V1_STATUSES, PAYMENT_REQUIRED: 402, GONE: 410, LENGTH_REQUIRED: 411, PRECONDITION_REQUIRED: 428,
};

export interface ErrorStatuses {
  /** Codes whose oRPC 1 status differs from oRPC 2's default, with the oRPC 1 status. */
  statuses: Record<string, number>;
  manual: string[];
}

/** One code's oRPC 1 status where it was defined or thrown (`at` is `file:line`). */
export interface ErrorStatus {
  code: string;
  status: number;
  at: string;
}

/**
 * The status each error code had in oRPC 1 in one file: a `status` given to
 * `new ORPCError(code, { status })` or `.errors({ CODE: { status } })`, else
 * oRPC 1's default. Reports a status that isn't a number literal.
 */
export function readErrorStatuses(root: SgNode): { found: ErrorStatus[]; manual: string[] } {
  const model = orpc1({ checkVersion: false });
  const found: ErrorStatus[] = [];
  const manual: string[] = [];
  const record = (code: string | null, options: SgNode | null, at: SgNode) => {
    if (!code) return;
    const given = propertyNamed(options, "status")?.value;
    if (given && given.kind() !== "number") {
      manual.push(note(given, `the status of ${code} isn't a number literal; add ${code} to errorStatuses by hand`));
      return;
    }
    found.push({ code, status: given ? Number(given.text()) : (V1_STATUSES[code] ?? 500), at: where(at) });
  };
  for (const d of model.findErrorDefinitions(root)) record(d.code, d.valueNode, d.node);
  for (const e of model.findErrors(root)) if (e.kind !== "defined") record(e.code, e.optionsNode, e.node);
  return { found, manual };
}

/**
 * The statuses oRPC 2's handlers need told, from `readErrorStatuses` over
 * every file: only codes whose oRPC 1 status differs from oRPC 2's default.
 * oRPC 2 maps a code to one status for the whole handler, so a code with two
 * statuses is reported and keeps the first.
 */
export function mergeErrorStatuses(found: readonly ErrorStatus[]): ErrorStatuses {
  const seen = new Map<string, ErrorStatus>();
  const manual: string[] = [];
  for (const entry of found) {
    const before = seen.get(entry.code);
    if (!before) seen.set(entry.code, entry);
    else if (before.status !== entry.status) {
      manual.push(`${entry.at}: ${entry.code} has status ${entry.status} here and ${before.status} at ${before.at}; oRPC 2 gives a code one status, so ${before.status} was kept`);
    }
  }
  const statuses: Record<string, number> = {};
  for (const [code, { status }] of [...seen].sort(([a], [b]) => a.localeCompare(b))) {
    if (status !== (V2_STATUSES[code] ?? 400)) statuses[code] = status;
  }
  return { statuses, manual };
}

/** `readErrorStatuses` and `mergeErrorStatuses` over files read in one step. */
export function collectErrorStatuses(roots: readonly SgNode[]): ErrorStatuses {
  const read = roots.map(readErrorStatuses);
  const merged = mergeErrorStatuses(read.flatMap((r) => r.found));
  return { statuses: merged.statuses, manual: [...read.flatMap((r) => r.manual), ...merged.manual] };
}

/**
 * Drops `status` from `new ORPCError(code, { status })` and
 * `.errors({ CODE: { status } })` (oRPC 2 takes statuses from the handler's
 * `errorStatuses`), and reports `defined: true` on a thrown error.
 */
export function stripErrorStatuses(root: SgNode): Migration {
  const out = empty();
  const model = orpc1({ checkVersion: false });
  for (const d of model.findErrorDefinitions(root)) {
    const status = propertyNamed(d.valueNode, "status");
    if (status) out.changes.push(onlyProperty(d.valueNode!) ? replace(unwrap(d.valueNode!), "{}") : removeProperty(status));
  }
  for (const e of model.findErrors(root)) {
    const status = propertyNamed(e.optionsNode, "status");
    // `new ORPCError(code, { status })` loses its options argument with its only property.
    if (status) out.changes.push(onlyProperty(e.optionsNode!) ? remove(argumentOf(e.optionsNode!)) : removeProperty(status));
    if (e.defined) out.manual.push(note(e.node, "defined: true is gone in oRPC 2; declare the code with .errors({...}) and throw it with errors.CODE()"));
  }
  return out;
}

const onlyProperty = (object: SgNode): boolean => propertiesOf(unwrap(object)).length === 1;

/** The argument an options object is written as (itself, or the parentheses around it). */
function argumentOf(node: SgNode): SgNode {
  let arg = node;
  while (arg.parent()?.kind() === "parenthesized_expression") arg = arg.parent()!;
  return arg;
}

/** `errorStatuses: { ...COMMON_ERROR_STATUSES, CODE: 500 }`, importing the constant next to `node`. */
export function errorStatusesProperty(node: SgNode, statuses: Record<string, number>, from: string): { property: string; migration: Migration } {
  const migration = empty();
  const { name, edit } = addImport(node, { from, name: "COMMON_ERROR_STATUSES" });
  if (edit) migration.changes.push(edit);
  const entries = Object.entries(statuses).map(([code, status]) => `${code}: ${status}`).join(", ");
  return { property: `errorStatuses: { ...${name}, ${entries} }`, migration };
}

/**
 * Gives every RPC and OpenAPI handler in the file the statuses oRPC 1 used
 * (from `collectErrorStatuses`), so responses keep their status codes.
 */
export function addHandlerErrorStatuses(root: SgNode, statuses: Record<string, number>): Migration {
  const out = empty();
  if (!Object.keys(statuses).length) return out;
  const model = orpc1({ checkVersion: false });
  for (const handler of model.findHandlers(root)) {
    const from = handler.module.startsWith("@orpc/openapi") ? "@orpc/openapi" : "@orpc/server";
    const options = objectArgument(handler.node, 1);
    if (options && propertyNamed(options, "errorStatuses")) {
      out.manual.push(note(handler.node, "errorStatuses is already set; add the oRPC 1 statuses to it by hand"));
      continue;
    }
    if (!options && handler.optionsNode) {
      out.manual.push(note(handler.node, `the handler's options aren't an object literal; add errorStatuses for ${Object.keys(statuses).join(", ")} by hand`));
      continue;
    }
    const { property, migration } = errorStatusesProperty(handler.node, statuses, from);
    out.changes.push(...migration.changes);
    if (options) out.changes.push(addProperty(options, property));
    else if (handler.routerNode) out.changes.push(insertAt(handler.routerNode, handler.routerNode.range().end.index, `, { ${property} }`));
  }
  return out;
}

