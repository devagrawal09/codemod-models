import { remove, replace } from "codemod/ast-edit";
import type { SgNode } from "codemod/ast-grep";
import type { CommitChange } from "codemod/workflow";
import { orpc as orpc1 } from "@codemod-models/orpc-1";
import { addImport, empty, localName, note, removeSpecifier, stringValue, type Migration } from "./syntax.ts";

/** Modules that moved in oRPC 2 (old specifier → new). */
export const MODULE_MOVES: Readonly<Record<string, string>> = {
  "@orpc/openapi-client": "@orpc/openapi",
  "@orpc/openapi-client/fetch": "@orpc/openapi/fetch",
  "@orpc/openapi-client/standard": "@orpc/openapi/standard",
  "@orpc/openapi-client/helpers": "@orpc/openapi/helpers",
  "@orpc/react-query": "@orpc/tanstack-query",
  "@orpc/vue-query": "@orpc/tanstack-query",
  "@orpc/solid-query": "@orpc/tanstack-query",
  "@orpc/svelte-query": "@orpc/tanstack-query",
  "@orpc/vue-colada": "@orpc/pinia-colada",
  "@orpc/otel": "@orpc/opentelemetry",
  "@orpc/server/hibernation": "@orpc/hibernation",
  "@orpc/zod/zod4": "@orpc/zod",
};

/** The package a module specifier belongs to (`@orpc/server/fetch` → `@orpc/server`). */
export const packageOf = (module: string): string => module.split("/").slice(0, 2).join("/");

/** An export renamed in oRPC 2. `move` is the module it comes from now, when that changed. */
export interface Rename {
  /** oRPC 1 modules it came from (a package matches its subpaths). */
  modules: readonly string[];
  from: string;
  to: string;
  move?: string;
}

export const RENAMES: readonly Rename[] = [
  ...([
    ["ClientRetryPlugin", "RetryLinkPlugin"],
    ["ClientRetryPluginContext", "RetryLinkPluginContext"],
    ["ClientRetryPluginOptions", "RetryLinkPluginOptions"],
    ["ClientRetryPluginAttemptOptions", "RetryLinkPluginAttemptOptions"],
    ["DedupeRequestsPlugin", "DedupeLinkPlugin"],
    ["DedupeRequestsPluginOptions", "DedupeLinkPluginOptions"],
    ["DedupeRequestsPluginGroup", "DedupeLinkPluginGroup"],
    ["RetryAfterPlugin", "RetryAfterLinkPlugin"],
    ["RetryAfterPluginOptions", "RetryAfterLinkPluginOptions"],
  ] as const).map(([from, to]) => ({ modules: ["@orpc/client/plugins"], from, to })),
  ...([
    ["CORSPlugin", "CORSHandlerPlugin"],
    ["CORSOptions", "CORSHandlerPluginOptions"],
    ["RequestHeadersPlugin", "RequestHeadersHandlerPlugin"],
    ["RequestHeadersPluginContext", "RequestHeadersHandlerPluginContext"],
    ["ResponseHeadersPlugin", "ResponseHeadersHandlerPlugin"],
    ["ResponseHeadersPluginContext", "ResponseHeadersHandlerPluginContext"],
    ["experimental_RethrowHandlerPlugin", "RethrowHandlerPlugin"],
  ] as const).map(([from, to]) => ({ modules: ["@orpc/server/plugins"], from, to })),
  { modules: ["@orpc/server"], from: "BodyLimitPlugin", to: "RequestLimitHandlerPlugin", move: "@orpc/server/plugins" },
  { modules: ["@orpc/server"], from: "BodyLimitPluginOptions", to: "RequestLimitHandlerPluginOptions", move: "@orpc/server/plugins" },
  { modules: ["@orpc/server"], from: "InferRouterCurrentContexts", to: "InferRouterFinalContexts" },
  { modules: ["@orpc/server"], from: "EventPublisher", to: "MemoryPublisher", move: "@orpc/publisher/memory" },
  { modules: ["@orpc/server"], from: "EventPublisherOptions", to: "MemoryPublisherOptions", move: "@orpc/publisher/memory" },
  ...([
    ["ContractRouterClient", "RouterContractClient"],
    ["InferContractRouterInputs", "InferRouterContractInputs"],
    ["InferContractRouterOutputs", "InferRouterContractOutputs"],
    ["InferContractRouterErrorMap", "InferRouterContractErrorMap"],
    ["AnyContractRouter", "RouterContract"],
    ["AnyContractProcedure", "AnyProcedureContract"],
    ["minifyContractRouter", "minifyRouterContract"],
  ] as const).map(([from, to]) => ({ modules: ["@orpc/contract"], from, to })),
  { modules: ["@orpc/client"], from: "InferClientErrorUnion", to: "InferClientError" },
  { modules: ["@orpc/client"], from: "ClientPromiseResult", to: "PromiseWithError" },
  ...(["React", "Vue", "Solid", "Svelte"] as const).map((f) => ({ modules: [`@orpc/${f.toLowerCase()}-query`], from: `createORPC${f}QueryUtils`, to: "createRouterUtils" })),
  { modules: ["@orpc/vue-colada"], from: "createORPCVueColadaUtils", to: "createRouterUtils" },
];

/** Exports with no direct oRPC 2 counterpart: imports of them are left and reported. */
export const REMOVED: Readonly<Record<string, string>> = {
  SimpleCsrfProtectionHandlerPlugin: "has no oRPC 2 counterpart; oRPC 2 guards GET requests with GetMethodCsrfProtectionHandlerPlugin",
  SimpleCsrfProtectionLinkPlugin: "has no oRPC 2 counterpart; drop it with SimpleCsrfProtectionHandlerPlugin",
  StrictGetMethodPlugin: "is gone in oRPC 2; procedures accept GET only with openapi({ method: 'GET' }) meta, and GetMethodCsrfProtectionHandlerPlugin guards them",
  experimental_ZodSmartCoercionPlugin: "is gone in oRPC 2; coerce in the schema instead",
  ClientRetryPluginInvalidEventIteratorRetryResponse: "is gone in oRPC 2",
};

const matches = (module: string, family: string): boolean => module === family || module.startsWith(`${family}/`);
const renameFor = (name: string, module: string): Rename | undefined => RENAMES.find((r) => r.from === name && r.modules.some((m) => matches(module, m)));

/**
 * Moves imports off oRPC 1 modules and exports that oRPC 2 renamed:
 * `@orpc/react-query` → `@orpc/tanstack-query`, `ClientRetryPlugin` →
 * `RetryLinkPlugin` (every reference in the file too), `EventPublisher` →
 * `MemoryPublisher` from `@orpc/publisher/memory`. Reports imports of
 * `@orpc/react`, `@orpc/experimental-*`, the Zod 3 converter in `@orpc/zod`,
 * and exports oRPC 2 dropped.
 */
export function migrateImports(root: SgNode): Migration {
  const out = empty();
  const model = orpc1({ checkVersion: false });
  const uses = model.findApiUses(root);
  const zod3 = root.findAll({ rule: { kind: "import_statement" } }).some((i) => stringValue(i.field("source")) === "@orpc/zod");

  for (const statement of root.findAll({ rule: { kind: "import_statement" } })) {
    const source = statement.field("source");
    const module = stringValue(source);
    if (!source || !module?.startsWith("@orpc/")) continue;
    if (module === "@orpc/react" || module.startsWith("@orpc/react/")) {
      out.manual.push(note(statement, `${module} is @orpc/next in oRPC 2 (server functions there, hooks in @orpc/next/hooks); move this import by hand`));
      continue;
    }
    if (module.startsWith("@orpc/experimental-")) {
      out.manual.push(note(statement, `${module} has no oRPC 2 package of the same name; move this import by hand`));
      continue;
    }
    if (module === "@orpc/zod" && zod3) {
      out.manual.push(note(statement, "@orpc/zod reads Zod 4 schemas in oRPC 2 (it was @orpc/zod/zod4); move the schemas to Zod 4"));
    }

    const specifiers = statement.findAll({ rule: { kind: "import_specifier" } });
    const moved: { specifier: SgNode; rename: Rename }[] = [];
    for (const specifier of specifiers) {
      const name = specifier.field("name")!.text();
      if (REMOVED[name]) out.manual.push(note(specifier, `${name} ${REMOVED[name]}`));
      const rename = renameFor(name, module);
      if (!rename) continue;
      if (rename.move) {
        moved.push({ specifier, rename });
        continue;
      }
      out.changes.push(replace(specifier.field("name")!, rename.to));
      if (!specifier.field("alias")) out.changes.push(...references(uses, localName(specifier), module, rename.to));
    }

    const others = statement.children().some((c) => c.kind() === "import_clause" && c.children().some((d) => d.kind() === "identifier" || d.kind() === "namespace_import"));
    const keepsStatement = moved.length < specifiers.length || others;
    const { start, end } = statement.range();
    const inPlace: string[] = [];
    for (const { specifier, rename } of moved) {
      if (keepsStatement) out.changes.push(removeSpecifier(specifier));
      const { name, edit } = addImport(statement, { from: rename.move!, name: rename.to });
      // A new import lands after this statement; when the statement goes, it takes the statement's place.
      if (edit && !keepsStatement && edit.startPos === edit.endPos && edit.startPos >= start.index && edit.startPos <= end.index) {
        if (!inPlace.includes(edit.insertedText)) inPlace.push(edit.insertedText);
      } else if (edit) out.changes.push(edit);
      out.changes.push(...references(uses, localName(specifier), module, name));
      out.packages.push(packageOf(rename.move!));
    }
    if (!keepsStatement) out.changes.push(inPlace.length ? replace(statement, inPlace.map((t) => (statement.text().endsWith(";") ? t.trim() : t.trim().replace(/;$/, ""))).join("\n")) : remove(statement));
    for (const use of uses) {
      if (use.node.kind() !== "member_expression" || use.module !== module) continue;
      const rename = renameFor(use.api, module);
      if (rename && !rename.move) out.changes.push(replace(use.node.field("property")!, rename.to));
      else if (rename?.move) out.manual.push(note(use.node, `${use.api} moved to ${rename.move} as ${rename.to}; import it from there`));
    }

    const target = MODULE_MOVES[module];
    if (target && keepsStatement) {
      const quote = source.text()[0];
      out.changes.push(replace(source, `${quote}${target}${quote}`));
      out.packages.push(packageOf(target));
    }
  }
  if (uses.some((u) => u.api === "EventPublisher" && u.node.kind() !== "type_identifier")) {
    const first = uses.find((u) => u.api === "EventPublisher")!;
    out.manual.push(note(first.node, "MemoryPublisher.publish() returns a promise in oRPC 2; await each publish"));
  }
  return out;
}

/** The identifiers in the file that name import `local` from `module`, renamed to `to`. */
function references(uses: { node: SgNode; api: string; module: string }[], local: string, module: string, to: string): CommitChange[] {
  if (local === to) return [];
  return uses
    .filter((u) => u.module === module && u.node.kind() !== "member_expression" && u.node.text() === local)
    .map((u) => replace(u.node, to));
}
