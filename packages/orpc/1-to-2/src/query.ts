import { replace } from "codemod/ast-edit";
import type { SgNode } from "codemod/ast-grep";
import { orpc as orpc1 } from "@codemod-models/orpc-1";
import { empty, note, propertyNamed, renameKey, stringValue, unwrap, type Migration } from "./syntax.ts";

const METHODS: Readonly<Record<string, string>> = {
  experimental_streamedOptions: "streamedOptions",
  experimental_liveOptions: "liveOptions",
  experimental_streamedKey: "streamedKey",
  experimental_liveKey: "liveKey",
};

/**
 * Moves query utils (TanStack Query, Pinia Colada) to oRPC 2: `path: ['x']`
 * → `prefix: 'x'`, `experimental_streamedOptions` → `streamedOptions` (and
 * the live and key variants), `queryFnOptions` → `fnOptions`. Reports
 * `experimental_defaults` and a multi-segment `path`.
 */
export function migrateQueryUtils(root: SgNode): Migration {
  const out = empty();
  const model = orpc1({ checkVersion: false });
  for (const client of model.findClients(root)) {
    if (!client.utils || client.optionsNode?.kind() !== "object") continue;
    const path = propertyNamed(client.optionsNode, "path");
    if (path?.node.kind() === "pair") {
      const array = unwrap(path.value);
      const items = array.kind() === "array" ? array.children().filter((c) => c.isNamed() && c.kind() !== "comment") : [];
      const only = items.length === 1 && stringValue(items[0]) !== null ? items[0]! : null;
      if (only) out.changes.push(replace(path.node, `prefix: ${only.text()}`));
      else out.manual.push(note(path.node, "oRPC 2 query utils take a string prefix for their keys, not a path; set prefix by hand"));
    }
    const defaults = propertyNamed(client.optionsNode, "experimental_defaults");
    if (defaults) out.manual.push(note(defaults.node, "experimental_defaults is gone in oRPC 2; pass the defaults where each options helper is called"));
  }
  for (const call of model.findClientCalls(root)) {
    const to = call.method ? METHODS[call.method] : undefined;
    if (!to) continue;
    out.changes.push(replace(call.node.field("function")!.field("property")!, to));
    const options = call.argNode ? unwrap(call.argNode) : null;
    const fnOptions = propertyNamed(options, "queryFnOptions");
    if (fnOptions) out.changes.push(renameKey(fnOptions, "fnOptions"));
  }
  return out;
}
