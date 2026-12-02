// Write helpers: each returns CommitChange[] and never commits.

import type { SgNode } from "codemod/ast-grep";
import { code, ensureImport, replace } from "codemod/ast-edit";
import type { CommitChange } from "codemod/workflow";

import { apiOf, at, currentModules, isZodModule, MINI_MODULES, namedChildren, strip, unquote } from "./bindings.ts";
import { findErrorCustomizations, findErrorUses } from "./errors.ts";
import { findMethodCalls, findSchemas, type Schema } from "./schemas.ts";
import { propertyKey } from "./values.ts";
import { servesRoot } from "./version.ts";

// ── useRootImport ──────────────────────────────────────────────────────────

const ROOT_OF: Record<string, string> = { "zod/v4": "zod", "zod/v4/mini": "zod/mini", "zod/v4-mini": "zod/mini" };

/**
 * Imports from `zod/v4`, `zod/v4/mini` and `zod/v4-mini` become `zod` and
 * `zod/mini`, which serve the same API on zod 4.x. Covers `import`,
 * `export ... from`, `require()` and `import()`. Throws when the file's
 * package serves Zod 4 only under the subpaths (zod 3.25), where `zod` is
 * still Zod 3.
 */
export function useRootImport(node: SgNode): CommitChange[] {
  const edits: CommitChange[] = [];
  for (const source of moduleStrings(node)) {
    const target = ROOT_OF[unquote(source.text())];
    if (!target) continue;
    if (!servesRoot(currentModules())) {
      throw new Error(`zod: ${at(source)}: this package's zod serves Zod 4 only under zod/v4 (\`zod\` is still Zod 3 there); bump zod to 4 first`);
    }
    const quote = source.text()[0];
    edits.push(replace(source, `${quote}${target}${quote}`));
  }
  return edits;
}

function moduleStrings(node: SgNode): SgNode[] {
  const out: SgNode[] = [];
  for (const statement of node.findAll({ rule: { any: [{ kind: "import_statement" }, { kind: "export_statement" }] } })) {
    const source = statement.field("source");
    if (source?.is("string")) out.push(source);
  }
  for (const call of node.findAll({ rule: { kind: "call_expression" } })) {
    const callee = call.field("function");
    if (!(callee?.is("import") || (callee?.is("identifier") && callee.text() === "require"))) continue;
    const first = namedChildren(call.field("arguments"))[0];
    if (first?.is("string")) out.push(first);
  }
  return out;
}

// ── Deprecated APIs ────────────────────────────────────────────────────────

export interface Deprecation {
  /** The deprecated call, member, key or type. */
  node: SgNode;
  /** What is deprecated: `.strict()`, `.merge()`, `.email()`, `message`, `z.nativeEnum()`... */
  api: string;
  /** What Zod 4 offers instead: `z.strictObject()`, `.extend(X.shape)`, `z.email()`, `error`... */
  replacement: string;
  /** True when `replaceDeprecated` rewrites it. */
  fixable: boolean;
  /** Why it isn't rewritten, when it isn't. */
  reason: string | null;
}

interface Found extends Deprecation {
  edits: CommitChange[];
}

/** String format methods, and the top-level factory that replaces each. */
const FORMATS: Record<string, string> = {
  email: "email", url: "url", emoji: "emoji", uuid: "uuid", guid: "guid", nanoid: "nanoid", cuid: "cuid",
  cuid2: "cuid2", ulid: "ulid", xid: "xid", ksuid: "ksuid", base64: "base64", base64url: "base64url",
  jwt: "jwt", e164: "e164", ipv4: "ipv4", ipv6: "ipv6", cidrv4: "cidrv4", cidrv6: "cidrv6",
  datetime: "iso.datetime", date: "iso.date", time: "iso.time", duration: "iso.duration",
};

const OBJECT_MODES: Record<string, string> = { strict: "strictObject", passthrough: "looseObject", strip: "object" };

/**
 * Every use of an API Zod 4 deprecates under `node`, saying what replaces it
 * and whether `replaceDeprecated` rewrites it: the `message` param,
 * `.strict()`/`.passthrough()`/`.strip()`, `.merge()`, string format
 * methods (`z.string().email()`), `z.nativeEnum()`, a ZodError's
 * `.format()`/`.flatten()`, `z.ZodIssueCode`, `.isOptional()`/`.isNullable()`,
 * `.superRefine()` and `z.promise()`.
 */
export function findDeprecated(node: SgNode): Deprecation[] {
  return found(node).map(({ edits: _edits, ...rest }) => rest);
}

/** The edits that move each fixable deprecated API under `node` to its replacement. */
export function replaceDeprecated(node: SgNode): CommitChange[] {
  return found(node).flatMap((d) => d.edits);
}

function found(node: SgNode): Found[] {
  const out: Found[] = [];
  const keep = (n: SgNode, api: string, replacement: string, edits: CommitChange[] | string) =>
    out.push(typeof edits === "string"
      ? { node: n, api, replacement, fixable: false, reason: edits, edits: [] }
      : { node: n, api, replacement, fixable: true, reason: null, edits });

  messageParams(node, keep);

  for (const call of findMethodCalls(node)) {
    const { name, schema } = call;
    if (schema.mini) continue;
    const direct = isDirect(call.receiverNode, schema);
    const ns = direct ? namespaceOf(schema) : null;

    if (name in OBJECT_MODES && OBJECT_TYPES_WITH_MODES.has(schema.type)) {
      const target = OBJECT_MODES[name];
      const api = `.${name}()`;
      const replacement = name === "strip" ? "z.object() (strips by default)" : `z.${target}()`;
      if (call.argumentNodes.length) keep(call.node, api, replacement, "it takes arguments");
      else if (schema.type !== "object" || !direct || !ns) keep(call.node, api, replacement, "it isn't called directly on a z.object() call");
      else keep(call.node, api, replacement, [replace(call.node, code`${ns}.${target}(${schema.argumentNodes})`)]);
    } else if (name === "merge" && OBJECT_TYPES_WITH_MODES.has(schema.type)) {
      const [other] = call.argumentNodes;
      if (!other || call.argumentNodes.length > 1) keep(call.node, ".merge()", ".extend(X.shape)", "it doesn't take one schema");
      else keep(call.node, ".merge()", ".extend(X.shape)", [replace(call.node, code`${call.receiverNode}.extend(${other}.shape)`)]);
    } else if (name in FORMATS && (schema.type === "string" || schema.type === "coerce.string")) {
      const target = FORMATS[name];
      const api = `.${name}()`;
      const replacement = `z.${target}()`;
      const args = [...schema.argumentNodes, ...call.argumentNodes];
      if (schema.type !== "string") keep(call.node, api, replacement, "Zod 4 has no coercing format factories");
      else if (!direct || !ns) keep(call.node, api, replacement, "it doesn't follow z.string() directly");
      else if (args.length > 1) keep(call.node, api, replacement, "z.string() and the method both take params");
      else keep(call.node, api, replacement, [replace(call.node, code`${ns}.${target}(${args})`)]);
    } else if (name === "isOptional" || name === "isNullable") {
      const value = name === "isOptional" ? "undefined" : "null";
      keep(call.node, `.${name}()`, `.safeParse(${value}).success`, [replace(call.node, code`${call.receiverNode}.safeParse(${value}).success`)]);
    } else if (name === "superRefine") {
      keep(call.node, ".superRefine()", ".check()", "its ctx.addIssue calls need rewriting by hand");
    }
  }

  for (const schema of findSchemas(node)) {
    if (schema.baseNode) continue;
    if (schema.type === "nativeEnum" && schema.calleeNode.is("member_expression")) {
      keep(schema.factoryNode, "z.nativeEnum()", "z.enum()", [replace(schema.calleeNode.field("property")!, "enum")]);
    } else if (schema.type === "nativeEnum") {
      keep(schema.factoryNode, "z.nativeEnum()", "z.enum()", "it is imported by name");
    } else if (schema.type === "promise") {
      keep(schema.factoryNode, "z.promise()", "await the value before parsing it", "it needs the code around it changed");
    }
  }

  for (const use of findErrorUses(node)) {
    if (use.via !== "member" || (use.member !== "format" && use.member !== "flatten")) continue;
    const fn = use.member === "format" ? "formatError" : "flattenError";
    const api = `.${use.member}()`;
    const replacement = `z.${fn}(error)`;
    const member = use.node.is("call_expression") ? use.node.field("function") : use.node;
    if (!use.called) keep(use.node, api, replacement, "it isn't called");
    else if (namedChildren(use.node.field("arguments")).length) keep(use.node, api, replacement, "it takes a mapper");
    else if (member?.children().some((c) => c.is("optional_chain"))) keep(use.node, api, replacement, "it is called through ?.");
    else {
      const { name: ns, edit } = namespaceIn(use.node);
      keep(use.node, api, replacement, [...(edit ? [edit] : []), replace(use.node, code`${ns}.${fn}(${use.errorNode})`)]);
    }
  }

  for (const member of node.findAll({ rule: { kind: "member_expression" } })) {
    const object = member.field("object");
    if (!object?.text().endsWith("ZodIssueCode")) continue;
    if (!isIssueCodeEnum(object)) continue;
    const codeName = member.field("property")?.text() ?? "";
    keep(member, "z.ZodIssueCode", `"${codeName}"`, [replace(member, `"${codeName}"`)]);
  }

  const seen = new Set<string>();
  return out
    .filter((d) => {
      const key = `${d.node.range().start.index}:${d.node.range().end.index}:${d.api}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => a.node.range().start.index - b.node.range().start.index);
}

const OBJECT_TYPES_WITH_MODES = new Set(["object", "strictObject", "looseObject"]);

type Keep = (n: SgNode, api: string, replacement: string, edits: CommitChange[] | string) => void;

/** `message` keys in Zod params objects become `error`. */
function messageParams(node: SgNode, keep: Keep): void {
  for (const object of paramsObjects(node)) {
    const entries = namedChildren(object);
    const keyOf = (e: SgNode) => (e.is("pair") ? propertyKey(e.field("key")) : e.is("shorthand_property_identifier") ? e.text() : null);
    const hasError = entries.some((e) => keyOf(e) === "error");
    for (const entry of entries) {
      if (keyOf(entry) !== "message") continue;
      if (hasError) keep(entry, "message", "error", "the params also set error");
      else if (entry.is("pair")) keep(entry, "message", "error", [replace(entry.field("key")!, "error")]);
      else keep(entry, "message", "error", [replace(entry, `error: ${entry.text()}`)]);
    }
  }
}

/** Params objects (passed to Zod factories, checks and parses) that set `message`. */
function paramsObjects(node: SgNode): SgNode[] {
  const objects: SgNode[] = [];
  const seen = new Set<number>();
  for (const c of findErrorCustomizations(node)) {
    if (c.kind !== "message") continue;
    const object = c.node.parent();
    if (!object || seen.has(object.range().start.index)) continue;
    seen.add(object.range().start.index);
    objects.push(object);
  }
  return objects;
}

/** True when `receiver` is the schema's factory call itself, written `z.<factory>(...)`, with no method between. */
function isDirect(receiver: SgNode, schema: Schema): boolean {
  return schema.baseNode === null && (strip(receiver)?.equals(schema.factoryNode) ?? false) && schema.calleeNode.is("member_expression");
}

/** `z` in `z.object`. */
function namespaceOf(schema: Schema): SgNode | null {
  return schema.calleeNode.is("member_expression") ? schema.calleeNode.field("object") : null;
}

/** The file's name for the Zod namespace (`z`), importing it when there is none. */
function namespaceIn(node: SgNode): { name: string; edit: CommitChange | null } {
  const root = node.getRoot().root();
  for (const statement of root.findAll({ rule: { kind: "import_statement" } })) {
    const source = statement.field("source");
    const specifier = source ? unquote(source.text()) : "";
    if (!isZodModule(specifier) || MINI_MODULES.includes(specifier) || specifier.endsWith("/core")) continue;
    if (statement.text().startsWith("import type")) continue;
    const namespace = statement.find({ rule: { kind: "namespace_import" } });
    if (namespace) return { name: namedChildren(namespace)[0]!.text(), edit: null };
    for (const s of statement.findAll({ rule: { kind: "import_specifier" } })) {
      if (s.field("name")?.text() === "z" && !s.text().startsWith("type ")) return { name: (s.field("alias") ?? s.field("name"))!.text(), edit: null };
    }
    const clause = statement.find({ rule: { kind: "import_clause" } });
    const defaultName = clause ? namedChildren(clause).find((c) => c.is("identifier")) : null;
    if (defaultName) return { name: defaultName.text(), edit: null };
  }
  const from = servesRoot(currentModules()) ? "zod" : "zod/v4";
  const { name, edit } = ensureImport(node, { from, name: "z" });
  return { name, edit };
}

/** `z.ZodIssueCode`, or a bare `ZodIssueCode` imported from Zod. */
function isIssueCodeEnum(object: SgNode): boolean {
  return apiOf(object)?.name === "ZodIssueCode";
}
