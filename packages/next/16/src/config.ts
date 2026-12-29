import type { Edit, SgNode } from "codemod/ast-grep";
import { code, remove, replace } from "codemod/ast-edit";
import { dependencies } from "codemod/deps";
import { files } from "codemod/files";
import { dataflow, symbols } from "codemod/semantic";
import { intlPluginProof, type IntlPluginProof } from "@codemod-models/next-intl-4/invocation";
import { dataExpression, type DataKind } from "@codemod-models/ecmascript-2025/data-expression";
import { appOf, supportedNextConfig, type NextOptions } from "./project.ts";
import { literalValue } from "./read.ts";
import { accessedProperty, bindingNodes, fileOf, findExports, identifierName, isFunction, languageOf, localDeclaration, parseFile, propertyName, stringValue, where } from "./syntax.ts";

export interface NextConfig {
  /** The config object literal. */
  node: SgNode;
  file: string;
  /**
   * `"object"`: `export default { ... }`. `"function"`: `(phase) => ({ ... })`,
   * so the object is what the function returns.
   */
  shape: "object" | "function";
  /** Wrappers around the config, outermost first: `["withSentryConfig", "withMDX"]`. */
  wrappers: string[];
}

export interface ConfigOption {
  /** The value. */
  node: SgNode;
  /** The `key: value` pair. */
  pairNode: SgNode;
  /** Dotted path: `images.remotePatterns`. */
  key: string;
  /** The value when it is a literal; undefined otherwise. */
  value: unknown;
}

/** Next 16 defaults to gzip on its production Node server. Never evaluate
 * a config expression or assume that a wrapper leaves this option alone. */
export function nextCompression(member: SgNode | undefined, wrapped: boolean): "default" | "enabled" | "disabled" | "unknown" {
  if (wrapped) return "unknown";
  if (!member) return "default";
  const value = member.field("value");
  if (value?.is("true")) return "enabled";
  if (value?.is("false")) return "disabled";
  return "unknown";
}

/** The value `node` stands for: looks through identifiers bound at the top level, wrappers, `as`/`satisfies`. */
function resolveConfig(node: SgNode | null, root: SgNode, wrappers: string[], depth = 0): { node: SgNode; shape: NextConfig["shape"] } | null {
  let current = node;
  for (let guard = depth; current && guard < 20; guard++) {
    switch (current.kind()) {
      case "object":
        return { node: current, shape: "object" };
      case "identifier": {
        const decl = localDeclaration(root, identifierName(current) ?? current.text());
        current = decl?.valueNode ?? null;
        break;
      }
      case "as_expression":
      case "satisfies_expression":
        current = current.child(0);
        break;
      case "parenthesized_expression":
        current = current.child(1);
        break;
      case "ternary_expression": {
        const branches = [current.field("consequence"), current.field("alternative")].map((branch) => {
          const own: string[] = [];
          return { found: resolveConfig(branch, root, own, guard + 1), wrappers: own };
        });
        const [a, b] = branches;
        if (!a!.found || !b!.found || a!.found.node.range().start.index !== b!.found.node.range().start.index) return null;
        for (const name of [...a!.wrappers, ...b!.wrappers]) if (!wrappers.includes(name)) wrappers.push(name);
        return a!.found;
      }
      case "call_expression": {
        wrappers.push(current.field("function")!.text());
        current = current.field("arguments")?.children().find((c) => c.isNamed()) ?? null;
        break;
      }
      case "arrow_function":
      case "function_expression":
      case "function_declaration": {
        const body = current.field("body");
        const found = resolveConfig(returnedValue(body), root, wrappers, guard + 1);
        return found && { node: found.node, shape: "function" };
      }
      default:
        return null;
    }
  }
  return null;
}

/** Only a single unconditional return can stand in for an unevaluated config function. */
function returnedValue(body: SgNode | null): SgNode | null {
  if (body?.kind() !== "statement_block") return body;
  const returns = body.findAll({ rule: { kind: "return_statement" } }).filter(node =>
    !node.ancestors().slice(0, node.ancestors().findIndex(a => a.id() === body.id()))
      .some(a => isFunction(a) || a.kind() === "method_definition"));
  if (returns.length !== 1 || returns[0]!.parent()?.id() !== body.id()) return null;
  return returns[0]!.children().find(node => node.isNamed() && node.kind() !== "comment") ?? null;
}

/** The config of `node`'s Next.js app, or null when it has no next.config. */
export function configOf(node: SgNode | string, options: NextOptions = {}): NextConfig | null {
  const app = appOf(typeof node === "string" ? node : fileOf(node), options);
  if (!app.configFile) return null;
  const found = readConfig(parseFile(app.configFile).root(), app.configFile);
  if (!found) {
    throw new Error(`${app.configFile}: can't find the config object it exports (expected an object, a wrapper around one, or a function returning one unconditionally)`);
  }
  return found;
}

/** The statically visible object in this config, before any plugins run. */
export function readConfig(root: SgNode, file: string): NextConfig | null {
  const entry = findExports(root).find(entry => entry.name === "default");
  let exported = entry?.node.field("value") ?? entry?.valueNode ?? null;
  for (const child of root.children()) {
    const assignment = child.kind() === "expression_statement" ? child.child(0) : null;
    if (assignment?.kind() === "assignment_expression" && moduleExports(assignment.field("left"))) {
      exported = assignment.field("right");
    }
  }
  const wrappers: string[] = [];
  const found = resolveConfig(exported, root, wrappers);
  return found ? { node: found.node, file, shape: found.shape, wrappers } : null;
}

function moduleExports(node: SgNode | null): boolean {
  return identifierName(node?.field("object")) === "module" && accessedProperty(node) === "exports";
}

function pairs(object: SgNode): SgNode[] {
  return object.children().filter((c) => c.kind() === "pair" || c.kind() === "method_definition" || c.kind() === "shorthand_property_identifier");
}

/** `a/./b/../c` as `a/c`; null when it climbs above the target. */
function normalizePath(path: string): string | null {
  const out: string[] = [];
  for (const part of path.split("/")) {
    if (part === "" || part === ".") continue;
    if (part === "..") {
      if (!out.length) return null;
      out.pop();
    } else out.push(part);
  }
  return out.join("/");
}

/** Every target a package.json `imports` or `exports` map gives `request`, under any condition; null when none matches. */
function mappedTargets(map: unknown, request: string): string[] | null {
  if (!map || typeof map !== "object" || Array.isArray(map)) return null;
  const leaves = (value: unknown): string[] =>
    typeof value === "string" ? [value]
    : Array.isArray(value) ? value.flatMap(leaves)
    : value && typeof value === "object" ? Object.values(value).flatMap(leaves)
    : [];
  const entries = Object.entries(map as Record<string, unknown>);
  const exact = entries.find(([key]) => key === request);
  if (exact) return leaves(exact[1]);
  const pattern = entries
    .filter(([key]) => key.split("*").length === 2 && request.startsWith(key.split("*")[0]!) && request.endsWith(key.split("*")[1]!) &&
      request.length >= key.length - 1)
    .sort(([a], [b]) => b.length - a.length)[0];
  if (!pattern) return null;
  const [prefix, suffix] = pattern[0].split("*") as [string, string];
  const star = request.slice(prefix.length, request.length - suffix.length);
  return leaves(pattern[1]).map(target => target.split("*").join(star));
}

/** The files a bare specifier loads from a package of this repository, under any export condition; null otherwise. */
function packageTargets(specifier: string): string[] | null {
  const match = /^((?:@[^/]+\/)?[^/@][^/]*)(?:\/(.+))?$/.exec(specifier);
  if (!match) return null;
  const pkg = dependencies().package(match[1]!);
  if (!pkg || pkg.name !== match[1]) return null;
  const manifest = JSON.parse(files.read(pkg.manifest)) as { exports?: unknown };
  const request = match[2] ? `./${match[2]}` : ".";
  const exports = manifest.exports;
  const map = exports === undefined ? null
    : typeof exports === "string" || Array.isArray(exports) || (exports && typeof exports === "object" && !Object.keys(exports).some(key => key.startsWith(".")))
      ? { ".": exports } : exports;
  const targets = map ? mappedTargets(map, request) : request === "." ? null : [request];
  return targets && filesIn(pkg.dir, targets);
}

function filesIn(dir: string, targets: string[]): string[] | null {
  const out: string[] = [];
  for (const target of targets) {
    if (!target.startsWith("./")) return null;
    const file = normalizePath(`${dir}/${target}`);
    if (!file || (dir !== "." && !file.startsWith(`${dir}/`)) || !files.exists(file)) return null;
    out.push(file);
  }
  return out.length ? out : null;
}

/**
 * Every file `specifier` can load from `file`: a relative path, a `#` import of its package (every
 * condition's target, since the one Node picks depends on --conditions), or a package of this
 * repository. null when one of them can't be found statically.
 */
function moduleTargets(file: string, specifier: string): string[] | null {
  const dir = file.split("/").slice(0, -1).join("/") || ".";
  if (specifier.startsWith("./") || specifier.startsWith("../")) {
    const target = normalizePath(`${dir}/${specifier}`);
    return target && files.exists(target) ? [target] : null;
  }
  if (!specifier.startsWith("#")) return packageTargets(specifier);
  const pkg = dependencies().packageOf(file, { all: true });
  if (!pkg) return null;
  const targets = mappedTargets((JSON.parse(files.read(pkg.manifest)) as { imports?: unknown }).imports, specifier);
  if (!targets?.length) return null;
  const out: string[] = [];
  for (const target of targets) {
    const found = target.startsWith("./") ? filesIn(pkg.dir, [target]) : packageTargets(target);
    if (!found) return null;
    out.push(...found);
  }
  return out;
}

function readableTargets(file: string, specifier: string): string[] | null {
  try { return moduleTargets(file, specifier); }
  catch { return null; }
}

/** Don't promote a guessed workspace/package resolution (or a URL/symlink) into a proof. */
function proofImport(file: string, request: string, seen: ReadonlySet<string>): boolean {
  if (!/^\.\.?\//.test(request) || /[%?#\\]/.test(request)) return false;
  const targets = readableTargets(file, request);
  return !!targets?.length && targets.every(target => {
    if (seen.has(target) || seen.size >= 20 || !/\.[cm]?[jt]sx?$/.test(target)) return false;
    try {
      const list = files.list as (glob: string, options: { includeIgnored: true }) => string[];
      return list(target, { includeIgnored: true }).includes(target) &&
        configProofProblem(parseFile(target).root(), new Set([...seen, target])) === null;
    } catch { return false; }
  });
}

const readingKeys = new Set<string>();

const named = (node: SgNode) => node.children().filter(child => child.isNamed() && child.kind() !== "comment");
const hasTypeModifier = (node: SgNode) => node.children().some(child => child.kind() === "type");

function erasedDeclaration(node: SgNode): boolean {
  switch (node.kind()) {
    case "type_alias_declaration":
    case "interface_declaration":
      return true;
    case "import_statement":
      return hasTypeModifier(node);
    case "export_statement": {
      const declaration = node.field("declaration");
      return (declaration !== null && erasedDeclaration(declaration)) || hasTypeModifier(node);
    }
    default:
      return false;
  }
}

function strictDirective(node: SgNode): boolean {
  if (node.kind() !== "expression_statement") return false;
  const [value] = named(node);
  return value?.kind() === "string" && (value.text() === '"use strict"' || value.text() === "'use strict'");
}

interface ConfigRequire {
  binding: SgNode;
  imported: SgNode;
  jsonCalls: ReadonlySet<number>;
}

/** The one require shadow ESM config can prove: Node's own require, used only to read JSON data. */
export function configRequire(root: SgNode): ConfigRequire | null {
  if (!root.children().some(node => node.kind() === "export_statement" &&
    node.children().some(part => part.kind() === "default"))) return null;
  const decl = localDeclaration(root, "require");
  const binding = decl?.nameNode;
  const call = decl?.valueNode;
  const stmt = binding?.parent()?.parent();
  if (!binding || stmt?.kind() !== "lexical_declaration" || stmt.child(0)?.kind() !== "const" ||
      stmt.parent()?.kind() !== "program" || call?.kind() !== "call_expression") return null;
  const callee = call.field("function");
  const args = call.field("arguments");
  if (!callee || callee.kind() !== "identifier" || args?.text().replace(/\s/g, "") !== "(import.meta.url)") return null;
  const lang = languageOf(root);
  try {
    const definitions = symbols(lang).definition.get(callee) ?? [];
    const imported = definitions.length === 1 ? definitions[0]!.node : null;
    const spec = imported && [imported, ...imported.ancestors()].find(node => node.kind() === "import_specifier");
    const statement = spec?.ancestors().find(node => node.kind() === "import_statement");
    if (spec?.field("name")?.text() !== "createRequire" || !statement ||
        !["module", "node:module"].includes(stringValue(statement.field("source")) ?? "")) return null;
    const references = symbols(lang).references.get(binding) ?? [];
    const flow = dataflow(lang);
    const jsonCalls = new Set<number>();
    // Match every identifier use, including nested scopes, and check the binding's flow
    // as well. An alias/callback/store of require isn't a read. Requiring code is not pure.
    for (const { node } of [...references, ...(flow.uses.get(binding) ?? [])]) {
      if (node.equals(binding)) continue;
      if (fileOf(node) !== fileOf(root)) return null;
      const invocation = node.kind() === "call_expression" ? node : node.parent();
      if (invocation?.kind() !== "call_expression" ||
          invocation.field("function")?.text() !== "require") return null;
      const argumentsNode = invocation.field("arguments");
      const values = argumentsNode ? named(argumentsNode) : [];
      const request = values.length === 1 ? stringValue(values[0]) : null;
      if (!request || !/^\.\.?(?:\/[\w.@-]+)+\.json$/.test(request)) return null;
      const targets = readableTargets(fileOf(root), request);
      const list = files.list as (glob: string, options: { includeIgnored: true }) => string[];
      // A directory can also have a .json suffix. Node would load code if it
      // resolved that directory's entry point.
      if (!targets?.every(target => list(target, { includeIgnored: true }).includes(target))) return null;
      jsonCalls.add(invocation.range().start.index);
    }
    // The semantic graph may omit a form it can't read. Don't infer purity from absent edges.
    if (configReferenceNodes(root).some(node => identifierName(node) === "require" &&
      !node.equals(binding) && !jsonCalls.has(node.parent()?.range().start.index ?? -1))) return null;
    return { binding, imported: statement, jsonCalls };
  } catch {
    return null;
  }
}

/** Check binders before looking at any initializer. A later declaration can already shadow an intrinsic. */
export function configScopeProblem(root: SgNode, requireProof?: ConfigRequire | null): { node: SgNode; why: string } | null {
  const intrinsic = new Set(["module", "exports", "require"]);
  const bindings = new Set<string>();
  let problem: { node: SgNode; why: string } | null = null;
  const bind = (pattern: SgNode | null | undefined) => {
    if (!pattern) return;
    for (const identifier of bindingNodes(pattern)) {
      const name = identifierName(identifier);
      if (name === null) continue;
      if (intrinsic.has(name) && !requireProof?.binding.equals(identifier))
        problem ??= { node: identifier, why: `a top-level binding shadows ${name}` };
      else if (bindings.has(name))
        problem ??= { node: identifier, why: `the top-level binding ${name} is redeclared` };
      bindings.add(name);
    }
  };
  const visit = (node: SgNode) => {
    if (problem || erasedDeclaration(node)) return;
    switch (node.kind()) {
      case "function_declaration":
      case "generator_function_declaration":
      case "class_declaration":
      case "abstract_class_declaration":
      case "enum_declaration":
      case "internal_module":
        bind(node.field("name"));
        return; // The body has a different scope.
      case "ambient_declaration":
      case "class":
      case "method_definition":
        return;
      case "variable_declarator":
        bind(node.field("name"));
        break;
      case "catch_clause":
        bind(node.field("parameter"));
        break;
      case "for_in_statement":
        if (node.children().some(child => ["var", "let", "const"].includes(String(child.kind()))))
          bind(node.field("left"));
        break;
      case "import_alias":
        bind(named(node)[0]);
        return;
      case "import_statement": {
        const clause = named(node).find(child => child.kind() === "import_clause");
        const equals = named(node).find(child => child.kind() === "import_require_clause");
        if (equals) bind(named(equals)[0]);
        for (const child of clause ? named(clause) : []) {
          if (child.kind() === "identifier") bind(child);
          else if (child.kind() === "namespace_import") bind(named(child).find(part => part.kind() === "identifier"));
          else if (child.kind() === "named_imports") {
            for (const spec of named(child)) {
              if (spec.kind() === "import_specifier" && !hasTypeModifier(spec)) bind(spec.field("alias") ?? spec.field("name"));
            }
          }
        }
        return;
      }
    }
    // Reject global object access rather than trying to prove that it doesn't write, or hand
    // off an alias which can write, a binding the config reader relies on.
    const name = identifierName(node);
    if (node.kind() === "identifier" && (name === "global" || name === "globalThis"))
      problem ??= { node, why: `access to ${name} may change bindings used by the config` };
    if (!isFunction(node)) for (const child of named(node)) visit(child);
  };
  visit(root);
  return problem;
}

/** Hard uncertainty even when the eventual option name could be decoded by the migration reader. */
export function opaqueConfigSyntax(root: SgNode): SgNode | undefined {
  return root.findAll({ rule: { any: [
    { kind: "computed_property_name" }, { kind: "ERROR" },
    { regex: "\\\\u" },
  ] } }).find(node => {
    if (node.kind() === "computed_property_name" || node.kind() === "ERROR") return true;
    if (!node.text().includes("\\u")) return false;
    if (identifierName(node) !== null) return true;
    return ["string", "template_string"].includes(String(node.kind())) &&
      ["key", "index", "name"].some(field => node.parent()?.field(field)?.id() === node.id());
  });
}

/**
 * Proof of a stable config, not an AST search for possible writes. The only effects admitted
 * are introducing immutable bindings and exporting one value. All expressions must be data,
 * proved bindings, or functions with a proved body. Imported modules are proved too.
 * Unknown is deliberately cheap: only convention discovery cares about this proof.
 */
function sentryBindings(root: SgNode): Set<string> {
  return new Set(named(root).flatMap(statement => {
    if (statement.kind() !== "import_statement" || stringValue(statement.field("source")) !== "@sentry/nextjs" ||
      statement.children().some(node => node.kind() === "type")) return [];
    return statement.findAll({ rule: { kind: "import_specifier" } }).flatMap(spec => {
      const local = identifierName(spec.field("alias") ?? spec.field("name"));
      return local && identifierName(spec.field("name")) === "withSentryConfig" && !hasTypeModifier(spec) ? [local] : [];
    });
  }));
}

const SENTRY_BUILD_OPTIONS = new Set(["org", "project", "silent", "debug", "widenClientFileUpload", "authToken"]);
function simpleEnvChoice(node: SgNode): boolean {
  return /^(?:!\s*)?process\.env\.[A-Z_][A-Z0-9_]*(?:\s*(?:===|!==)\s*(?:["'][\w-]+["']|true|false))?$/.test(node.text().trim());
}

/** A single-use const object is equivalent to writing the same object at the call. */
function sentryOptionsObject(argument: SgNode): SgNode | null {
  if (argument.kind() === "object") return argument;
  const name = identifierName(argument);
  if (!name || argument.kind() !== "identifier") return null;
  const root = argument.getRoot().root();
  const uses = root.findAll({ rule: { any: ["identifier", "shorthand_property_identifier", "shorthand_property_identifier_pattern"].map(kind => ({ kind })) } })
    .filter(node => node.text() === name);
  if (uses.length !== 2) return null;
  const binding = uses.find(node => !node.equals(argument));
  const decl = binding?.parent();
  const statement = decl?.parent();
  if (!binding || decl?.kind() !== "variable_declarator" || !decl.field("name")?.equals(binding) ||
      statement?.kind() !== "lexical_declaration" || statement.child(0)?.kind() !== "const" ||
      statement.parent()?.kind() !== "program" || statement.range().end.index >= argument.range().start.index)
    return null;
  const value = decl.field("value");
  return value?.kind() === "object" ? value : null;
}

function safeSentryOption(member: SgNode): boolean {
  const key = propertyName(member.field("key"));
  const value = member.field("value");
  if (member.kind() !== "pair" || !key || !value) return false;
  if (key === "tunnelRoute" || key === "disableLogger") return value.kind() === "false";
  if (!SENTRY_BUILD_OPTIONS.has(key)) return false;
  return literalValue(value) !== undefined || simpleEnvChoice(value);
}

function sentryOptionsReadOnly(call: SgNode): boolean {
  const argsNode = call.field("arguments");
  const [config, ...options] = argsNode ? named(argsNode) : [];
  if (!config || options.length > 2) return false;
  return options.every(option => {
    const object = sentryOptionsObject(option);
    return !!object && named(object).every(safeSentryOption);
  });
}

/** Refuse effectful/unproved options on a bound Next Sentry wrapper instead of dropping its request integration. */
export function unreadSentryWrapper(root: SgNode): SgNode | undefined {
  const bindings = sentryBindings(root);
  if (!bindings.size) return;
  return root.findAll({ rule: { kind: "call_expression" } }).find(call => {
    const callee = identifierName(call.field("function"));
    return callee !== null && bindings.has(callee) && !sentryOptionsReadOnly(call);
  });
}

/** A config import is not an installed-package proof when a TS alias can intercept it. */
function usesPackageResolution(dir: string, request: string): boolean {
  try {
    const tsconfig = dir === "." ? "tsconfig.json" : `${dir}/tsconfig.json`;
    // A missing or unreadable tsconfig cannot be distinguished from an unreadable
    // symlink here. Require a readable file rather than guessing resolution.
    const ts = JSON.parse(files.read(tsconfig));
    if (!ts || typeof ts !== "object" || Array.isArray(ts) || "extends" in ts) return false;
    if (ts.compilerOptions !== undefined) {
      const options = ts.compilerOptions;
      if (!options || typeof options !== "object" || Array.isArray(options) || "baseUrl" in options) return false;
      if ("paths" in options) {
        const paths = options.paths;
        if (!paths || typeof paths !== "object" || Array.isArray(paths)) return false;
        for (const key of Object.keys(paths)) {
          const parts = key.split("*");
          if (parts.length > 2 || (parts.length === 1 ? key === request :
            request.startsWith(parts[0]!) && request.endsWith(parts[1]!) &&
            request.length >= parts[0]!.length + parts[1]!.length)) return false;
        }
      }
    }
    return true;
  } catch { return false; }
}

export function configPluginProof(root: SgNode, dir: string, config: NextConfig) {
  if (config.shape !== "object" || !/(^|\/)next\.config\.ts$/.test(config.file)) return null;
  return intlPluginProof(root, dir, config.wrappers, {
    identifierName, stringValue, localDeclaration, configReferenceNodes, usesPackageResolution,
  });
}

const inheritedEnvironmentNames = new Set(Object.getOwnPropertyNames(Object.prototype));

function environmentKey(node: SgNode | null): string | null {
  node = unparenthesized(node);
  if (node?.kind() !== "member_expression") return null;
  const object = node.field("object");
  const property = node.field("property");
  if (object?.kind() !== "member_expression" || object.field("object")?.kind() !== "identifier" ||
      object.field("object")?.text() !== "process" || object.field("property")?.text() !== "env" ||
      property?.kind() !== "property_identifier" || !/^[A-Za-z_$][\w$]*$/.test(property.text())) return null;
  return inheritedEnvironmentNames.has(property.text()) ? null : property.text();
}

function unparenthesized(node: SgNode | null): SgNode | null {
  while (node?.kind() === "parenthesized_expression") node = named(node)[0] ?? null;
  return node;
}

function literalStrings(node: SgNode): boolean {
  let value = unparenthesized(node);
  if (value?.kind() === "as_expression" && value.children().at(-1)?.kind() === "const")
    value = unparenthesized(named(value)[0] ?? null);
  // The shared classifier also rules out holes. Checking each element keeps
  // the receiver a fresh literal, not aliases, computed strings or spreads.
  return value?.kind() === "array" && named(value).every(item => stringValue(item) !== null) &&
    dataExpression(value, new Map()) === "strings";
}

function dotCall(node: SgNode, method: string): { receiver: SgNode; args: SgNode[] } | null {
  if (node.kind() !== "call_expression" || named(node).length !== 2) return null;
  const callee = node.field("function");
  const args = node.field("arguments");
  if (callee?.kind() !== "member_expression" || !args?.is("arguments") || named(callee).length !== 2 ||
      [node, callee].some(part => part.children().some(child => ["?.", "optional_chain"].includes(String(child.kind())))))
    return null;
  const property = callee.field("property");
  const receiver = callee.field("object");
  return property?.kind() === "property_identifier" && property.text() === method && receiver
    ? { receiver, args: named(args) } : null;
}

function mapsLiteralStrings(node: SgNode, literals: ReadonlySet<string>, scope: ReadonlySet<string>): boolean {
  const map = dotCall(node, "map");
  if (!map || map.receiver.kind() !== "identifier" || !literals.has(map.receiver.text()) || map.args.length !== 1)
    return false;
  const arrow = map.args[0]!;
  if (arrow.kind() !== "arrow_function" || arrow.children().some(child => child.kind() === "async")) return false;
  const params = arrow.field("parameters");
  const parameter = arrow.field("parameter");
  const all = params ? named(params) : parameter ? [parameter] : [];
  if (all.length !== 1) return false;
  const param = all[0]!;
  const pattern = param.field("pattern");
  const binding = param.kind() === "required_parameter" && pattern &&
    named(param).every(child => child.equals(pattern) || child.kind() === "type_annotation") ? pattern : param;
  if (binding?.kind() !== "identifier" || scope.has(binding.text())) return false;
  const object = unparenthesized(arrow.field("body"));
  return object?.kind() === "object" && named(object).every(member => {
    const key = propertyName(member.field("key"));
    const value = member.field("value");
    if (member.kind() !== "pair" || key === null || key === "__proto__" || !value) return false;
    if (value.kind() === "true" || value.kind() === "false") return true;
    return value.kind() === "template_string" && named(value).every(part => {
      if (part.kind() !== "template_substitution") return true;
      const [expression, ...rest] = named(part);
      return !rest.length && expression?.kind() === "identifier" && expression.text() === binding.text();
    });
  });
}

function dateConstructor(node: SgNode): boolean {
  if (node.kind() !== "new_expression") return false;
  const constructor = node.field("constructor");
  const args = node.field("arguments");
  return constructor?.kind() === "identifier" && constructor.text() === "Date" &&
    named(node).length === 2 && !!args?.is("arguments") && named(args).length === 0;
}

export function configProofProblem(root: SgNode, seen = new Set([fileOf(root)]), requireProof?: ConfigRequire | null, readWrappers = false, intl?: IntlPluginProof | null): SgNode | null {
  const sentry = readWrappers ? sentryBindings(root) : new Set<string>();
  const opaque = opaqueConfigSyntax(root);
  if (opaque) return opaque;
  const scopeProblem = configScopeProblem(root, requireProof);
  if (scopeProblem) return scopeProblem.node;
  type Scope = Set<string>;
  const dataBindings = new Map<string, DataKind>();
  const literalArrays = new Set<string>();
  const mappedArrays = new Set<string>();
  // This subset is for plain Next configs, never a wrapper or a general
  // expression evaluator. It proves non-interference, not evaluated values.
  const file = fileOf(root);
  const config = supportedNextConfig(file) ? readConfig(root, file) : null;
  const plainConfig = config?.shape === "object" && !config.wrappers.length ? config.node : null;
  // A binding anywhere in this file can shadow an ambient name, even before its
  // declaration or inside a callable. Only use the new builtin interpretations
  // when every occurrence is the exact ambient use this proof understands.
  const references = configReferenceNodes(root);
  const ambientProcess = references.filter(node => identifierName(node) === "process").every(node =>
    node.parent()?.kind() === "member_expression" && node.parent()?.field("object")?.equals(node) &&
    accessedProperty(node.parent()) === "env");
  const ambientBoolean = references.filter(node => identifierName(node) === "Boolean").every(node => {
    const args = node.parent();
    const call = args?.parent();
    const callee = call?.field("function");
    return args?.kind() === "arguments" && named(args).length === 1 && call?.kind() === "call_expression" &&
      callee?.kind() === "member_expression" && accessedProperty(callee) === "filter";
  });
  const ambientDate = plainConfig && references.filter(node => identifierName(node) === "Date").every(node => {
    const parent = node.parent();
    return !!parent && dateConstructor(parent) && Boolean(parent.field("constructor")?.equals(node));
  });
  const envTimestamp = (node: SgNode): boolean => {
    if (!ambientDate) return false;
    const call = dotCall(node, "toISOString");
    if (!call || call.args.length || !dateConstructor(call.receiver)) return false;
    const pair = node.parent();
    const env = pair?.parent();
    const option = env?.parent();
    return pair?.kind() === "pair" && !!pair.field("value")?.equals(node) && env?.kind() === "object" &&
      option?.kind() === "pair" && !!option.field("value")?.equals(env) && propertyName(option.field("key")) === "env" &&
      !!plainConfig && !!option.parent()?.equals(plainConfig);
  };
  let problem: SgNode | null = null;
  const fail = (node: SgNode) => { problem ??= node; return false; };
  const bind = (scope: Scope, name: SgNode | null) => {
    const value = identifierName(name);
    if (!name || value === null) return false;
    scope.add(value);
    return true;
  };
  const declaration = (node: SgNode, scope: Scope): boolean => {
    if (node.kind() !== "lexical_declaration" || node.child(0)?.kind() !== "const") return fail(node);
    return named(node).every(decl => {
      const value = decl.field("value");
      const name = decl.field("name");
      const mapped = !!plainConfig && !!value && mapsLiteralStrings(value, literalArrays, scope);
      const ok = decl.kind() === "variable_declarator" && !!value &&
        ((name && requireProof?.binding.equals(name)) || mapped || expression(value, scope)) &&
        bind(scope, name) || fail(decl);
      if (ok && value && name) {
        const kind = dataExpression(value, dataBindings, ambientProcess && !scope.has("process") ? environmentKey : null, ambientBoolean && !scope.has("Boolean"));
        if (kind) dataBindings.set(name.text(), kind);
        if (plainConfig && literalStrings(value)) literalArrays.add(name.text());
        if (mapped) mappedArrays.add(name.text());
      }
      return ok;
    });
  };
  const jsonRead = (node: SgNode | null): boolean => {
    if (!node || !requireProof) return false;
    if (node.kind() === "call_expression") return requireProof.jsonCalls.has(node.range().start.index);
    return accessedProperty(node) !== null && jsonRead(node.field("object"));
  };
  const callable = (node: SgNode, outer: Scope): boolean => {
    const ownName = isFunction(node) && identifierName(node.field("name"));
    if (ownName && outer.has(ownName)) return fail(node);
    const params = node.field("parameters");
    const parameter = node.field("parameter");
    for (const param of params ? named(params) : parameter ? [parameter] : []) {
      const binding = param.kind() === "required_parameter" || param.kind() === "optional_parameter"
        ? param.field("pattern") : param;
      const name = identifierName(binding);
      if (param.field("value") || name === null || outer.has(name)) return fail(param);
    }
    const body = node.field("body");
    if (!body) return fail(node);
    if (body.kind() !== "statement_block") return expression(body, outer);
    const statements = named(body).filter(stmt => !erasedDeclaration(stmt));
    while (statements[0] && strictDirective(statements[0])) statements.shift();
    if (!statements.length) return true;
    const stmt = statements[0]!;
    if (statements.length !== 1 || stmt.kind() !== "return_statement") return fail(stmt);
    const [value] = named(stmt);
    const methodArray = node.kind() === "method_definition" && !!plainConfig &&
      !!node.parent()?.equals(plainConfig) && unparenthesized(value ?? null)?.kind() === "array" &&
      !node.children().some(child => child.kind() === "*");
    return !value || expression(value, outer, methodArray);
  };
  const expression = (node: SgNode, scope: Scope, methodArray = false): boolean => {
    if (jsonRead(node)) return true;
    if (dataExpression(node, dataBindings, ambientProcess && !scope.has("process") ? environmentKey : null, ambientBoolean && !scope.has("Boolean")) !== null) return true;
    switch (node.kind()) {
      case "ternary_expression": {
        const condition = node.field("condition");
        const yes = node.field("consequence");
        const no = node.field("alternative");
        return !!condition && !!yes && !!no && (simpleEnvChoice(condition) || expression(condition, scope)) &&
          expression(yes, scope) && expression(no, scope) || fail(node);
      }
      case "call_expression": {
        if (envTimestamp(node)) return true;
        const name = identifierName(node.field("function"));
        const args = node.field("arguments");
        const value = args && named(args).find(arg => arg.kind() !== "comment");
        if (intl && (node.equals(intl.factoryCall) || node.equals(intl.wrapperCall)))
          return !!name && scope.has(name) && !!value && expression(value, scope) || fail(node);
        return !!name && sentry.has(name) && scope.has(name) && sentryOptionsReadOnly(node) &&
          !!value && expression(value, scope) || fail(node);
      }
      case "identifier":
      case "shorthand_property_identifier": {
        const name = identifierName(node);
        // Mapped data is only consumed by the array-spread case below. Do
        // not let the general binding rule admit aliases or object spreads.
        return name !== null && !mappedArrays.has(name) && (scope.has(name) || name === "undefined") || fail(node);
      }
      case "undefined":
      case "null":
      case "true":
      case "false":
        return true;
      case "string":
      case "template_string":
        return stringValue(node) !== null || fail(node);
      case "number":
      case "unary_expression":
      case "binary_expression":
        // Environment conditions are data: a config may choose literal values by
        // an env flag (env: { FLAG: LOCAL ? "true" : "false" }). The pageExtensions
        // option itself still has to read as a literal array below.
        return literalValue(node) !== undefined || simpleEnvChoice(node) || fail(node);
      case "parenthesized_expression":
      case "as_expression":
      case "satisfies_expression":
      case "type_assertion": {
        const child = node.kind() === "type_assertion" ? named(node).at(-1) : named(node)[0];
        return !!child && expression(child, scope, methodArray && node.kind() === "parenthesized_expression") || fail(node);
      }
      case "array":
        return named(node).every(item => {
          if (methodArray && item.kind() === "spread_element") {
            const [value, ...rest] = named(item);
            if (!rest.length && value?.kind() === "identifier" && mappedArrays.has(value.text())) return true;
          }
          return expression(item, scope, methodArray);
        });
      case "object":
        return named(node).every(member => {
          if (member.kind() === "spread_element" || member.kind() === "pair") {
            const key = member.field("key");
            if (key && (propertyName(key) === null || propertyName(key) === "__proto__")) return fail(key);
            const value = member.kind() === "pair" ? member.field("value") : named(member)[0];
            return !!value && expression(value, scope, methodArray && member.kind() === "pair") || fail(member);
          }
          if (member.kind() === "method_definition") {
            if (member.children().some(child => child.kind() === "get" || child.kind() === "set")) return fail(member);
            return callable(member, scope);
          }
          if (member.kind() === "shorthand_property_identifier") return expression(member, scope);
          return fail(member);
        });
      default:
        return isFunction(node) ? callable(node, scope) : fail(node);
    }
  };
  const scope: Scope = new Set();
  let exported = false;
  let prologue = true;
  for (const child of named(root)) {
    if (child.kind() === "hash_bang_line" || erasedDeclaration(child)) continue;
    if (prologue && strictDirective(child)) continue;
    prologue = false;
    if (child.kind() === "lexical_declaration" && declaration(child, scope)) continue;
    if (child.kind() === "function_declaration" && callable(child, scope) && bind(scope, child.field("name"))) continue;
    if (child.kind() === "import_statement") {
      if (requireProof?.imported.equals(child)) continue;
      if (intl?.imported.equals(child) && bind(scope, intl.binding)) continue;
      const imports = named(child).find(node => node.kind() === "import_clause");
      if (sentry.size && imports && stringValue(child.field("source")) === "@sentry/nextjs" &&
          child.findAll({ rule: { kind: "import_specifier" } }).every(spec =>
            sentry.has(identifierName(spec.field("alias") ?? spec.field("name")) ?? "") || hasTypeModifier(spec))) {
        for (const spec of child.findAll({ rule: { kind: "import_specifier" } })) bind(scope, spec.field("alias") ?? spec.field("name"));
        continue;
      }
      const clause = named(child).find(node => node.kind() === "import_clause");
      const binding = clause && named(clause).length === 1 ? named(clause)[0] : null;
      const request = stringValue(child.field("source"));
      if (binding && identifierName(binding) !== null && request && proofImport(fileOf(root), request, seen) && bind(scope, binding))
        continue;
    }
    if (!exported && child.kind() === "export_statement" && !child.field("source")) {
      const clause = named(child).find(node => node.kind() === "export_clause");
      const specs = clause ? named(clause) : [];
      const value = child.children().some(node => node.kind() === "default")
        ? child.field("value") ?? child.field("declaration")
        : specs.length === 1 && propertyName(specs[0]!.field("alias")) === "default" ? specs[0]!.field("name") : null;
      if (value && expression(value, scope)) { exported = true; continue; }
    }
    if (!exported && child.kind() === "expression_statement") {
      const [assign] = named(child);
      if (assign?.kind() === "assignment_expression" && moduleExports(assign.field("left"))) {
        const value = assign.field("right");
        if (value && expression(value, scope)) { exported = true; continue; }
      }
    }
    return problem ?? child;
  }
  return exported ? problem : root;
}

/** Include shorthand captures, e.g. `const aliases = { config }`. */
export function configReferenceNodes(root: SgNode): SgNode[] {
  return root.findAll({ rule: { any: [
    { kind: "identifier" }, { kind: "shorthand_property_identifier" },
    { kind: "shorthand_property_identifier_pattern" },
  ] } });
}

/**
 * The options an imported config object can set, when `name` is a default import whose module (under
 * every condition) exports an object literal with static keys and nothing else touches it; else null.
 * Its values stay unread: only which keys it may set is known.
 */
function importedObjectKeys(root: SgNode, file: string, name: string): Set<string> | null {
  const statement = root.children().find(child => child.kind() === "import_statement" && !/^import\s+type\b/.test(child.text()) &&
    child.children().find(c => c.kind() === "import_clause")?.children().some(c => identifierName(c) === name));
  const specifier = statement && stringValue(statement.field("source"));
  const used = configReferenceNodes(root).filter(id => identifierName(id) === name);
  if (!specifier || !used.every(id => id.parent()?.kind() === "spread_element" || id.parent()?.kind() === "import_clause")) return null;
  const targets = readableTargets(file, specifier);
  if (!targets) return null;
  const keys = new Set<string>();
  for (const target of targets) {
    if (!/\.[cm]?[jt]sx?$/.test(target) || readingKeys.has(target)) return null;
    readingKeys.add(target);
    try {
      const targetRoot = parseFile(target).root();
      if (configProofProblem(targetRoot)) return null;
      const exported = findExports(targetRoot).find(entry => entry.name === "default");
      let value: SgNode | null = exported?.valueNode ?? null;
      while (value && ["parenthesized_expression", "as_expression", "satisfies_expression"].includes(String(value.kind()))) {
        value = value.children().find(child => child.isNamed() && child.kind() !== "comment") ?? null;
      }
      if (value?.kind() !== "object") return null;
      // A named object is only static when the export is its one use.
      if (exported?.nameNode && exported.nameNode.id() !== value.id()) {
        const local = identifierName(exported.nameNode);
        const statement = exported.nameNode.parent()?.parent();
        const uses = configReferenceNodes(targetRoot).filter(id => identifierName(id) === local);
        if (statement?.kind() !== "lexical_declaration" || statement.child(0)?.kind() !== "const" || uses.length > 2) return null;
      }
      for (const member of configMembers(value)) {
        const key = member.kind() === "shorthand_property_identifier" ? member : member.field("key") ?? member.field("name");
        const name = propertyName(key);
        if (member.kind() === "spread_element" || name === null) return null;
        keys.add(name);
      }
    } finally {
      readingKeys.delete(target);
    }
  }
  return keys;
}

/** files.exists, false where the files API refuses the path (a symlinked package, as pnpm and npm's file: links install). */
function readable(path: string): boolean {
  try {
    return files.exists(path);
  } catch {
    return false;
  }
}

/**
 * An installed package's directory, looked up from `fromDir` toward the target root as Node.js does; null if absent or
 * not readable here (a symlink, which the files API doesn't follow).
 */
function installedPackageDir(fromDir: string, name: string): string | null {
  for (let dir = fromDir; ; dir = dir.includes("/") ? dir.slice(0, dir.lastIndexOf("/")) : ".") {
    const candidate = dir === "." || dir === "" ? `node_modules/${name}` : `${dir}/node_modules/${name}`;
    if (readable(`${candidate}/package.json`)) return candidate;
    if (dir === "." || dir === "") return null;
  }
}

/**
 * The module `node` loads with CommonJS: "x" for `require("x")`, `require("x").default`, and a call of either
 * (`require("x")(options)`); null for anything else.
 */
function requiredSpecifier(node: SgNode | null): string | null {
  let current = node;
  for (let guard = 0; current && guard < 6; guard++) {
    if (current.kind() === "parenthesized_expression") current = current.children().find((c) => c.isNamed()) ?? null;
    else if (accessedProperty(current) === "default") current = current.field("object");
    else if (current.kind() === "call_expression") {
      const callee = current.field("function");
      if (identifierName(callee) === "require") {
        const argument = current.field("arguments")?.children().find((c) => c.isNamed());
        return (argument && stringValue(argument)) || null;
      }
      current = callee;
    } else return null;
  }
  return null;
}

export type WrapperExtensions =
  | { sets: true; why: string }
  | { sets: false; uninstalled?: string; readOnly?: boolean };

/**
 * Wrappers can change pageExtensions after the inner config is read. Resolve import/require for the
 * diagnostic, not to prove the option is unchanged: even readable code can delegate or use computed keys.
 */
export function wrapperPageExtensions(root: SgNode, file: string, wrapper: string): WrapperExtensions {
  if (sentryBindings(root).has(wrapper) && !unreadSentryWrapper(root)) return { sets: false, readOnly: true };
  // A plugin written inline: require("x")(options)(config).
  const inline = /^require\s*\(\s*(["'`])([^"'`]+)\1\s*\)/.exec(wrapper)?.[2] ?? null;
  let name = inline ? "" : /^[A-Za-z_$][\w$]*/.exec(wrapper)?.[0] ?? "";
  for (let hops = 0; (name || inline) && hops < 4; hops++) {
    let specifier: string | null = inline;
    if (!specifier) {
      const decl = localDeclaration(root, name);
      if (decl) {
        const value = decl.valueNode;
        // `const withX = require("x")(options)`, `require("x").default`, `require("x")`: as an import of "x".
        specifier = requiredSpecifier(value);
        if (!specifier && value.kind() === "call_expression") {
          name = /^[A-Za-z_$][\w$]*/.exec(value.field("function")?.text() ?? "")?.[0] ?? "";
          continue;
        }
      } else {
        const statement = root.children().find((child) => child.kind() === "import_statement" &&
          child.children().find((c) => c.kind() === "import_clause")?.findAll({ rule: { kind: "identifier" } }).some((id) => identifierName(id) === name));
        specifier = (statement && stringValue(statement.field("source"))) || null;
      }
    }
    if (!specifier) break;
    if (specifier.startsWith(".") || specifier.startsWith("#"))
      return { sets: true, why: `${wrapper} (from ${specifier}) may set pageExtensions` };
    const match = /^((?:@[^/]+\/)?[^/@][^/]*)(?:\/(.+))?$/.exec(specifier);
    if (!match) break;
    if (!installedPackageDir(file.split("/").slice(0, -1).join("/") || ".", match[1]!))
      return { sets: false, uninstalled: match[1]! };
    return { sets: true, why: `${wrapper} (from ${match[1]}) may set pageExtensions` };
  }
  return { sets: true, why: `${wrapper} may set pageExtensions (the wrapper’s effect could not be determined)` };
}

/** For a spread in a config object: the options it may set when they are known statically (see importedObjectKeys); else null. */
export function spreadKeys(spread: SgNode): Set<string> | null {
  const value = spread.children().find(child => child.isNamed() && child.kind() !== "comment");
  const name = identifierName(value);
  if (name === null) return null;
  const root = spread.getRoot().root();
  if (localDeclaration(root, name)) return null;
  return importedObjectKeys(root, fileOf(spread), name);
}

/**
 * Flatten statically visible object spreads in evaluation order. A spread of an imported object that is
 * empty under every condition sets nothing and is left out; other imported or mutable values stay opaque.
 */
export function configMembers(object: SgNode): SgNode[] {
  const root = object.getRoot().root();
  const flatten = (object: SgNode, seen: ReadonlySet<number>): SgNode[] =>
    object.children().flatMap(member => {
      if (member.kind() !== "spread_element") {
        return ["pair", "method_definition", "shorthand_property_identifier"].includes(String(member.kind())) ? [member] : [];
      }
      if (spreadKeys(member)?.size === 0) return [];
      let value = member.children().find(child => child.isNamed() && child.kind() !== "comment");
      if (value?.kind() === "identifier") {
        const name = identifierName(value) ?? value.text();
        const decl = localDeclaration(root, name);
        const statement = decl?.nameNode.parent()?.parent();
        const onlySpread = configReferenceNodes(root)
          .filter(id => identifierName(id) === name).every(id =>
            id.id() === decl?.nameNode.id() || id.parent()?.kind() === "spread_element");
        value = onlySpread && statement?.kind() === "lexical_declaration" && statement.child(0)?.kind() === "const"
          ? decl?.valueNode : undefined;
      }
      while (value && ["parenthesized_expression", "as_expression", "satisfies_expression"].includes(String(value.kind()))) {
        value = value.children().find(child => child.isNamed() && child.kind() !== "comment");
      }
      const id = value?.range().start.index;
      return id !== undefined && !seen.has(id) && value?.kind() === "object"
        ? flatten(value, new Set(seen).add(id))
        : [member];
    });
  return flatten(object, new Set([object.range().start.index]));
}

function keyOf(pair: SgNode): string {
  const key = pair.kind() === "shorthand_property_identifier" ? pair : pair.field("key") ?? pair.field("name");
  return key ? propertyName(key) ?? key.text() : "";
}

/** Every option of the config, nested objects flattened to dotted keys (both the object and its keys are listed). */
export function findConfigOptions(config: NextConfig): ConfigOption[] {
  const out: ConfigOption[] = [];
  const walk = (object: SgNode, prefix: string) => {
    const effective = new Map(configMembers(object)
      .filter(member => member.kind() !== "spread_element")
      .map(pair => [keyOf(pair), pair]));
    for (const pair of effective.values()) {
      const key = prefix + keyOf(pair);
      const value = pair.kind() === "pair" ? pair.field("value")! : pair;
      out.push({ node: value, pairNode: pair, key, value: literalValue(value) });
      if (value.kind() === "object") walk(value, key + ".");
    }
  };
  walk(config.node, "");
  return out;
}

/** One option by dotted key, or null. */
export function configOptionOf(config: NextConfig, key: string): ConfigOption | null {
  return findConfigOptions(config).find((o) => o.key === key) ?? null;
}

/** What the config's `redirects()`, `rewrites()` or `headers()` returns, when it is a literal array (or rewrites' `{ beforeFiles, afterFiles, fallback }`). */
export function configRoutesOf(config: NextConfig, kind: "redirects" | "rewrites" | "headers"): unknown {
  const option = configOptionOf(config, kind);
  if (!option) return null;
  const fn = option.node;
  return literalValue(returnedValue(fn.field("body"))) ?? null;
}

/**
 * Set a config option to `value` (code text: `"true"`, `'"standalone"'`,
 * `"{ remotePatterns: [] }"`), creating the objects on its dotted path.
 */
export function setConfigOption(config: NextConfig, key: string, value: string): Edit[] {
  const existing = configOptionOf(config, key);
  if (existing) return [replace(existing.node, code(value))];
  const parts = key.split(".");
  for (let i = parts.length - 1; i > 0; i--) {
    const parent = configOptionOf(config, parts.slice(0, i).join("."));
    if (!parent) continue;
    if (parent.node.kind() !== "object") {
      throw new Error(`${where(parent.node)}: ${parts.slice(0, i).join(".")} isn't an object literal, so ${key} can't be set inside it`);
    }
    return [addPair(parent.node, parts.slice(i), value)];
  }
  return [addPair(config.node, parts, value)];
}

function propertyKey(key: string): string {
  return /^[A-Za-z_$][\w$]*$/.test(key) ? key : JSON.stringify(key);
}

function lastLeaf(node: SgNode): SgNode {
  let current = node;
  for (let kids = current.children(); kids.length; kids = current.children()) current = kids.at(-1)!;
  return current;
}

function addPair(object: SgNode, path: string[], value: string): Edit {
  let text = value;
  for (let i = path.length - 1; i > 0; i--) text = `{ ${propertyKey(path[i])}: ${text} }`;
  const pair = `${propertyKey(path[0])}: ${text}`;
  const last = pairs(object).at(-1);
  if (!last) return replace(object, `{ ${pair} }`);
  const leaf = lastLeaf(last);
  const multiline = object.range().start.line !== last.range().start.line;
  const indent = multiline ? " ".repeat(last.range().start.column) : "";
  return leaf.replace(`${leaf.text()},${multiline ? "\n" + indent : " "}${pair}`);
}

/** Remove an option; nothing when it isn't set. */
export function removeConfigOption(config: NextConfig, key: string): Edit[] {
  const option = configOptionOf(config, key);
  return option ? [remove(option.pairNode)] : [];
}

/**
 * Move an option to another key, keeping its value (`experimental.turbo` to
 * `turbopack`). Throws when `to` is already set.
 */
export function renameConfigOption(config: NextConfig, from: string, to: string): Edit[] {
  const option = configOptionOf(config, from);
  if (!option) return [];
  if (configOptionOf(config, to)) {
    throw new Error(`${where(option.node)}: can't move ${from} to ${to}, ${to} is already set`);
  }
  const fromParts = from.split(".");
  const toParts = to.split(".");
  if (fromParts.slice(0, -1).join(".") === toParts.slice(0, -1).join(".")) {
    const key = option.pairNode.kind() === "pair" ? option.pairNode.field("key")! : option.pairNode;
    return [replace(key, propertyKey(toParts.at(-1)!))];
  }
  return [...removeConfigOption(config, from), ...setConfigOption(config, to, option.node.text())];
}
