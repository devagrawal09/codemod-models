import type { SgNode } from "codemod/ast-grep";
import { accessedProperty, identifierName, propertyName, stringValue } from "@codemod-models/ecmascript-2025/literals";

const named = (node: SgNode | null | undefined) =>
  node?.children().filter(child => child.isNamed() && child.kind() !== "comment") ?? [];
const keyOf = (pair: SgNode) => propertyName(pair.field("key"));
type EslintScope = { global: boolean; basePath: boolean; review?: string };
type EslintList = EslintScope & { entries: SgNode[]; computed: boolean };
type Binding = { name: SgNode; value: SgNode; ownedConst: boolean };
type Helper = "defineConfig" | "globalIgnores";
const helperName = (name: string | null): Helper | null => name === "defineConfig" || name === "globalIgnores" ? name : null;
const start = (node: SgNode) => node.range().start.index;
const hasToken = (node: SgNode, kind: string) => node.children().some(child => child.kind() === kind);

export function unwrap(node: SgNode | null | undefined): SgNode | null {
  while (node) {
    switch (node.kind()) {
      case "parenthesized_expression":
      case "as_expression":
      case "satisfies_expression":
      case "non_null_expression": node = named(node)[0]; break;
      case "type_assertion": node = named(node).at(-1); break;
      default: return node;
    }
  }
  return null;
}

/** Trace only literal configs and config-only local bindings; never execute a config or a preset. */
export function eslintLists(root: SgNode, presetModules: ReadonlySet<string> = new Set()): { lists: EslintList[]; opaque?: string } {
  const refs = new Map<string, SgNode[]>();
  for (const node of root.findAll({ rule: { any: [
    { kind: "identifier" }, { kind: "shorthand_property_identifier" }, { kind: "shorthand_property_identifier_pattern" },
  ] } })) {
    // `typeof config` in a TS type does not share the runtime value.
    if (node.ancestors().some(parent => parent.kind() === "type_query")) continue;
    const name = identifierName(node);
    if (name === null) continue;
    const existing = refs.get(name);
    if (existing) existing.push(node);
    else refs.set(name, [node]);
  }
  const occurrences = (node: SgNode) => refs.get(identifierName(node) ?? "") ?? [];
  const usedOnlyAt = (name: SgNode, uses: Set<number>) =>
    occurrences(name).every(id => start(id) === start(name) || uses.has(start(id)));
  const bindings = new Map<string, Binding>();
  const helpers = new Map<string, { kind: Helper; name: SgNode; cjs?: boolean }>();
  const namespaces = new Map<string, SgNode>();
  const presets = new Map<string, SgNode>();
  const looksLikeIgnore = new Set(["globalIgnores"]);
  const requireCall = (node: SgNode | null | undefined): node is SgNode =>
    node?.kind() === "call_expression" && identifierName(node.field("function")) === "require";
  const requireUses = refs.get("require") ?? [];
  const canRequire = requireUses.every(id => {
    const call = id.parent();
    const args = named(call?.field("arguments"));
    return requireCall(call) && start(call.field("function")!) === start(id) && args.length === 1 && stringValue(args[0]) !== null;
  });
  const requiredEslint = (node: SgNode | null | undefined) =>
    canRequire && requireCall(node) && stringValue(named(node.field("arguments"))[0]) === "eslint/config";
  const addHelper = (local: SgNode | null, imported: string | null, cjs = false) => {
    const name = identifierName(local);
    if (!local || !name) return;
    if (imported === "globalIgnores") looksLikeIgnore.add(name);
    const kind = helperName(imported);
    if (kind) helpers.set(name, { kind, name: local, cjs });
  };
  for (const statement of named(root)) {
    if (statement.kind() === "import_statement" && !hasToken(statement, "type")) {
      const source = stringValue(statement.field("source"));
      const clause = named(statement).find(node => node.kind() === "import_clause");
      for (const item of named(clause)) {
        const local = item.kind() === "namespace_import" ? named(item)[0] : item.kind() === "identifier" ? item : null;
        const name = identifierName(local);
        if (local && name && source === "eslint/config") namespaces.set(name, local);
        // The caller can vouch for known presets. Arbitrary imported configs are opaque.
        if (name && item.kind() === "identifier" && source && presetModules.has(source)) presets.set(name, item);
        if (item.kind() !== "named_imports") continue;
        for (const spec of named(item)) {
          if (hasToken(spec, "type")) continue;
          const imported = propertyName(spec.field("name"));
          const local = spec.field("alias") ?? spec.field("name");
          if (imported === "globalIgnores") looksLikeIgnore.add(identifierName(local) ?? "");
          if (source === "eslint/config") addHelper(local, imported);
        }
      }
    }
    const decl = statement.kind() === "export_statement" ? statement.field("declaration") : statement;
    const ownedConst = decl?.kind() === "lexical_declaration" && hasToken(decl, "const") && decl === statement;
    if (decl?.kind() === "function_declaration") {
      const name = decl.field("name");
      const local = identifierName(name);
      if (name && local) bindings.set(local, { name, value: decl, ownedConst: false });
    }
    if (decl?.kind() !== "lexical_declaration" && decl?.kind() !== "variable_declaration") continue;
    for (const variable of named(decl)) {
      const name = variable.field("name");
      const value = unwrap(variable.field("value"));
      if (!name || !value) continue;
      const local = name.kind() === "identifier" ? identifierName(name) : null;
      if (local) bindings.set(local, { name, value, ownedConst });
      if (!ownedConst) continue;
      if (requiredEslint(value)) {
        if (local) namespaces.set(local, name);
        if (name.kind() === "object_pattern") for (const entry of named(name)) {
          if (entry.kind() === "shorthand_property_identifier_pattern") addHelper(entry, identifierName(entry), true);
          if (entry.kind() === "pair_pattern" && entry.field("value")?.kind() === "identifier")
            addHelper(entry.field("value"), keyOf(entry), true);
        }
      } else if (local && requiredEslint(value.field("object"))) {
        addHelper(name, accessedProperty(value), true);
      }
    }
  }

  const methodCall = (object: SgNode) => {
    const member = object.parent();
    const call = member?.parent();
    return helperName(accessedProperty(member)) !== null && start(member!.field("object")!) === start(object) &&
      call?.kind() === "call_expression" && start(call.field("function")!) === start(member!);
  };
  // The CommonJS helper namespace is mutable even when its binding is const.
  // Don't trust its member calls if another require of that object can write to it or pass it away.
  const requireEscapes = requireUses.some(id => {
    const call = id.parent();
    if (!call || !requiredEslint(call)) return false;
    if (methodCall(call)) return false;
    const parent = call.parent();
    if (parent?.kind() === "variable_declarator" && parent.field("name")?.kind() === "object_pattern") return false;
    const bound = parent?.kind() === "variable_declarator" ? parent.field("name") : null;
    const namespace = namespaces.get(identifierName(bound) ?? "");
    if (namespace && occurrences(namespace).every(use => start(use) === start(namespace) || methodCall(use))) return false;
    const alias = parent?.parent()?.kind() === "variable_declarator" ? parent.parent()?.field("name") : null;
    return !alias || !helpers.has(identifierName(alias) ?? "") || helperName(accessedProperty(parent)) === null;
  });
  const helperOf = (node: SgNode | null): Helper | null => {
    if (!node) return null;
    const helper = helpers.get(identifierName(node) ?? "");
    if (helper && (!helper.cjs || (!requireEscapes && occurrences(helper.name).every(id =>
      start(id) === start(helper.name) || (id.parent()?.kind() === "call_expression" && start(id.parent()!.field("function")!) === start(id))))))
      return helper.kind;
    const object = node.field("object");
    const namespace = namespaces.get(identifierName(object) ?? "");
    if (namespace && !requireEscapes && occurrences(namespace).every(id => start(id) === start(namespace) || methodCall(id)))
      return helperName(accessedProperty(node));
    if (!requireEscapes && requiredEslint(object)) return helperName(accessedProperty(node));
    return null;
  };

  const lists: EslintList[] = [];
  const listUses = new Map<Binding, { sites: Set<number>; lists: EslintList[] }>();
  const selectorReads = new Set<number>();
  let opaque: string | undefined;
  const unknown = (why: string) => { opaque ??= why; };
  const reading = new Set<Binding>();
  // Literal evidence in an opaque expression can locate a review, but cannot justify an edit.
  function evidence(expression: SgNode, seen = new Set<Binding>()): SgNode[] {
    const node = unwrap(expression)!;
    if (stringValue(node) !== null) return [node];
    const binding = bindings.get(identifierName(node) ?? "");
    if (binding && !seen.has(binding)) {
      seen.add(binding);
      return evidence(binding.value, seen);
    }
    return named(node).flatMap(child => evidence(child, seen));
  }
  function readPatterns(expression: SgNode | null | undefined, list: EslintList): void {
    const node = unwrap(expression);
    if (node?.kind() === "array") {
      let expectElement = true;
      for (const entry of node.children()) {
        if (entry.kind() === ",") {
          if (expectElement) list.computed = true; // an array hole is not a literal matcher
          expectElement = true;
        } else if (entry.isNamed() && entry.kind() !== "comment") {
          expectElement = false;
          if (entry.kind() === "spread_element") readPatterns(named(entry)[0], list);
          else if (stringValue(unwrap(entry)) !== null) list.entries.push(entry);
          else {
            list.computed = true;
            list.entries.push(...evidence(entry));
          }
        }
      }
      return;
    }
    const binding = node && bindings.get(identifierName(node) ?? "");
    if (node && binding && !reading.has(binding)) {
      const used = listUses.get(binding) ?? { sites: new Set<number>(), lists: [] };
      used.sites.add(start(node));
      used.lists.push(list);
      listUses.set(binding, used);
      reading.add(binding);
      readPatterns(binding.value, list);
      reading.delete(binding);
      return;
    }
    list.computed = true;
    if (node) list.entries.push(...evidence(node));
  }
  function ignoreList(expression: SgNode | null | undefined, scope: EslintScope): void {
    const list = { ...scope, entries: [], computed: false };
    lists.push(list);
    readPatterns(expression, list);
  }

  // Look for a literal added through a write to a config binding that couldn't
  // be proved exclusive. This is a review site, not an interpreted mutation.
  function writeInputs(ref: SgNode): { values: SgNode[]; patterns: boolean } {
    let site = ref;
    let parent = site.parent();
    for (let object = parent?.field("object"); object && start(object) === start(site); object = parent?.field("object")) {
      site = parent!;
      parent = site.parent();
    }
    const left = parent?.field("left");
    const right = parent?.field("right");
    if (parent?.kind() === "assignment_expression" && left && right && start(left) === start(site))
      return { values: [right], patterns: accessedProperty(site) === "ignores" };
    if (parent?.kind() === "call_expression" && start(parent.field("function")!) === start(site))
      return { values: named(parent.field("arguments")), patterns: accessedProperty(site.field("object")) === "ignores" };
    return { values: [], patterns: false };
  }

  function visit(expression: SgNode | null | undefined, review?: string, spread = false): void {
    const node = unwrap(expression);
    if (!node) return;
    switch (node.kind()) {
      case "array":
        named(node).forEach(item => visit(item, review));
        return;
      case "spread_element":
        visit(named(node)[0], review, true);
        return;
      case "identifier": {
        const name = identifierName(node) ?? "";
        const preset = presets.get(name);
        if (preset && usedOnlyAt(preset, new Set([start(node)]))) return;
        const binding = bindings.get(name);
        if (!binding || reading.has(binding)) break;
        const reason = review ?? (!binding.ownedConst || !usedOnlyAt(binding.name, new Set([start(node)]))
          ? "the exported config binding is mutable or shared" : undefined);
        if (reason) unknown(reason);
        reading.add(binding);
        visit(binding.value, reason, spread);
        if (reason) for (const use of occurrences(binding.name)) {
          const { values, patterns } = writeInputs(use);
          for (const value of values) {
            if (patterns) ignoreList(value, { global: true, basePath: false, review: reason });
            else visit(value, reason);
          }
        }
        reading.delete(binding);
        return;
      }
      case "object": {
        const properties = named(node);
        const keys = properties.map(property => property.kind() === "pair" ? keyOf(property)
          : property.kind() === "shorthand_property_identifier" ? identifierName(property) : null);
        // A spread, prototype, computed key or duplicate can change the scope or replace the visible policy.
        const uncertain = spread || keys.includes(null) || keys.includes("__proto__") ||
          keys.filter(key => key === "ignores").length > 1 || keys.includes("extends");
        if (uncertain) unknown("a config object has an unproved spread, extension, or property");
        const basePath = keys.includes("basePath");
        const global = uncertain || keys.every(key => key === "ignores" || key === "name" || key === "basePath");
        for (const [index, property] of properties.entries()) {
          if (property.kind() === "spread_element") visit(named(property)[0], "an object spread can change the ignore scope");
          if (keys[index] === "extends") visit(property.field("value"), "an extension can change the ignore scope");
          if (keys[index] === "files" && !uncertain && !review) {
            const selector = unwrap(property.field("value") ?? property);
            if (selector) selectorReads.add(start(selector));
          }
          if (keys[index] !== "ignores") continue;
          ignoreList(property.field("value") ?? property, {
            global, basePath, review: review ?? (uncertain ? "the config object's ignore scope is unproved"
              : basePath ? "the list is relative to a basePath" : !global ? "this is a scoped exclusion, not a global ignore" : undefined),
          });
        }
        return;
      }
      case "call_expression": {
        const callee = unwrap(node.field("function"));
        const helper = helperOf(callee);
        const args = named(node.field("arguments"));
        if (helper === "defineConfig") {
          args.forEach(arg => visit(arg, review));
          return;
        }
        if (helper === "globalIgnores" && !spread) {
          ignoreList(args[0], { global: true, basePath: false, review });
          return;
        }
        const reason = review ?? "a config call is not a proved ESLint helper";
        unknown(reason);
        if (looksLikeIgnore.has(identifierName(callee) ?? "") || accessedProperty(callee) === "globalIgnores")
          ignoreList(args[0], { global: true, basePath: false, review: reason });
        else for (const arg of args) {
          // An opaque wrapper may accept configs as arguments. A pattern
          // argument only warrants review, never name-based helper trust.
          visit(arg, reason);
          const shape = unwrap(arg);
          if (stringValue(shape) !== null || (shape?.kind() === "array" && named(shape).every(item => stringValue(unwrap(item)) !== null)))
            ignoreList(arg, { global: true, basePath: false, review: reason });
        }
        const factory = bindings.get(identifierName(callee) ?? "");
        if (factory && !reading.has(factory)) {
          reading.add(factory);
          visit(factory.value, reason);
          reading.delete(factory);
        }
        return;
      }
      case "arrow_function":
      case "function_expression":
      case "function_declaration": {
        const reason = review ?? "the exported config is computed by a function";
        unknown(reason);
        const body = node.field("body");
        if (body?.kind() !== "statement_block") visit(body, reason);
        else for (const returned of body.findAll({ rule: { kind: "return_statement" } }))
          visit(named(returned)[0], reason);
        return;
      }
      case "ternary_expression":
        unknown("the exported config has a conditional branch");
        visit(node.field("consequence"), "the config is conditional", spread);
        visit(node.field("alternative"), "the config is conditional", spread);
        return;
    }
    unknown("an exported config layer is opaque");
  }

  const exports: { value: SgNode; review?: string }[] = [];
  for (const statement of named(root)) {
    if (statement.kind() === "export_statement" && !hasToken(statement, "type")) {
      const value = hasToken(statement, "default") ? statement.field("value") : hasToken(statement, "=") ? named(statement)[0] : null;
      if (value) exports.push({ value });
      const clause = named(statement).find(node => node.kind() === "export_clause");
      for (const spec of named(clause)) {
        const local = spec.field("name");
        if (local && !hasToken(spec, "type") && !statement.field("source") &&
            propertyName(spec.field("alias") ?? local) === "default") exports.push({ value: local });
      }
    }
    if (statement.kind() === "expression_statement") {
      const assignment = unwrap(named(statement)[0]);
      const left = assignment?.field("left");
      const module = left?.field("object");
      const value = assignment?.field("right");
      if (assignment?.kind() === "assignment_expression" && module && identifierName(module) === "module" &&
          accessedProperty(left) === "exports" && value) {
        const review = !usedOnlyAt(module, new Set()) || refs.has("exports") ? "the CommonJS export may be reassigned or mutated" : undefined;
        exports.push({ value, review });
      }
    }
  }
  if (exports.length > 1) unknown("the config has multiple export assignments");
  if (root.find({ rule: { kind: "ERROR" } })) unknown("the complete config could not be parsed");
  if (refs.has("eval") || root.find({ rule: { kind: "with_statement" } })) unknown("the config can access bindings dynamically");
  for (const { value, review } of exports) {
    if (review) unknown(review);
    visit(value, review);
  }
  const reviewLists: EslintList[] = [];
  for (const [binding, { sites, lists }] of listUses) {
    const extra = occurrences(binding.name).filter(id => start(id) !== start(binding.name) && !sites.has(start(id)));
    if (binding.ownedConst && !extra.length && !lists.some(list => list.review)) continue;
    for (const list of lists) list.review ??= "the ignore list binding is mutable or shared";
    // A literal shared with `files` must stay unchanged, but it is not a possible
    // mutation of this config's patterns or an opaque exception in another list.
    if (lists.some(list => list.global) && (!binding.ownedConst || !extra.every(id => selectorReads.has(start(id)))))
      unknown("a global ignore list binding is mutable or shared");
    for (const id of extra) for (const value of writeInputs(id).values) {
      const entries = evidence(value);
      if (entries.length) reviewLists.push({
        entries, global: lists.some(list => list.global), basePath: lists.some(list => list.basePath),
        computed: true, review: "the ignore list is mutated",
      });
    }
  }
  return { lists: [...lists, ...reviewLists], opaque };
}

// Read an array without silently dropping holes. The caller decides whether
// spreads or other expressions are allowed in its elements.
function arrayItems(expression: SgNode | null | undefined): SgNode[] | null {
  const array = unwrap(expression);
  if (array?.kind() !== "array") return null;
  const items: SgNode[] = [];
  let needItem = true;
  for (const child of array.children()) {
    if (child.kind() === ",") {
      if (needItem) return null;
      needItem = true;
    } else if (child.isNamed() && child.kind() !== "comment") {
      if (!needItem) return null;
      items.push(child);
      needItem = false;
    }
  }
  return items;
}

function literalPairs(expression: SgNode | null | undefined): Map<string, SgNode> | null {
  const object = unwrap(expression);
  if (object?.kind() !== "object") return null;
  const pairs = new Map<string, SgNode>();
  for (const pair of named(object)) {
    if (pair.kind() !== "pair" || pair.field("key")?.kind() === "computed_property_name") return null;
    const key = keyOf(pair);
    const value = pair.field("value");
    if (key === null || key === "__proto__" || pairs.has(key) || !value) return null;
    pairs.set(key, value);
  }
  return pairs;
}

function matchesSimpleIgnore(pattern: string, path: string): boolean | null {
  const anywhere = pattern.startsWith("**/");
  const descendants = pattern.endsWith("/**");
  const literal = pattern.slice(anywhere ? 3 : 0, descendants ? -3 : undefined);
  if (literal.split("/").some(part => !part || /[^\w.$-]/.test(part) || part === "." || part === "..")) return null;
  if (descendants) return anywhere ? `/${path}`.includes(`/${literal}/`) : path.startsWith(`${literal}/`);
  return path === literal || (anywhere && path.endsWith(`/${literal}`));
}

/** A style hint from the last explicit layer, not a resolved ESLint policy or edit permission. */
export function finalRuleHint(root: SgNode, rule: string): { value: SgNode; appliesTo: (path: string) => boolean } | null {
  if (root.kind() !== "program") return null;
  if (root.find({ rule: { any: [{ kind: "ERROR" }, { kind: "with_statement" }] } })) return null;
  const statements = named(root);
  const exports = statements.filter(statement => {
    if (statement.kind() !== "export_statement") return false;
    if (hasToken(statement, "default") || hasToken(statement, "=")) return true;
    return named(statement).some(node => {
      if (node.kind() === "namespace_export") return node.children().some(child => propertyName(child) === "default");
      return node.kind() === "export_clause" && named(node).some(spec =>
        propertyName(spec.field("alias") ?? spec.field("name")) === "default");
    });
  });
  if (exports.length !== 1 || !hasToken(exports[0], "default")) return null;
  let config = unwrap(exports[0].field("value"));
  if (!config) return null;

  const refs = root.findAll({ rule: { any: [
    { kind: "identifier" }, { kind: "shorthand_property_identifier" }, { kind: "shorthand_property_identifier_pattern" },
  ] } });
  if (refs.some(ref => identifierName(ref) === "eval")) return null;
  const name = identifierName(config);
  if (name !== null) {
    const exportedAt = start(config);
    const uses = refs.filter(ref => identifierName(ref) === name && start(ref) !== exportedAt);
    if (uses.length !== 1) return null; // Any extra reference could mutate the array or let it escape.
    const decl = uses[0].parent();
    const declaredName = decl?.field("name");
    const statement = decl?.parent();
    if (decl?.kind() !== "variable_declarator" || declaredName?.kind() !== "identifier" || start(declaredName) !== start(uses[0]) ||
        statement?.kind() !== "lexical_declaration" || !hasToken(statement, "const") ||
        !statements.some(top => start(top) === start(statement)) || start(statement) >= start(exports[0])) return null;
    config = unwrap(decl.field("value"));
  }

  // Earlier layers may come from arbitrary presets. Never fall back to them.
  const layer = literalPairs(arrayItems(config)?.at(-1));
  if (!layer || layer.has("basePath") || layer.has("extends")) return null;
  const value = literalPairs(layer.get("rules"))?.get(rule);
  if (!value) return null;
  const extensions = new Set<string>();
  if (layer.has("files")) {
    const files = arrayItems(layer.get("files"));
    if (!files?.length) return null;
    for (const file of files) {
      const pattern = stringValue(unwrap(file));
      if (pattern === "**/*.{js,jsx,ts,tsx}") [".js", ".jsx", ".ts", ".tsx"].forEach(ext => extensions.add(ext));
      else if (pattern === "**/*.tsx" || pattern === "**/*.ts") extensions.add(pattern.slice("**/*".length));
      else return null;
    }
  }
  const ignores = layer.has("ignores") ? arrayItems(layer.get("ignores")) : [];
  if (!ignores) return null;
  const excluded = ignores.map(ignore => stringValue(unwrap(ignore)) ?? "");
  return {
    value,
    appliesTo(path) {
      if (/[\\\0]/.test(path) || path.split("/").some(part => !part || part === "." || part === "..")) return false;
      if (extensions.size && !extensions.has(path.slice(path.lastIndexOf(".")))) return false;
      return excluded.every(pattern => matchesSimpleIgnore(pattern, path) === false);
    },
  };
}
