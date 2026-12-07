import type { SgNode } from "codemod/ast-grep";
import { symbols } from "codemod/semantic";
import { rustCallToken, type RustUse } from "@codemod-models/crypto-inventory-1";
import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const kind = (node: SgNode | null | undefined) => String(node?.kind() ?? "");
const named = (node: SgNode | null | undefined) => node?.children().filter((child) => child.isNamed() && !kind(child).endsWith("comment")) ?? [];
const site = (token: SgNode) => {
  const { line, column } = token.range().start;
  return `${line + 1}:${column + 1}`;
};
function successBinding(pattern: SgNode | null): SgNode | null {
  if (kind(pattern) === "match_pattern") {
    const parts = named(pattern);
    if (parts.length !== 1) return null;
    pattern = parts[0]!;
  }
  if (kind(pattern) !== "tuple_struct_pattern" || pattern?.field("type")?.text() !== "Ok") return null;
  const parts = named(pattern);
  if (parts.length !== 2) return null;
  const payload = parts[1]!;
  const binding = payload.kind() === "mut_pattern" ? named(payload).at(-1) : payload;
  return binding?.kind() === "identifier" ? binding : null;
}

function diverges(node: SgNode | null | undefined): boolean {
  if (["return_expression", "continue_expression", "break_expression"].includes(kind(node))) return true;
  return ["block", "expression_statement"].includes(kind(node)) && diverges(named(node).at(-1));
}

/** Only a direct Result payload is projected, never a call found inside an argument or an arbitrary match branch. */
function patternProducer(binding: SgNode, holder: SgNode): SgNode | null {
  if (!successBinding(holder.field("pattern"))?.equals(binding)) return null;
  if (holder.kind() !== "match_arm") return holder.field("value");
  return holder.ancestors().find((node) => node.kind() === "match_expression")?.field("value") ?? null;
}

function matchProducer(node: SgNode): SgNode | null {
  const arms = named(node.field("body")).filter((arm) => arm.kind() === "match_arm");
  const live = arms.filter((arm) => !diverges(arm.field("value")));
  if (live.length !== 1) return null;
  const arm = live[0]!;
  const value = arm.field("value");
  if (!value || value.kind() !== "identifier") return null;
  return successBinding(arm.field("pattern"))?.text() === value.text() ? node.field("value") : null;
}

/**
 * Narrow offline fallback: find the nearest covering declaration, not any declaration with
 * the same name. An unsupported pattern still shadows outer bindings. Abort at scopes whose
 * bindings aren't handled here.
 */
function lexicalBinding(use: SgNode): { binding: SgNode; holder: SgNode } | null {
  const name = use.text();
  function bound(holder: SgNode) {
    const pattern = holder.field("pattern");
    if (!pattern) return null;
    const binding = pattern.findAll({ rule: { kind: "identifier" } }).find((node) => node.text() === name);
    return pattern.text() === name ? { binding: pattern, holder } : binding ? { binding, holder } : null;
  }
  let child = use;
  for (const scope of use.ancestors()) {
    if (scope.kind() === "block") {
      for (let prev = child.prev(); prev; prev = prev.prev()) {
        if (prev.kind() === "let_declaration") {
          const hit = bound(prev);
          if (hit) return hit;
        }
      }
    } else if (scope.kind() === "if_expression" && scope.field("consequence")?.equals(child)) {
      const condition = scope.field("condition");
      if (condition?.kind() === "let_condition") {
        const hit = bound(condition);
        if (hit) return hit;
      } else if (kind(condition) === "let_chain") return null;
    } else if (scope.kind() === "match_arm" && scope.field("value")?.equals(child)) {
      const hit = bound(scope);
      if (hit) return hit;
    } else if (scope.kind() === "for_expression") {
      if (scope.field("body")?.equals(child) && bound(scope)) return null;
    } else if (["function_item", "closure_expression", "while_expression"].includes(kind(scope))) return null;
    child = scope;
  }
  return null;
}

/**
 * Join the engine's exact lexical binding to a producer the inventory already attributed to a
 * modeled crate. The binding/field edge alone is not a crate identity, and neither is a
 * displayed `PublicKey` or `KeyPair` type. With dependency source missing, only an exact
 * modeled producer and a single visible lexical binding can stand in for a missing edge.
 */
export function rustResultReceivers(root: SgNode, uses: readonly RustUse[], libraries: readonly LibrarySecurity[]): RustUse[] {
  const bySite = new Map(uses.filter((use) => use.column !== undefined && !use.method).map((use) => [`${use.line}:${use.column}`, use]));
  const models = new Map(libraries.flatMap((library) => library.rust ? [[library.rust.crate, library] as const] : []));
  const relevant = uses.some((use) => use.typeEvidence.crate && (
    use.api === "russh::keys::PublicKey::from_openssh" ||
    models.get(use.typeEvidence.crate)?.rust?.returns?.[use.api.slice(use.typeEvidence.crate.length + 2)]?.fallible
  ));
  if (!relevant) return [];
  let definition: ReturnType<typeof symbols>["definition"];
  try { definition = symbols("rust").definition; } catch { return []; }
  const definitions = (node: SgNode) => definition.get(node)?.map(({ node }) => node) ?? [];
  const holderOf = (binding: SgNode) => binding.ancestors().find((node) =>
    ["let_declaration", "let_condition", "match_arm", "parameter"].includes(kind(node)));
  const already = new Set(uses.map((use) => `${use.line}:${use.column}`));
  const result: RustUse[] = [];
  for (const call of root.findAll({ rule: { kind: "call_expression" } })) {
    const callee = call.field("function");
    if (!callee || callee.kind() !== "field_expression") continue;
    const token = callee.field("field");
    const receiver = callee.field("value");
    if (!token || !receiver || already.has(site(token))) continue;
    const method = token.text();
    const field = receiver.field("field")?.text();
    if (receiver.kind() !== "field_expression" && !(receiver.kind() === "identifier" && method === "to_openssh")) continue;
    const base = field ? receiver.field("value") : receiver;
    if (!base || base.kind() !== "identifier") continue;
    try {
      const bindings = definitions(base);
      if (bindings.length > 1 || (bindings[0] && bindings[0].getRoot().relativeFilename() !== root.getRoot().relativeFilename())) continue;
      const resolved = bindings[0] ? { binding: bindings[0], holder: holderOf(bindings[0]) } : lexicalBinding(base);
      if (!resolved?.holder) continue;
      const { binding, holder } = resolved;
      const value = holder.field("value");
      const plainLet = holder.kind() === "let_declaration" && holder.field("pattern")?.equals(binding) && !holder.field("type");
      let producer: SgNode | null = null;
      if (field && plainLet && !holder.children().some((node) => node.text() === "mut")) {
        const unwrap = value?.field("function");
        if (unwrap?.kind() === "field_expression" && unwrap.field("field")?.text() === "unwrap" && !named(value?.field("arguments")).length) {
          producer = unwrap.field("value");
        }
      } else if (!field) {
        producer = plainLet && value?.kind() === "match_expression" ? matchProducer(value) : patternProducer(binding, holder);
      }
      if (!producer || producer.kind() !== "call_expression") continue;
      const origin = bySite.get(site(rustCallToken(producer)));
      const crate = origin?.typeEvidence.crate;
      if (!origin || !crate) continue;
      const library = models.get(crate);
      const fact = library?.rust;
      const api = origin.api.slice(crate.length + 2);
      const returns = fact?.returns && Object.hasOwn(fact.returns, api) ? fact.returns[api] : undefined;
      const fields = returns?.fallible && fact?.fields && Object.hasOwn(fact.fields, returns.type) ? fact.fields[returns.type] : undefined;
      const owner = field ? fields && Object.hasOwn(fields, field) ? fields[field] : null
        : origin.api === "russh::keys::PublicKey::from_openssh" ? "keys::PublicKey" : null;
      const op = owner && library?.crypto?.find((op) => op.api === `${owner}().${method}` && op.operation === "key-export");
      if (!owner || !op) continue;

      // If the engine resolves the method too, a trait method or a different inherent
      // receiver contradicts the projection. No pretty-printed `typeOf` fallback.
      const targets = definitions(token);
      if (targets.length > 1 || targets.some((target) => {
        const impl = target.ancestors().find((node) => node.kind() === "impl_item");
        return !impl || impl.field("trait") || impl.field("type")?.text().split("::").at(-1) !== owner.split("::").at(-1);
      })) continue;
      // Read the selected model's default for this exact factory/key, not an
      // algorithm that might have been inferred from text around the producer.
      const factoryOp = origin.api === "rcgen::generate_simple_self_signed" && field === "signing_key" &&
        op.algorithm?.some((rule) => "fromKey" in rule) && library?.crypto?.find((fact) => fact.api === api);
      const rule = factoryOp && factoryOp.algorithm?.find((rule) => "default" in rule && rule.absent.length === 0);
      const defaultRule = rule && "default" in rule ? rule : null;
      const asset = defaultRule?.default === "symmetric" ? null : defaultRule?.default;
      const libraryDefault = asset ? origin.libraryDefault ?? defaultRule?.note ?? "The factory uses the library's default signing key" : null;
      const { line, column } = token.range().start;
      const via = bindings.length ? "symbols(rust).definition" : "lexical binding (no definition edge)";
      const how = `${via} → ${field ? `modeled Result field ${field}` : "Result success binding"} from ${origin.api}`;
      result.push({
        file: origin.file, line: line + 1, column: column + 1, api: `${crate}::${owner}::${method}`,
        operation: op.operation, method, what: `.${method}()`,
        inFunction: call.ancestors().find((node) => node.kind() === "function_item")?.field("name")?.text() ?? "<anonymous>",
        family: asset?.family ?? "unknown", algorithm: asset?.algorithm ?? null,
        parameters: asset?.parameters ?? null, key_bits: asset?.key_bits ?? null,
        ...(libraryDefault ? { libraryDefault } : {}),
        function: op.function ?? "other", protocol: op.protocol ?? null, proposed: "needs_validation",
        blockers: [...(op.note ? [op.note] : []), asset ? "Key algorithm comes from the factory's library default" : "The key algorithm is not fixed by this call"],
        typeEvidence: { how, crate, type: owner, probes: { binding: via } },
      });
    } catch { /* An unavailable semantic lookup is not evidence. */ }
  }
  return result;
}
