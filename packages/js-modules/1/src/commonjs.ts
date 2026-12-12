import { bindable, hasComment, inFunction, is, isIdentifier, isTopLevel, named, optional, programOf, statementOf, stringValue, walk, type Node } from "./ast.ts";
import { isDeclaration, isShadowed, patternNames } from "./scope.ts";
import { hasExtension, specifierKind, type SpecifierKind } from "./specifiers.ts";

/** How a `require()` call's result is used. */
export type RequireForm =
  /** `require("x");` as its own statement. */
  | "side-effect"
  /** `const x = require("x")`. */
  | "binding"
  /** `const { a, b: c } = require("x")`. */
  | "destructured"
  /** `require("x").a`, `require("x")(...)`. */
  | "member"
  /** Anything else: an argument, a property value, a returned value. */
  | "expression";

export interface RequireCall {
  /** The `require(...)` call. */
  node: Node;
  /** Its one argument, or null. */
  argument: Node | null;
  /** The specifier when the argument is a plain string literal, else null. */
  specifier: string | null;
  /** Whether the specifier is a string literal (not a variable, template with substitutions or expression). */
  static: boolean;
  specifierKind: SpecifierKind | null;
  /** Whether a relative specifier ends in an extension (`./a.js`). Null for other kinds. */
  extension: boolean | null;
  /** Whether it loads JSON (`.json` specifier). */
  json: boolean;
  form: RequireForm;
  /** The declaration's `const`, `let` or `var`, for `binding` and `destructured`. */
  declarationKind: string | null;
  /** The bound identifier for `binding`; the pattern for `destructured`. */
  binding: Node | null;
  /** The properties a `destructured` require takes (`{ readFileSync: read }`: imported `readFileSync`, local `read`), or null when the pattern isn't plain (defaults, nested, rest, computed keys). */
  names: { imported: string; local: string }[] | null;
  /** The statement it sits in. */
  statement: Node;
  /** Whether that statement is at the top of the module, not in a function, block or condition. */
  topLevel: boolean;
  /** Whether it is in a function body (it loads when called, not when the module loads). */
  inFunction: boolean;
  /** Whether a top-level statement before it does more than declare, load or say `"use strict"`: moving this load to a hoisted `import` reorders side effects. */
  late: boolean;
  /** Whether `require` here is a local binding, not CommonJS's. */
  shadowed: boolean;
  /** Whether the call holds comments (`require(/* why *\/ "x")`). */
  comments: boolean;
  /** Whether it is `require?.(...)` or similar. */
  optional: boolean;
}

function isRequireCall(node: Node): boolean {
  return node.kind() === "call_expression" && isIdentifier(node.field("function"), "require");
}

/** Whether a top-level statement only declares or loads (no side effect before a later load). */
function quiet(statement: Node): boolean {
  const kind = statement.kind();
  if (["hash_bang_line", "function_declaration", "generator_function_declaration", "class_declaration", "empty_statement", "import_statement"].includes(kind)) return true;
  if (kind === "expression_statement") {
    const expression = named(statement)[0];
    if (!expression) return true;
    if (expression.kind() === "string") return true;
    return isRequireCall(expression);
  }
  if (kind === "lexical_declaration" || kind === "variable_declaration") {
    return named(statement).filter((d) => d.kind() === "variable_declarator").every((d) => {
      const value = d.field("value");
      return !value || isRequireCall(value) || ["string", "number", "true", "false", "null", "arrow_function", "function_expression", "function"].includes(value.kind());
    });
  }
  return false;
}

/** Every `require(...)` call in the file, CommonJS's or a local `require`'s (see `shadowed`). */
export function findRequires(root: Node): RequireCall[] {
  const program = programOf(root);
  const tops = named(program);
  const out: RequireCall[] = [];
  for (const node of walk(program)) {
    if (!isRequireCall(node)) continue;
    const args = node.field("arguments");
    const values = args ? named(args) : [];
    const argument = values.length === 1 ? values[0]! : null;
    const specifier = stringValue(argument);
    const kind = specifier === null ? null : specifierKind(specifier);
    const statement = statementOf(node);
    const parent = node.parent()!;
    let form: RequireForm = "expression";
    let binding: Node | null = null;
    let declarationKind: string | null = null;
    let names: RequireCall["names"] = null;
    if (is(parent, "expression_statement")) form = "side-effect";
    else if (is(parent, "member_expression") || is(parent, "subscript_expression") || (is(parent, "call_expression") && parent.field("function")?.text() === node.text())) form = "member";
    else if (is(parent, "variable_declarator") && parent.field("value")?.text() === node.text()) {
      const name = parent.field("name");
      declarationKind = parent.parent()?.children()[0]?.text() ?? null;
      if (is(name, "identifier")) {
        form = "binding";
        binding = name;
      } else if (is(name, "object_pattern")) {
        form = "destructured";
        binding = name;
        const entries = named(name!);
        const plain = entries.length > 0 && entries.every((e) =>
          e.kind() === "shorthand_property_identifier_pattern" ||
          (e.kind() === "pair_pattern" && is(e.field("key"), "property_identifier") && is(e.field("value"), "identifier")));
        names = plain ? entries.map((e) => e.kind() === "shorthand_property_identifier_pattern"
          ? { imported: e.text(), local: e.text() }
          : { imported: e.field("key")!.text(), local: e.field("value")!.text() }) : null;
      }
    }
    const top = isTopLevel(statement) && !inFunction(node);
    const index = tops.findIndex((t) => t.range().start.index === statement.range().start.index);
    out.push({
      node,
      argument,
      specifier,
      static: specifier !== null,
      specifierKind: kind,
      extension: kind === "relative" ? hasExtension(specifier!) : null,
      json: specifier !== null && /\.json$/i.test(specifier),
      form,
      declarationKind,
      binding,
      names,
      statement,
      topLevel: top,
      inFunction: inFunction(node),
      late: top && index > 0 && tops.slice(0, index).some((t) => !quiet(t)),
      shadowed: isShadowed(node.field("function")!),
      comments: !!args && hasComment(args),
      optional: optional(node),
    });
  }
  return out;
}

/** Uses of `require`'s own members: `require.resolve`, `require.cache`, `require.main`, `require.extensions`. */
export interface RequireMember {
  node: Node;
  member: string;
  /** For `require.resolve(...)`: the call. */
  call: Node | null;
  shadowed: boolean;
}

export function findRequireMembers(root: Node): RequireMember[] {
  return walk(programOf(root))
    .filter((n) => n.kind() === "member_expression" && isIdentifier(n.field("object"), "require"))
    .map((node) => {
      const parent = node.parent()!;
      return {
        node,
        member: node.field("property")?.text() ?? "",
        call: is(parent, "call_expression") && parent.field("function")?.text() === node.text() ? parent : null,
        shadowed: isShadowed(node.field("object")!),
      };
    });
}

/** How a CommonJS export is written. */
export type ExportForm =
  /** `module.exports = value`. */
  | "default"
  /** `exports.name = value`, `module.exports.name = value`. */
  | "named"
  /** `exports[key] = value`. */
  | "computed"
  /** `Object.defineProperty(exports, "name", ...)`. */
  | "define";

export interface ExportAssignment {
  /** The assignment (or `Object.defineProperty` call). */
  node: Node;
  statement: Node;
  form: ExportForm;
  /** `default` for `module.exports =`, the property for named and defined exports; null when computed. */
  name: string | null;
  via: "module.exports" | "exports";
  /** The `module` or `exports` identifier it writes through. */
  object: Node;
  /** The assigned value (null for `define`). */
  value: Node | null;
  /** `=`, or a compound operator (`+=`, `||=`). */
  operator: string;
  /** Whether its statement is a top-level expression statement: `exports.x = 1;`, not `a = exports.x = 1` or in a function. */
  topLevel: boolean;
  /** Whether the same name is assigned more than once in the file. */
  reassigned: boolean;
  /** Whether the name can be an ESM export binding (`export const name`). */
  bindable: boolean;
}

function moduleExports(node: Node | null | undefined): Node | null {
  if (!node || !is(node, "member_expression") || optional(node)) return null;
  return isIdentifier(node.field("object"), "module") && node.field("property")?.text() === "exports" ? node.field("object") : null;
}

/** The `exports`/`module.exports` object a member expression writes through, with its name. */
function exportTarget(lhs: Node): { object: Node; via: ExportAssignment["via"]; form: ExportForm; name: string | null } | null {
  const whole = moduleExports(lhs);
  if (whole) return { object: whole, via: "module.exports", form: "default", name: "default" };
  if (!["member_expression", "subscript_expression"].includes(lhs.kind()) || optional(lhs)) return null;
  const object = lhs.field("object");
  const viaModule = moduleExports(object);
  const base = viaModule ?? (isIdentifier(object, "exports") ? object! : null);
  if (!base) return null;
  const via = viaModule ? "module.exports" : "exports";
  if (lhs.kind() === "member_expression") {
    const property = lhs.field("property");
    if (!is(property, "property_identifier")) return null;
    return { object: base, via, form: "named", name: property!.text() };
  }
  const index = lhs.field("index");
  const literal = stringValue(index);
  return literal !== null ? { object: base, via, form: "named", name: literal } : { object: base, via, form: "computed", name: null };
}

/** Every write to `module.exports` and `exports`. */
export function findExportAssignments(root: Node): ExportAssignment[] {
  const program = programOf(root);
  const out: ExportAssignment[] = [];
  for (const node of walk(program)) {
    const kind = node.kind();
    if (kind === "assignment_expression" || kind === "augmented_assignment_expression") {
      const lhs = node.field("left");
      const target = lhs && exportTarget(lhs);
      if (!target || isShadowed(target.object)) continue;
      const statement = statementOf(node);
      const operator = node.children().find((c) => !c.isNamed())?.text() ?? "=";
      out.push({
        node,
        statement,
        ...target,
        value: node.field("right"),
        operator,
        topLevel: isTopLevel(statement) && is(statement, "expression_statement") && named(statement)[0]?.text() === node.text(),
        reassigned: false,
        bindable: target.form === "default" || (target.name !== null && bindable(target.name) && !["__esModule", "__proto__", "__dirname", "__filename"].includes(target.name)),
      });
    } else if (kind === "call_expression" && node.field("function")?.text().replace(/\s/g, "") === "Object.defineProperty") {
      const args = named(node.field("arguments") ?? node);
      const target = args[0];
      if (!target) continue;
      const via = moduleExports(target) ? "module.exports" : isIdentifier(target, "exports") ? "exports" : null;
      if (!via) continue;
      const object = via === "exports" ? target : moduleExports(target)!;
      if (isShadowed(object)) continue;
      const name = stringValue(args[1]);
      const statement = statementOf(node);
      out.push({
        node, statement, form: "define", name, via, object, value: null, operator: "=",
        topLevel: isTopLevel(statement), reassigned: false, bindable: name !== null && bindable(name),
      });
    }
  }
  const counts = new Map<string, number>();
  const slot = (e: ExportAssignment) => (e.form === "default" ? "<module.exports>" : e.name === null ? null : `.${e.name}`);
  for (const e of out) { const s = slot(e); if (s !== null) counts.set(s, (counts.get(s) ?? 0) + 1); }
  for (const e of out) { const s = slot(e); e.reassigned = s !== null && (counts.get(s) ?? 0) > 1; }
  return out;
}

/** What a reference to one of CommonJS's wrapper bindings (`require`, `module`, `exports`) does. */
export type CommonJsRole =
  | "require-call"
  | "require-member"
  | "require-value"
  | "module-exports"
  | "module-member"
  | "module-value"
  | "exports-write"
  | "exports-read";

export interface CommonJsReference {
  /** The identifier (or shorthand property). */
  node: Node;
  name: "require" | "module" | "exports";
  role: CommonJsRole;
  /** Whether it names a local binding instead. */
  shadowed: boolean;
}

/**
 * Every identifier named `require`, `module` or `exports`, shorthand properties (`{ require }`) included,
 * with what it does. Object keys and member names (`x.require`) aren't references and aren't listed.
 */
export function findCommonJsReferences(root: Node): CommonJsReference[] {
  const program = programOf(root);
  const writes = new Set(findExportAssignments(program).map((e) => e.object.range().start.index));
  const out: CommonJsReference[] = [];
  for (const node of walk(program)) {
    if (!["identifier", "shorthand_property_identifier"].includes(node.kind())) continue;
    const name = node.text();
    if (name !== "require" && name !== "module" && name !== "exports") continue;
    if (isDeclaration(node)) continue;
    const parent = node.parent()!;
    let role: CommonJsRole;
    if (name === "require") {
      role = is(parent, "call_expression") && parent.field("function")?.text() === "require" ? "require-call"
        : is(parent, "member_expression") && parent.field("object")?.text() === "require" ? "require-member" : "require-value";
    } else if (name === "module") {
      const isObject = is(parent, "member_expression") && parent.field("object")?.text() === "module" && parent.field("object")!.range().start.index === node.range().start.index;
      role = isObject ? (parent.field("property")?.text() === "exports" ? "module-exports" : "module-member") : "module-value";
    } else role = writes.has(node.range().start.index) ? "exports-write" : "exports-read";
    out.push({ node, name, role, shadowed: isShadowed(node) });
  }
  return out;
}

/** `__dirname`, `__filename` and `import.meta`'s file members. */
export type FileMetaName = "__dirname" | "__filename" | "import.meta.url" | "import.meta.dirname" | "import.meta.filename" | "import.meta.resolve" | "import.meta";

export interface FileMetaUse {
  node: Node;
  name: FileMetaName;
  /** `read`: its value is used; `write`: it is assigned; `declare`: it is a parameter or a declaration; `other`: anything else (`typeof`, `delete`). */
  access: "read" | "write" | "declare" | "other";
  /** For `__dirname`/`__filename`: whether the name is a local binding where it is used. */
  shadowed: boolean;
}

function access(node: Node): FileMetaUse["access"] {
  const parent = node.parent()!;
  if (!parent) return "other";
  if (isDeclaration(node)) return "declare";
  switch (parent.kind()) {
    case "assignment_expression":
    case "augmented_assignment_expression":
      return parent.field("left")?.range().start.index === node.range().start.index ? "write" : "read";
    case "update_expression":
      return "write";
    case "unary_expression":
      return /^(?:delete|typeof)\b/.test(parent.text()) ? "other" : "read";
    case "variable_declarator":
      return parent.field("value")?.range().start.index === node.range().start.index ? "read" : "declare";
    default:
      return "read";
  }
}

/** Every use of `__dirname`, `__filename` and `import.meta` (with its member when it has one). */
export function findFileMetaUses(root: Node): FileMetaUse[] {
  const out: FileMetaUse[] = [];
  for (const node of walk(programOf(root))) {
    const kind = node.kind();
    if ((kind === "identifier" || kind === "shorthand_property_identifier") && (node.text() === "__dirname" || node.text() === "__filename")) {
      out.push({ node, name: node.text() as FileMetaName, access: access(node), shadowed: isShadowed(node) });
    } else if (kind === "meta_property" && /^import\s*\.\s*meta$/.test(node.text())) {
      const parent = node.parent()!;
      const member = is(parent, "member_expression") && parent.field("object")?.text() === node.text() ? parent.field("property")?.text() : undefined;
      const name = member && ["url", "dirname", "filename", "resolve"].includes(member) ? (`import.meta.${member}` as FileMetaName) : "import.meta";
      const target = name === "import.meta" ? node : parent!;
      out.push({ node: target, name, access: access(target), shadowed: false });
    }
  }
  return out;
}

export { patternNames };
