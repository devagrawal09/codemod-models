import type { SgNode } from "codemod/ast-grep";
import { symbols } from "codemod/semantic";
import { rustCallToken, useBindings, type RustUse } from "@codemod-models/crypto-inventory-1";
import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const kind = (node: SgNode | null | undefined) => String(node?.kind() ?? "");
const named = (node: SgNode | null | undefined) =>
  node?.children().filter((child) => child.isNamed() && !kind(child).endsWith("comment")) ?? [];
const site = (node: SgNode) => {
  const { line, column } = node.range().start;
  return `${line + 1}:${column + 1}`;
};
const parentOf = (node: SgNode, kinds: readonly string[]) =>
  [node, ...node.ancestors()].find((item) => kinds.includes(kind(item)));

const TYPE_ITEMS = ["mod_item", "type_item", "struct_item", "enum_item", "union_item", "trait_item"];

/** Normalize an explicit import or a prelude path in the annotation's own lexical scope. */
function scopedTypePath(node: SgNode): string | null {
  const text = node.text().replace(/\s*::\s*/g, "::");
  if (!/^(?:::)?[A-Za-z_]\w*(?:::[A-Za-z_]\w*)*$/.test(text)) return null;
  if (text.startsWith("::")) return text.slice(2);
  const [head, ...tail] = text.split("::");
  for (const scope of node.ancestors()) {
    if (!["source_file", "declaration_list", "block"].includes(kind(scope))) continue;
    const items = named(scope);
    const shadows = (name: string | undefined) =>
      items.some((item) => TYPE_ITEMS.includes(kind(item)) && item.field("name")?.text() === name);
    if (shadows(head)) return null;
    const imports = items.filter((item) => kind(item) === "use_declaration")
      .flatMap((item) => useBindings(item.text())).filter((binding) => !binding.wildcard);
    const matches = imports.filter((binding) => binding.local === head);
    if (matches.length) {
      const entry = matches[0]!;
      if (matches.length !== 1 || shadows(entry.path[0]) ||
          imports.some((other) => other !== entry && other.local === entry.path[0])) return null;
      return [...entry.path, ...tail].join("::");
    }
    if (kind(scope.parent()) === "mod_item") break;
  }
  return text;
}

function typeArgs(node: SgNode | null, heads: readonly string[], count: number): SgNode[] | null {
  const head = node?.field("type");
  if (kind(node) !== "generic_type" || !head || !heads.includes(scopedTypePath(head) ?? "")) return null;
  const args = named(node?.field("type_arguments"));
  return args.length === count ? args : null;
}

/**
 * Project only the success/element path from a uniquely resolved Rust function's declared
 * Result<Vec<russh::keys::PrivateKey>, E>. The engine already connects the bindings and the
 * cross-file call even offline. When Cargo sources are absent it cannot name Russh's HIR type,
 * so read the producer annotation, not typeOf's display string or arbitrary flow ancestors
 * (e.g. the argument to ok_or_else, which supplies the error rather than the key).
 */
export function rustPrivateKeyExports(
  root: SgNode, file: string, uses: readonly RustUse[], libraries: readonly LibrarySecurity[],
): RustUse[] {
  const library = libraries.find((model) => model.rust?.crate === "russh");
  const op = library?.crypto?.find((fact) => fact.api === "keys::PublicKey().to_openssh" && fact.operation === "key-export");
  if (!op) return [];
  const candidates = root.findAll({ rule: { kind: "field_identifier", regex: "^to_openssh$" } });
  if (!candidates.length) return [];
  const { definition } = symbols("rust");
  const defs = (node: SgNode) => (definition.get(node) ?? []).map(({ node: target }) => target);
  const exactItem = (token: SgNode, kinds: readonly string[]) => {
    const targets = defs(token);
    if (targets.length !== 1) return null;
    const target = targets[0]!;
    const item = parentOf(target, kinds);
    return item && (item.equals(target) || item.field("name")?.equals(target)) ? item : null;
  };
  function binding(use: SgNode) {
    const targets = defs(use);
    if (targets.length !== 1 || targets[0]!.getRoot().relativeFilename() !== file) return null;
    const holder = parentOf(targets[0]!, ["let_declaration", "for_expression"]);
    if (!holder || kind(holder.field("pattern")) !== "identifier" || !holder.field("pattern")?.equals(targets[0]!)) return null;
    if (holder.field("type") || holder.children().some((child) => kind(child) === "mutable_specifier")) return null;
    return holder;
  }
  function vecOrigin(node: SgNode | null, depth: number): SgNode | null {
    if (!node || depth >= 12) return null;
    if (kind(node) === "identifier") {
      const holder = binding(node);
      return kind(holder) === "let_declaration" ? vecOrigin(holder!.field("value"), depth + 1) : null;
    }
    if (kind(node) !== "try_expression") return null;
    const payload = named(node)[0];
    const awaited = kind(payload) === "await_expression";
    const call = awaited ? named(payload)[0] : payload;
    if (!call || kind(call) !== "call_expression") return null;
    const callee = call.field("function");
    if (!callee || !["scoped_identifier", "identifier"].includes(kind(callee))) return null;
    const fn = exactItem(rustCallToken(call), ["function_item"]);
    if (!fn || fn.field("type_parameters") || fn.getRoot().relativeFilename() === file) return null;
    const isAsync = fn.children().some((child) => kind(child) === "function_modifiers" && /\basync\b/.test(child.text()));
    if (isAsync !== awaited) return null;
    const result = typeArgs(fn.field("return_type"), ["Result", "std::result::Result", "core::result::Result"], 2);
    const vec = typeArgs(result?.[0] ?? null, ["Vec", "std::vec::Vec", "alloc::vec::Vec"], 1);
    const key = vec?.[0];
    if (!key || scopedTypePath(key) !== "russh::keys::PrivateKey") return null;
    return fn;
  }
  function method(node: SgNode | null | undefined, name: string, argc = 0) {
    const field = node?.field("function");
    if (kind(node) !== "call_expression" || kind(field) !== "field_expression" || !field) return null;
    const token = field.field("field");
    const receiver = field.field("value");
    const args = named(node?.field("arguments"));
    return token?.text() === name && receiver && args.length === argc ? { token, receiver, args } : null;
  }
  function keyOrigin(node: SgNode | null, depth = 0): SgNode | null {
    if (!node || depth >= 12) return null;
    if (kind(node) === "identifier") {
      const holder = binding(node);
      if (kind(holder) === "for_expression") return vecOrigin(holder!.field("value"), depth + 1);
      return kind(holder) === "let_declaration" ? keyOrigin(holder!.field("value"), depth + 1) : null;
    }
    if (kind(node) === "call_expression") {
      const callee = node.field("function");
      const head = callee?.field("path");
      const args = named(node.field("arguments"));
      if (callee?.field("name")?.text() === "new" && head && args.length === 1 &&
          ["std::sync::Arc", "alloc::sync::Arc"].includes(scopedTypePath(head) ?? "")) {
        return keyOrigin(args[0]!, depth + 1);
      }
    }
    if (kind(node) !== "try_expression") return null;
    const ok = method(named(node)[0], "ok_or_else", 1);
    const next = method(ok?.receiver, "next");
    const iter = method(next?.receiver, "into_iter");
    if (!ok || kind(ok.args[0]) !== "closure_expression" || !next || !iter) return null;
    // A workspace method with the same spelling isn't a standard-library projection.
    if ([ok, next, iter].some(({ token }) => defs(token).length)) return null;
    return vecOrigin(iter.receiver, depth + 1);
  }
  function compatibleMethod(token: SgNode, name: string): boolean {
    const targets = defs(token);
    return targets.length <= 1 && targets.every((target) => {
      const impl = parentOf(target, ["impl_item"]);
      return impl && !impl.field("trait") && impl.field("type")?.text().split("::").at(-1) === name;
    });
  }

  const already = new Set(uses.map((use) => `${use.line}:${use.column}`));
  const out: RustUse[] = [];
  for (const token of candidates) {
    if (already.has(site(token))) continue;
    const call = token.parent()?.parent();
    const outer = method(call, "to_openssh");
    const inner = method(outer?.receiver, "public_key");
    if (!call || !outer || !outer.token.equals(token) || !inner) continue;
    try {
      const origin = keyOrigin(inner.receiver);
      if (!origin || !compatibleMethod(inner.token, "PrivateKey") || !compatibleMethod(token, "PublicKey")) continue;
      const from = `${origin.getRoot().relativeFilename()}:${origin.range().start.line + 1}`;
      const { line, column } = token.range().start;
      out.push({
        file, line: line + 1, column: column + 1, api: "russh::keys::PublicKey::to_openssh",
        operation: op.operation, method: "to_openssh", what: ".to_openssh()",
        inFunction: parentOf(call, ["function_item"])?.field("name")?.text() ?? "<anonymous>",
        family: "unknown", algorithm: null, parameters: null, key_bits: null,
        function: op.function ?? "other", protocol: op.protocol ?? null, proposed: "needs_validation",
        blockers: [...(op.note ? [op.note] : []), "The key algorithm is not fixed by this call"],
        typeEvidence: {
          how: "symbols(rust).definition → declared Russh PrivateKey Vec element → public_key()",
          type: "keys::PublicKey", crate: "russh", probes: { producer: from },
        },
      });
    } catch { /* A missing or contradictory semantic lookup is not evidence. */ }
  }
  return out;
}
