import type { SgNode } from "codemod/ast-grep";
import { callGraph, crawl, symbols, types } from "codemod/semantic";
import type { CryptoOp, LibrarySecurity, Loc, RustCrate } from "@codemod-models/security-facts-1";
import { namesFromGlob, useBindings } from "./globs.ts";
import { pickRust } from "./versions.ts";
import { PUBLIC_KEY_LITERAL, SIGNATURE_HEADER } from "./vocab.ts";

export { namesFromGlob, useBindings } from "./globs.ts";

const IDENT = /^[A-Za-z_][\w]*(::[A-Za-z_][\w]*)*$/;
const loc = (node: SgNode): Loc => ({ file: node.getRoot().relativeFilename(), line: node.range().start.line + 1 });
export const rustCallToken = (call: SgNode): SgNode => {
  let callee = call.field("function");
  if (callee?.kind() === "generic_function") callee = callee.field("function");
  return callee?.kind() === "field_expression" ? callee.field("field") ?? call : call;
};
const ident = (text: string | null | undefined) => (text && text.length <= 120 && IDENT.test(text) ? text : null);
const strLit = (node: SgNode | null | undefined) => (node && node.kind() === "string_literal" ? node.text().slice(1, -1) : null);
const callArgs = (call: SgNode) => (call.field("arguments")?.children() ?? []).filter((child) => child.isNamed());
const enclosingFn = (node: SgNode) => node.ancestors().find((ancestor) => ancestor.kind() === "function_item") ?? null;
const fnName = (fn: SgNode | null) => ident(fn?.field("name")?.text()) ?? "<anonymous>";
/** Identifier-like names in a type or path text, outermost first: `&Option<ed::VerifyingKey>` gives `Option`, `ed`, `VerifyingKey`. */
const typeNames = (text: string) => text.match(/[A-Za-z_]\w*/g) ?? [];

/** Method names that sign, verify, agree, encapsulate or export a key, when the receiver is a crypto crate's type. */
const METHOD_OP: Record<string, string> = {
  verify: "verify", verify_strict: "verify", verify_prehashed: "verify", verify_prehashed_strict: "verify", verify_digest: "verify", verify_stream: "verify", verify_signature: "verify", verify_oneshot: "verify",
  sign: "sign", try_sign: "sign", sign_prehashed: "sign", sign_with_rng: "sign", sign_digest: "sign", sign_oneshot: "sign", sign_oneshot_to_vec: "sign", sign_to_vec: "sign", self_signed: "sign", signed_by: "sign",
  public_encrypt: "encrypt", private_encrypt: "encrypt", public_decrypt: "decrypt", private_decrypt: "decrypt", encrypt: "encrypt", decrypt: "decrypt", encapsulate: "kem", decapsulate: "kem", derive_to_vec: "key-agreement", compute_key: "key-agreement",
  diffie_hellman: "key-agreement", agree_ephemeral: "key-agreement", finalize: "verify",
  verifying_key: "key-export", to_public_key: "key-export", public_key: "key-export", to_keypair_bytes: "key-export", to_public_key_der: "key-export", to_public_key_pem: "key-export", to_pkcs8_der: "key-export", to_pkcs8_pem: "key-export",
};
/** Methods common enough on other types that only a resolved crypto receiver makes them a use. */
const NEEDS_TYPE = new Set(["finalize", "public_key", "verifying_key", "to_public_key", "to_keypair_bytes", "to_public_key_der", "to_public_key_pem", "to_pkcs8_der", "to_pkcs8_pem", "verify_signature", "verify_stream", "verify_digest", "sign_digest", "agree_ephemeral", "verify_oneshot", "sign_oneshot", "sign_oneshot_to_vec", "sign_to_vec", "self_signed", "signed_by", "public_encrypt", "private_encrypt", "public_decrypt", "private_decrypt", "encrypt", "decrypt", "encapsulate", "decapsulate", "derive_to_vec", "compute_key"]);
/** Names that read as signing or encryption whatever they are. */
const LOOKALIKE = new Set(["verify", "verify_strict", "sign", "try_sign", "encrypt", "decrypt"]);
/** Paths that are never a crate: the language's own roots. */
const NOT_A_CRATE = new Set(["crate", "self", "super", "std", "core", "alloc", ""]);

/** The operation a path call's last segment names. */
const pathOperation = (leaf: string, type: string | null) => {
  if (/^verify/.test(leaf)) return "verify";
  if (/^(sign|try_sign)/.test(leaf)) return "sign";
  if (/^(generate|random|gen_|new_random|from_rng|generate_key)/.test(leaf)) return "keygen";
  if (/diffie_hellman|agree/.test(leaf)) return "key-agreement";
  if (/^encrypt|^seal/.test(leaf)) return "encrypt";
  if (/^decrypt|^open/.test(leaf)) return "decrypt";
  if (/^(from_|try_from|decode|parse|read_|load_)/.test(leaf)) return type && /Signature/.test(type) ? "other" : /Cert|certs|X509/i.test(`${type}${leaf}`) ? "cert-parse" : "key-import";
  if (/builder|dangerous/.test(leaf) || /Config|Connector|Acceptor|RootCertStore/.test(type ?? "")) return "tls-config";
  return "other";
};

/** Whether a `let` pattern binds `name`, including `let (dk, ek) = ...`. */
const patternBinds = (pattern: SgNode | null | undefined, name: string): boolean => {
  if (!pattern) return false;
  if (pattern.text().replace(/^(?:mut|ref)\s+/, "") === name) return true;
  return pattern.findAll({ rule: { kind: "identifier" } }).some((id) => id.text() === name && !/type/.test(String(id.parent()?.kind() ?? "")));
};

/** One use of a modeled crate. JSON. */
export type RustUse = Loc & {
  column?: number;
  api: string;
  operation: string;
  what: string;
  method: string | null;
  inFunction: string;
  family: string;
  algorithm: string | null;
  parameters: string | null;
  key_bits: number | null;
  function: string;
  protocol: string | null;
  typeEvidence: { how: string; type: string | null; crate: string | null; probes: Record<string, string> };
  /** Set when the algorithm is the crate's default, not an explicit choice in this code. */
  libraryDefault?: string;
  /** A resolved local call whose body contains TLS configuration; not runtime reach. */
  tlsCaller?: { target: Loc; sinks: (Loc & { api: string })[] };
  proposed: "confirmable" | "needs_validation" | "rejected" | "out_of_scope";
  blockers: string[];
};
/** A signature-header constant, or a read of a header through one, linked to the verify calls the reading function reaches. */
export type RustHeader = Loc & {
  header: string | null;
  constant: string | null;
  role: "declare" | "read";
  inFunction?: string;
  definition?: { status: string; at?: Loc };
  link?: { how: string; status: string; verifiers: (Loc & { inFunction: string })[] };
};
/** What one Rust file gives an inventory. JSON. */
export interface RustFileScan {
  file: string;
  imports: (Loc & { crate: string; names: string[] })[];
  uses: RustUse[];
  headers: RustHeader[];
  lookalikes: (Loc & { name: string; reason: string })[];
  markers: (Loc & { value: string; context: string })[];
  probes: Record<string, string>;
  models: string[];
  notModeled: { crate: string; line: number }[];
}
/** The `pub use` lines of one file that re-export a modeled crate, by module path. JSON. */
export interface RustReexport {
  file: string;
  module: string;
  names: { local: string; path: string[] }[];
}

type Binding = { local: string; crate: string; path: string[]; via: "use" | "pub-use-followed" | "pub-use-syntax" };
type AssetPart = Partial<RustUse> & { skip?: boolean };

/** Operations whose receiver, in the crate's crypto facts, is a key type. */
const KEY_TYPE_OPS = new Set(["key-import", "keygen", "key-export", "sign", "verify", "key-agreement"]);

/** The type a crypto API is a method of: `ecdsa::Private::import` → `Private`. A free function has none. */
function receiverType(api: string): string | null {
  const parts = api.split(/::|\./).map((part) => part.replace(/\(\)$/, "").replace(/<[^>]*>/g, ""));
  parts.pop();
  const type = parts.pop();
  return type && /^[A-Z][A-Za-z0-9]*$/.test(type) ? type : null;
}

/**
 * Key types the model names. `null` when the crate has no crypto list: a rust-only crate then
 * treats a PascalCase name containing Key, Private, Public, Secret or Pair as a key
 * (`Ed25519KeyPair`), and not `ServerName` or `Status`.
 */
function keyTypesOf(security: LibrarySecurity): Set<string> | null {
  if (!(security.crypto?.length ?? 0)) return null;
  const names = new Set<string>();
  for (const op of security.crypto ?? []) {
    if (op.scope === "symmetric" || !KEY_TYPE_OPS.has(op.operation)) continue;
    const type = receiverType(op.api);
    if (type) names.add(type);
  }
  return names;
}

function isModeledKeyType(security: LibrarySecurity, type: string | null): boolean {
  if (!type || !/^[A-Z]/.test(type)) return false;
  const named = keyTypesOf(security);
  if (named) return named.has(type);
  return /Key|Private|Public|Secret|Pair/.test(type);
}

/** A crypto fact marked symmetric (`EncodingKey::from_secret`). The tail of the resolved path is the API. */
function symmetricPath(security: LibrarySecurity, path: string[]): boolean {
  const tail = path.slice(1).join("::");
  const full = path.join("::");
  return (security.crypto ?? []).some((op) => op.scope === "symmetric" && (op.api === tail || op.api === full || tail.endsWith(`::${op.api}`) || full.endsWith(`::${op.api}`)));
}

/** The crates given, by the name a `use` path writes. */
function crateTable(libraries: readonly LibrarySecurity[]) {
  const table = new Map<string, { fact: RustCrate; library: string; security: LibrarySecurity }>();
  for (const library of libraries) if (library.rust) table.set(library.rust.crate, { fact: library.rust, library: library.library.name, security: library });
  return table;
}

/** What a crate path means for the inventory, from the crate's facts. */
function assetOf(fact: RustCrate, path: string[], around: string, callText = ""): AssetPart {
  const full = path.join("::");
  if (fact.notPublicKey && new RegExp(fact.notPublicKey).test(full)) return { skip: true };
  if (fact.kind === "fixed" && fact.asset) return { family: fact.asset.family, algorithm: fact.asset.algorithm, parameters: fact.asset.parameters ?? null, key_bits: fact.asset.key_bits, function: fact.asset.function ?? "other" };
  if (fact.kind === "curve" && fact.asset) {
    const ecdh = /(^|::)ecdh(::|$)|EphemeralSecret|SharedSecret|diffie_hellman/.test(full);
    const ecdsa = /(^|::)ecdsa(::|$)|SigningKey|VerifyingKey|Signature/.test(full);
    const parameters = fact.asset.parameters ?? null;
    if (ecdh) return { family: "ECDH", algorithm: `ECDH ${parameters}`, parameters, key_bits: fact.asset.key_bits, function: "key_exchange" };
    if (ecdsa) return { family: "ECDSA", algorithm: `ECDSA ${parameters}`, parameters, key_bits: fact.asset.key_bits, function: "signature" };
    return { family: "unknown", algorithm: null, parameters, key_bits: fact.asset.key_bits, function: "other", blockers: [`${fact.crate}: ECDSA or ECDH is decided by the module used (${parameters} either way)`] };
  }
  if (fact.kind === "multi" || fact.kind === "jwt" || fact.constants?.length) {
    const text = `${full} ${around}`;
    for (const constant of fact.constants ?? []) {
      const pattern = new RegExp(constant.pattern);
      if (!pattern.test(text)) continue;
      const libraryDefault = /^the default\b/i.test(constant.note ?? "") ? constant.note : undefined;
      if (libraryDefault && callText && !pattern.test(callText)) continue;
      const asset = constant.asset;
      return { family: asset.family, algorithm: asset.algorithm, parameters: asset.parameters ?? null, key_bits: asset.key_bits, function: asset.function ?? "other", ...(fact.kind === "jwt" ? { protocol: "JWT" } : {}), ...(libraryDefault ? { libraryDefault } : {}), blockers: constant.note ? [constant.note] : [] };
    }
    if (fact.kind === "multi" || fact.kind === "jwt") return { family: "unknown", algorithm: null, key_bits: null, function: fact.kind === "jwt" ? "signature" : "other", ...(fact.kind === "jwt" ? { protocol: "JWT" } : {}), blockers: [`${fact.note}; no algorithm constant next to the call`] };
  }
  return { family: "unknown", algorithm: null, key_bits: null, function: fact.kind === "tls" ? "key_exchange" : "other", protocol: fact.kind === "tls" ? "TLS" : "X.509", blockers: [`${fact.note}: the algorithms are negotiated or carried by certificates and keys, not fixed in this code`] };
}

/** The Rust pass of the crypto inventory. It reads `use` trees, path calls and method calls against the crate facts it is given. */
export function rustInventory() {
  /** The `pub use` lines of one file that re-export a modeled crate (so `use crate::keys::VerifyingKey` can be followed). */
  function reexports(root: SgNode, path: string, crates: readonly LibrarySecurity[], versions: Record<string, string> = {}): RustReexport | null {
    const table = crateTable(pickRust(crates, versions));
    const names: { local: string; path: string[] }[] = [];
    for (const declaration of root.findAll({ rule: { kind: "use_declaration" } })) {
      if (!/^pub(\([^)]*\))?\s+use\b/.test(declaration.text())) continue;
      for (const binding of useBindings(declaration.text())) if (!binding.wildcard && table.has(binding.path[0]!)) names.push({ local: binding.local, path: binding.path });
    }
    if (!names.length) return null;
    const module = path.replace(/^.*?src\//, "").replace(/\.rs$/, "").replace(/(^|\/)(mod|lib|main)$/, "").split("/").filter(Boolean).join("::");
    return { file: path, module, names };
  }

  /** Every use of a modeled crate in one Rust file, with its signature headers, lookalikes and markers. */
  async function scan(root: SgNode, crates: readonly LibrarySecurity[], reexportList: readonly RustReexport[], versions: Record<string, string> = {}): Promise<RustFileScan | null> {
    const table = crateTable(pickRust(crates, versions));
    const modeledMethods = new Map<string, { crate: string; receiver: string; op: CryptoOp }[]>();
    for (const [crate, { security }] of table) {
      for (const op of security.crypto ?? []) {
        const match = /^([\w:]+)\(\)\.(\w+)$/.exec(op.api);
        if (!match || op.access === "property") continue;
        const receiver = match[1]!;
        const method = match[2]!;
        const entries = modeledMethods.get(method) ?? [];
        entries.push({ crate, receiver, op });
        modeledMethods.set(method, entries);
      }
    }
    const crateOf = (segment: string | undefined) => (segment !== undefined && table.has(segment) ? segment : null);
    const factOf = (crate: string) => table.get(crate)!.fact;
    const file = root.getRoot().relativeFilename();
    const { definition } = symbols("rust");
    const probes: Record<string, string> = {};
    let typeOf: ReturnType<typeof types>["typeOf"] | null = null;
    try {
      typeOf = types("rust").typeOf;
      probes["types(rust)"] = "loaded";
    } catch (error) {
      probes["types(rust)"] = `error: ${String(error).slice(0, 120)}`;
    }

    const bindings = new Map<string, Binding>();
    const imports: RustFileScan["imports"] = [];
    const notModeled = new Map<string, number>();
    const internal: { local: string; node: SgNode; path: string[] }[] = [];
    const globs: { crate: string; path: string[] }[] = [];
    for (const declaration of root.findAll({ rule: { kind: "use_declaration" } })) {
      const byCrate = new Map<string, string[]>();
      for (const binding of useBindings(declaration.text())) {
        const head = binding.path[0] === "" ? binding.path[1] : binding.path[0];
        const crate = crateOf(head);
        if (crate) {
          if (binding.wildcard) globs.push({ crate, path: binding.path });
          else bindings.set(binding.local, { local: binding.local, crate, path: binding.path, via: "use" });
          byCrate.set(crate, [...(byCrate.get(crate) ?? []), binding.wildcard ? "*" : binding.path[binding.path.length - 1]!]);
        } else if (["crate", "super", "self"].includes(binding.path[0]!) && !binding.wildcard) internal.push({ local: binding.local, node: declaration, path: binding.path });
        else if (head !== undefined && !NOT_A_CRATE.has(head) && /^[a-z_][a-z0-9_]*$/.test(head) && !notModeled.has(head)) notModeled.set(head, declaration.range().start.line + 1);
      }
      for (const [crate, names] of byCrate) imports.push({ ...loc(declaration), crate, names: names.filter((name) => /^[A-Za-z_*]\w*$/.test(name)) });
    }
    for (const glob of globs) {
      for (const bound of namesFromGlob(glob.path, factOf(glob.crate).exports ?? [])) {
        if (!bindings.has(bound.local)) bindings.set(bound.local, { local: bound.local, crate: glob.crate, path: bound.path, via: "use" });
      }
    }
    for (const { local, node, path } of internal) {
      if (bindings.has(local)) continue;
      const idNode = node.findAll({ rule: { any: [{ kind: "identifier" }, { kind: "type_identifier" }] } }).reverse().find((candidate) => candidate.text() === local) ?? null;
      let def: SgNode | null = null;
      for (let i = 0, current: SgNode | null = idNode; i < 3 && current; i++) {
        const found: SgNode | null = definition.get(current)?.[0]?.node ?? null;
        if (!found || found.equals(current)) break;
        def = found;
        const useDecl = [found, ...found.ancestors()].find((ancestor) => ancestor.kind() === "use_declaration");
        if (!useDecl) break;
        const name = current.text();
        const hit = useBindings(useDecl.text()).find((binding) => binding.local === name || binding.local === local);
        const crate = hit ? crateOf(hit.path[0]) : null;
        if (hit && crate) {
          bindings.set(local, { local, crate, path: hit.path, via: "pub-use-followed" });
          break;
        }
        current = found.kind() === "identifier" || found.kind() === "type_identifier" ? found : null;
      }
      const viaSymbols = bindings.has(local);
      if (!viaSymbols) {
        const module = path.slice(0, -1).filter((segment) => !["crate", "super", "self"].includes(segment)).join("::");
        const name = path[path.length - 1];
        const hit = reexportList.filter((entry) => entry.module === module || (module !== "" && entry.module.endsWith(`::${module}`))).flatMap((entry) => entry.names).find((entry) => entry.local === name);
        const crate = hit ? crateOf(hit.path[0]) : null;
        if (hit && crate) bindings.set(local, { local, crate, path: [...hit.path], via: "pub-use-syntax" });
      }
      probes[`pub-use ${local}`] = viaSymbols ? "followed to a modeled crate by symbols(rust).definition" : bindings.has(local) ? `symbols(rust).definition ${def ? "did not reach the re-export" : "gave no edge"}; matched the module's pub use by path (syntax fallback)` : def ? "resolved, not a modeled re-export" : "no-edge";
    }
    const cratesHere = [...new Set([...bindings.values()].map((binding) => binding.crate))];
    const traitInScope = [...bindings.values()].filter((binding) => (factOf(binding.crate).traits ?? []).includes(binding.path[binding.path.length - 1]!));
    const tlsMethods = new Set([...table.values()].flatMap(({ fact }) => fact.tlsMethods ?? []));
    const bound = (name: string): { crate: string; path: string[]; via: string } | null => {
      const binding = bindings.get(name);
      if (!binding) return null;
      const via = binding.via === "use" ? (binding.local !== binding.path[binding.path.length - 1] ? "use alias" : "use import") : binding.via === "pub-use-followed" ? "pub use re-export followed by symbols(rust).definition" : "pub use re-export matched by module path (syntax fallback)";
      return { crate: binding.crate, path: [...binding.path], via };
    };
    const expand = (segments: string[]): { crate: string; path: string[]; via: string } | null => {
      const direct = crateOf(segments[0]);
      if (direct) return { crate: direct, path: segments, via: "crate path" };
      const binding = bound(segments[0]!);
      if (!binding) return null;
      return { ...binding, path: [...binding.path, ...segments.slice(1)] };
    };
    /**
     * A local item of `name` in the same module as `at`. A `fn ring` shadows the ring crate for a
     * value call `ring()`; a `mod ring` shadows `ring::…`. A function does not shadow a path.
     */
    const shadowCache = new Map<string, boolean>();
    const sameModuleItem = (name: string, at: SgNode, kinds: readonly string[]): boolean => {
      const callMod = at.ancestors().find((node) => node.kind() === "mod_item") ?? null;
      const cacheKey = `${callMod?.key() ?? "file"}:${kinds.join(",")}:${name}`;
      const cached = shadowCache.get(cacheKey);
      if (cached !== undefined) return cached;
      // `getRoot()` is the tree, not the node `findAll` is on. `root` is the file.
      const scope = callMod ?? root;
      for (const kind of kinds) {
        let items: SgNode[] = [];
        try {
          items = scope.findAll({ rule: { kind } });
        } catch {
          continue;
        }
        for (const item of items) {
          if (item.field("name")?.text() !== name) continue;
          const itemMod = item.ancestors().find((node) => node.kind() === "mod_item") ?? null;
          if (callMod && itemMod ? callMod.equals(itemMod) : !callMod && !itemMod) {
            shadowCache.set(cacheKey, true);
            return true;
          }
        }
      }
      shadowCache.set(cacheKey, false);
      return false;
    };
    const valueShadows = (ident: SgNode, name: string): boolean => {
      try {
        const found = definition.get(ident)?.[0]?.node ?? null;
        if (found) {
          const item = [found, ...found.ancestors()].find((node) => /^(function_item|const_item|static_item|let_declaration|parameter)$/.test(String(node.kind())));
          if (item) return true;
        }
      } catch {
        /* syntax stands */
      }
      return sameModuleItem(name, ident, ["function_item", "const_item", "static_item"]);
    };
    const typeShadows = (name: string, at: SgNode): boolean => sameModuleItem(name, at, ["mod_item", "struct_item", "enum_item", "union_item", "type_item", "trait_item"]);

    /** Only follow the receiver spine, never a constructor mentioned in another argument. */
    const tlsOrigin = (node: SgNode | null, depth = 0): ReturnType<typeof expand> => {
      if (!node || depth >= 16) return null;
      const fromType = (text?: string) => {
        const outer = /^(?:&\s*(?:'\w+\s*)?(?:mut\s+)?)?([A-Za-z_]\w*(?:::[A-Za-z_]\w*)*)/.exec(text?.trim() ?? "")?.[1];
        return outer && !typeShadows(outer.split("::")[0]!, node) ? expand(outer.split("::")) : null;
      };
      if (["try_expression", "await_expression", "parenthesized_expression", "reference_expression"].includes(String(node.kind()))) {
        return tlsOrigin(node.field("value") ?? node.children().find((n) => n.isNamed()) ?? null, depth + 1);
      }
      if (node.kind() === "call_expression") {
        let callee = node.field("function");
        if (callee?.kind() === "generic_function") callee = callee.field("function");
        if (callee?.kind() === "field_expression") {
          const method = callee.field("field")?.text() ?? "";
          const hit = tlsOrigin(callee.field("value"), depth + 1);
          if (hit && (factOf(hit.crate).tlsMethods?.includes(method) || factOf(hit.crate).tlsBuilderPassthrough?.includes(method))) return hit;
        } else if (callee?.kind() === "scoped_identifier" && /^(new|default|builder(?:_\w+)?)$/.test(callee.field("name")?.text() ?? "")) {
          const head = callee.field("path")?.text();
          if (head && IDENT.test(head)) {
            const hit = fromType(head);
            if (hit && /^[A-Z]/.test(hit.path.at(-1) ?? "")) return { ...hit, via: `builder chain rooted at ${head} through ${hit.via}` };
          }
        }
      }
      if (node.kind() === "identifier" || node.kind() === "field_expression") {
        const key = node.kind() === "identifier" ? node : node.field("field");
        const def = key ? definition.get(key)?.[0]?.node : null;
        let binding = def && [def, ...def.ancestors()].find((n) => ["let_declaration", "parameter", "field_declaration"].includes(String(n.kind())));
        if (!binding && !def && node.kind() === "identifier") {
          // When dependencies aren't installed, use only a preceding binding in an enclosing block
          // or an own parameter. Never take a same-named let from a sibling block.
          for (const ancestor of node.ancestors()) {
            if (ancestor.kind() === "function_item") {
              binding = ancestor.field("parameters")?.children().find((n) => n.field("pattern")?.text() === node.text());
              break;
            }
            if (ancestor.kind() !== "block") continue;
            const preceding = ancestor.children().filter((n) => n.kind() === "let_declaration" && n.range().end.index <= node.range().start.index);
            binding = preceding.reverse().find((n) => patternBinds(n.field("pattern"), node.text()));
            if (binding) break;
          }
        }
        const annotation = binding?.field("type")?.text();
        if (annotation) {
          const hit = fromType(annotation);
          return hit && { ...hit, via: `the receiver's declared type (${hit.via})` };
        }
        if (binding?.kind() === "let_declaration" && binding.field("pattern")?.text() === node.text()) {
          const hit = tlsOrigin(binding.field("value"), depth + 1);
          if (hit) return hit;
        }
      }
      const typed = fromType(typeOf?.get(node));
      return typed && { ...typed, via: `types(rust).typeOf(receiver) (${typed.via})` };
    };

    const uses: RustUse[] = [];
    const lookalikes: RustFileScan["lookalikes"] = [];
    const make = (call: SgNode, part: Partial<RustUse>): RustUse => {
      const token = rustCallToken(call);
      const use: RustUse = {
        ...loc(token),
        column: token.range().start.column + 1,
        api: "?",
        operation: "other",
        what: "?",
        method: null,
        inFunction: fnName(enclosingFn(call)),
        family: "unknown",
        algorithm: null,
        parameters: null,
        key_bits: null,
        function: "other",
        protocol: null,
        typeEvidence: { how: "none", type: null, crate: null, probes: {} },
        proposed: "needs_validation",
        blockers: [],
        ...part,
      };
      if (use.proposed === "needs_validation" && use.libraryDefault) {
        if (!use.blockers.some((blocker) => /default/i.test(blocker))) use.blockers.push("library default, not an explicit choice in this code");
      } else if (use.proposed === "needs_validation" && use.family !== "unknown" && use.algorithm && typeof use.key_bits === "number") use.proposed = "confirmable";
      else if (use.proposed === "needs_validation" && use.family !== "unknown" && use.key_bits === null && !use.blockers.length) use.blockers.push("key size is not shown in code (decided by the key material, which is not read)");
      else if (use.proposed === "needs_validation" && use.family === "unknown" && !use.blockers.length) use.blockers.push("the algorithm is not fixed by this call");
      return use;
    };

    for (const call of root.findAll({ rule: { kind: "call_expression" } })) {
      let callee = call.field("function");
      if (callee?.kind() === "generic_function") callee = callee.field("function");
      if (!callee) continue;
      const fn = enclosingFn(call);
      const around = (call.ancestors().find((ancestor) => ancestor.kind() === "let_declaration" || ancestor.kind() === "expression_statement") ?? call).text().slice(0, 600);

      /**
       * A path call into a modeled crate. `Type::try_from` / `Type::from_*` is key-import only when
       * `Type` is a key the model names. HMAC (`family` HMAC, or a fact with `scope: "symmetric"`)
       * is out of scope: not a public-key finding.
       */
      const emitPath = (hit: { crate: string; path: string[]; via: string }, leaf: string, what: string) => {
        const security = table.get(hit.crate)?.security;
        const { skip, ...rest } = assetOf(factOf(hit.crate), hit.path, around, call.text());
        if (skip || !security) return;
        const type = hit.path.length >= 2 ? hit.path[hit.path.length - 2]! : null;
        const operation = pathOperation(leaf, type);
        if (operation === "key-import" && /^(from_|try_from)$/.test(leaf) && !isModeledKeyType(security, type)) return;
        const symmetric = rest.family === "HMAC" || symmetricPath(security, hit.path);
        uses.push(make(call, { ...rest, api: hit.path.join("::"), what, operation, ...(symmetric ? { proposed: "out_of_scope" as const } : {}), typeEvidence: { how: `path resolved through ${hit.via}`, type, crate: hit.crate, probes: { path: "resolved" } } }));
      };

      if (callee.kind() === "scoped_identifier") {
        const text = callee.text().replace(/\s+/g, " ");
        const leaf = callee.field("name")?.text() ?? "";
        const head = text.split("::")[0]?.trim() ?? "";
        if (head && crateOf(head) && typeShadows(head, callee)) continue;
        const plain = /^[A-Za-z_][\w]*(::[A-Za-z_][\w]*)+$/.test(text) ? text.split("::") : null;
        let hit = plain ? expand(plain) : null;
        let qualified: string | null = null;
        if (!hit && !plain) {
          for (const name of typeNames(text)) {
            const expanded = expand([name]);
            if (expanded) {
              hit = { ...expanded, path: [...expanded.path, leaf], via: `${expanded.via} in a qualified path` };
              qualified = name;
              break;
            }
          }
        }
        if (!hit) continue;
        emitPath(hit, leaf, `${ident(text) ?? (qualified ? `<… ${qualified} …>::${leaf}` : leaf)}(..)`);
        continue;
      }

      if (callee.kind() === "identifier") {
        const name = callee.text();
        if (!/^[A-Za-z_]\w*$/.test(name) || (!crateOf(name) && !bindings.has(name))) continue;
        // A local `fn ring()` is not the ring crate. The value namespace only: `ring::…` still is.
        if (valueShadows(callee, name)) continue;
        const hit = expand([name]);
        if (!hit) continue;
        emitPath(hit, name, `${name}(..)`);
        continue;
      }

      if (callee.kind() !== "field_expression") continue;
      const method = callee.field("field")?.text() ?? "";
      if (tlsMethods.has(method)) {
        let origin: ReturnType<typeof expand> = null;
        try {
          origin = tlsOrigin(callee.field("value"));
        } catch {
          // A failed semantic probe is not evidence for an import-only match.
        }
        if (origin && factOf(origin.crate).tlsMethods?.includes(method)) {
          uses.push(make(call, { api: `${origin.path.join("::")}::${method}`, what: `.${method}()`, method, operation: "tls-config", function: "key_exchange", protocol: "TLS", typeEvidence: { how: `TLS receiver resolved through ${origin.via}`, type: origin.path.slice(1).join("::"), crate: origin.crate, probes: {} }, blockers: ["TLS setting: the key exchange and certificate algorithms are negotiated at connection time, not fixed in this code"] }));
          continue;
        }
      }
      const heuristic = Object.hasOwn(METHOD_OP, method) ? METHOD_OP[method] : undefined;
      const methodFacts = modeledMethods.get(method);
      if (!heuristic && !methodFacts) continue;
      const receiver = callee.field("value");
      const probe: Record<string, string> = { typeOf: "not-run", definition: "not-run", fallback: "not-run" };
      let typeName: string | null = null;
      let how = "none";
      const cryptoName = (text: string | null | undefined) => {
        if (!text) return null;
        const outer = /^(?:&\s*(?:'[\w]+\s*)?(?:mut\s+)?)?(?:::)?([A-Za-z_]\w*(?:::[A-Za-z_]\w*)*)/.exec(text.trim())?.[1];
        if (outer && (outer.includes("::") || !heuristic) && expand(outer.split("::"))) return outer;
        if (!heuristic) return null;
        const names = typeNames(text);
        return names.find((name) => bindings.has(name)) ?? names.find((name) => crateOf(name)) ?? null;
      };
      let definedText = "";
      if (typeOf && receiver) {
        try {
          const type = typeOf.get(receiver) ?? typeOf.get(receiver, { partial: true });
          probe.typeOf = type ? `resolved: ${/^[\w:&'<>, [\]()*;=-]{1,120}$/.test(type) ? type : "[type text not shown]"}` : "undefined";
          const name = cryptoName(type);
          if (name) {
            typeName = name;
            how = "types(rust).typeOf(receiver)";
          } else if (type) how = "types(rust).typeOf(receiver): not a crypto type";
        } catch (error) {
          probe.typeOf = `error: ${String(error).slice(0, 100)}`;
        }
      }
      let localMethod: Loc | null = null;
      let otherType: string | null = null;
      const ctorOf = (value: SgNode | null | undefined) => value?.find({ rule: { kind: "scoped_identifier" } })?.field("path")?.text() ?? value?.find({ rule: { kind: "struct_expression" } })?.field("name")?.text() ?? null;
      if (receiver && !typeName) {
        const base = receiver.kind() === "field_expression" ? receiver.field("field") : receiver.kind() === "reference_expression" ? receiver.field("value") : receiver;
        const def = base ? definition.get(base)?.[0] : undefined;
        const chain = def ? [def.node, ...def.node.ancestors()] : [];
        const param = chain.find((node) => node.kind() === "parameter" || node.kind() === "self_parameter");
        const letDecl = chain.find((node) => node.kind() === "let_declaration");
        const field = chain.find((node) => node.kind() === "field_declaration");
        const annotation = (param ?? letDecl ?? field)?.field("type")?.text() ?? null;
        probe.definition = !def ? "no-edge" : param ? `parameter: ${ident(annotation?.replace(/^&\s*(mut\s+)?/, "")) ?? "typed"}` : letDecl ? "let binding" : field ? "struct field" : `resolved: ${def.node.kind()}`;
        let name = cryptoName(annotation);
        if (name) {
          how = `symbols(rust).definition(receiver) → ${param ? "parameter" : letDecl ? "let" : "field"} type`;
          definedText = (param ?? letDecl ?? field)?.text().slice(0, 400) ?? "";
        }
        if (!name && letDecl && heuristic) {
          const made = letDecl.field("value")?.findAll({ rule: { kind: "scoped_identifier" } }).map((path) => cryptoName(path.text())).find(Boolean) ?? null;
          if (made) {
            name = made;
            definedText = letDecl.text().slice(0, 400);
            how = "symbols(rust).definition(receiver) → let initialised by a crypto type's constructor";
          }
        }
        if (!name && letDecl) {
          const value = letDecl.field("value");
          const fnCallee = value?.kind() === "call_expression" ? value.field("function") : null;
          if (fnCallee?.kind() === "identifier") {
            const found = definition.get(fnCallee)?.[0]?.node ?? null;
            const item = (found ? [found, ...found.ancestors()].find((node) => node.kind() === "function_item") : null) ?? root.findAll({ rule: { kind: "function_item" } }).find((node) => node.field("name")?.text() === fnCallee.text()) ?? null;
            const returned = cryptoName(item?.field("return_type")?.text());
            if (returned) {
              name = returned;
              how = "symbols(rust).definition(receiver) → let initialised by a repository function that returns a crypto type";
            }
          }
        }
        if (!name && param && annotation && fn) {
          const typeParam = typeNames(annotation).pop();
          const bounds = [...(fn.field("type_parameters")?.text() ?? "").matchAll(/([A-Za-z_]\w*)\s*:\s*([^,>]+(?:<[^>]*>)?)/g)].find((match) => match[1] === typeParam)?.[2] ?? fn.findAll({ rule: { kind: "where_predicate" } }).find((predicate) => predicate.text().startsWith(`${typeParam}:`))?.text() ?? null;
          const bound = cryptoName(bounds);
          if (bound) {
            name = bound;
            how = "symbols(rust).definition(receiver) → generic parameter bounded by a crypto trait";
          }
        }
        const item = chain.find((node) => node.kind() === "struct_item" || node.kind() === "enum_item");
        if (name) typeName = name;
        else if (item && !param && !letDecl && !field) otherType = item.field("name")?.text() ?? null;
        else if (annotation) otherType = typeNames(annotation).pop() ?? null;
        else if (letDecl) {
          const ctor = ctorOf(letDecl.field("value"));
          if (ctor && /^[A-Z]\w*$/.test(ctor)) otherType = ctor;
        }
      }
      const builtIn = (node: SgNode) => node.findAll({ rule: { kind: "scoped_identifier" } }).map((path) => cryptoName(path.field("path")?.text() ?? "")).find(Boolean) ?? null;
      let built: string | null = null;
      let builtAt: Loc | null = null;
      if (!typeName && fn) {
        const selfField = receiver?.kind() === "field_expression" && receiver.field("value")?.text() === "self" ? receiver.field("field")?.text() ?? null : null;
        if (selfField && /^\d+$/.test(selfField)) {
          const impl = call.ancestors().find((node) => node.kind() === "impl_item");
          const implType = typeNames(impl?.field("type")?.text() ?? "")[0] ?? null;
          const struct = implType ? root.findAll({ rule: { kind: "struct_item" } }).find((node) => node.field("name")?.text() === implType) : null;
          const tuple = struct?.find({ rule: { kind: "ordered_field_declaration_list" } });
          const nth = tuple?.children().filter((child) => child.isNamed() && !/attribute|visibility/.test(String(child.kind())))[Number(selfField)] ?? null;
          const found = cryptoName(nth?.text());
          if (found) {
            built = found;
            builtAt = loc(nth!);
            how = "syntax fallback: self tuple field type declared in this file";
          }
        } else if (selfField) {
          const declaration = root.findAll({ rule: { kind: "field_declaration" } }).find((node) => node.field("name")?.text() === selfField);
          const found = cryptoName(declaration?.field("type")?.text());
          if (found) {
            built = found;
            builtAt = loc(declaration!);
            how = "syntax fallback: self field type declared in this file";
          } else if (declaration) otherType ??= typeNames(declaration.field("type")?.text() ?? "").pop() ?? null;
        }
        const receiverName = built ? "" : receiver?.text() ?? "";
        if (/^[a-z_]\w*$/.test(receiverName)) {
          const binding = fn.findAll({ rule: { kind: "let_declaration" } }).filter((node) => patternBinds(node.field("pattern"), receiverName) && node.range().start.line < call.range().start.line).pop();
          const viaFn = () => {
            const value = binding?.field("value");
            const name = value?.kind() === "call_expression" && value.field("function")?.kind() === "identifier" ? value.field("function")!.text() : null;
            const item = name ? root.findAll({ rule: { kind: "function_item" } }).find((node) => node.field("name")?.text() === name) : null;
            return cryptoName(item?.field("return_type")?.text());
          };
          const found = binding ? cryptoName(binding.field("type")?.text()) ?? (heuristic && binding.field("value") ? builtIn(binding.field("value")!) : null) ?? viaFn() : null;
          const parameter = !binding ? fn.field("parameters")?.children().find((child) => child.kind() === "parameter" && child.field("pattern")?.text() === receiverName) : undefined;
          const parameterType = parameter ? cryptoName(parameter.field("type")?.text()) : null;
          if (found ?? parameterType) {
            built = (found ?? parameterType)!;
            builtAt = loc((binding ?? parameter)!);
            definedText = (binding ?? parameter)!.text().slice(0, 400);
            how = "syntax fallback: receiver's `let`/parameter in the same function names a crypto type";
          } else if (binding ?? parameter) {
            const text = (binding?.field("type") ?? parameter?.field("type"))?.text() ?? ctorOf(binding?.field("value"));
            const last = text ? typeNames(text).pop() ?? null : null;
            if (last && /^[A-Z]/.test(last)) otherType ??= last;
          }
        }
        if (!built && !otherType && heuristic) {
          for (const argument of callArgs(call)) {
            built = builtIn(argument);
            if (built) {
              builtAt = loc(argument);
              break;
            }
            const name = (argument.kind() === "reference_expression" ? argument.field("value") : argument)?.text();
            if (!name || !/^[a-z_]\w*$/.test(name)) continue;
            const binding = fn.findAll({ rule: { kind: "let_declaration" } }).find((node) => node.field("pattern")?.text() === name && node.range().start.line < call.range().start.line);
            const value = binding?.field("value");
            built = value ? builtIn(value) : null;
            if (built) {
              builtAt = loc(binding!);
              break;
            }
          }
          if (built) how = "syntax fallback: argument type from a crypto-crate use import";
        }
        probe.fallback = built ? `${built} at ${builtAt!.file}:${builtAt!.line}` : "none";
        if (built) typeName = built;
      }
      if (!typeName) {
        const found = definition.get(callee.field("field")!)?.[0]?.node ?? null;
        const fnItem = found ? [found, ...found.ancestors()].find((node) => node.kind() === "function_item" || node.kind() === "function_signature_item") : null;
        if (fnItem) localMethod = loc(fnItem);
        probe.method = fnItem ? "resolves to a function of this repository" : found ? `resolved: ${found.kind()}` : "no-edge";
      }
      const resolved = typeName ? expand(typeName.split("::")) : null;
      if (resolved) {
        const fact = !how.startsWith("syntax fallback: argument") && methodFacts?.find(({ crate, receiver }) => {
          const path = resolved.path.slice(resolved.path.indexOf(crate) + 1).join("::");
          return resolved.crate === crate && (path === receiver || path === `prelude::${receiver}`);
        });
        if (!fact && !heuristic) continue;
        if (!definedText && fn && receiver && /^[a-z_]\w*$/.test(receiver.text())) {
          const binding = fn.findAll({ rule: { kind: "let_declaration" } }).filter((node) => patternBinds(node.field("pattern"), receiver.text()) && node.range().start.line < call.range().start.line).pop();
          if (binding) definedText = binding.text().slice(0, 400);
        }
        const { skip, ...rest } = assetOf(factOf(resolved.crate), resolved.path, `${around}\n${definedText}`, call.text());
        if (skip) continue;
        const op = fact ? fact.op : undefined;
        const fixed = op?.algorithm?.find((rule) => "fixed" in rule);
        const asset = fixed?.fixed;
        uses.push(make(call, {
          ...rest,
          ...(asset ? { family: asset.family, algorithm: asset.algorithm, parameters: asset.parameters ?? null, key_bits: asset.key_bits } : {}),
          ...(op ? { function: asset?.function ?? op.function ?? rest.function ?? "other", protocol: op.protocol ?? rest.protocol ?? null } : {}),
          ...(op?.scope === "symmetric" ? { proposed: "out_of_scope" as const } : {}),
          api: how.startsWith("syntax fallback: argument") ? `${resolved.crate}::<receiver>::${method}` : `${resolved.path.join("::")}::${method}`,
          what: `.${method}()`, method, operation: op?.operation ?? heuristic!,
          typeEvidence: { how, type: typeName, crate: resolved.crate, probes: probe },
        }));
        continue;
      }
      // Fact-only names (like `finish`) must not match local or unresolved receivers.
      if (!heuristic) continue;
      if (!otherType && receiver?.kind() === "identifier" && /^[A-Z]\w*$/.test(receiver.text()) && !bindings.has(receiver.text())) otherType = receiver.text();
      if (otherType) {
        const localType = root.findAll({ rule: { any: [{ kind: "struct_item" }, { kind: "enum_item" }, { kind: "trait_item" }] } }).find((node) => node.field("name")?.text() === otherType);
        if (LOOKALIKE.has(method) && (localType || localMethod)) uses.push(make(call, { api: `local:${otherType}::${method}`, what: `.${method}()`, method, operation: "none", proposed: "rejected", typeEvidence: { how: "receiver type declared in this repository", type: otherType, crate: null, probes: probe }, blockers: [`receiver is a \`${otherType}\`, a type declared in this repository, not a crypto crate type`] }));
        else if (LOOKALIKE.has(method) || cratesHere.length) lookalikes.push({ ...loc(call), name: method, reason: `receiver type \`${otherType}\` is not a modeled crate's type` });
        continue;
      }
      if (NEEDS_TYPE.has(method)) {
        if (cratesHere.length) lookalikes.push({ ...loc(call), name: method, reason: `receiver type did not resolve; file imports ${cratesHere.join(", ")}` });
        continue;
      }
      if (localMethod && LOOKALIKE.has(method)) {
        uses.push(make(call, { api: `local:${method}`, what: `.${method}()`, method, operation: "none", proposed: "rejected", typeEvidence: { how: "symbols(rust).definition(method)", type: null, crate: null, probes: probe }, blockers: [`\`.${method}()\` resolves to a function declared in this repository (${localMethod.file}:${localMethod.line}), not a crypto crate`] }));
        continue;
      }
      if (traitInScope.length && /^(verify|verify_strict|sign|try_sign|verify_prehashed|sign_prehashed)$/.test(method)) {
        const fixed = cratesHere.filter((crate) => factOf(crate).kind === "fixed");
        const trait = traitInScope[0]!;
        const only = fixed.length === 1 && cratesHere.every((crate) => crate === fixed[0] || crate === trait.crate) ? fixed[0]! : null;
        const { skip, ...rest } = only ? assetOf(factOf(only), [only], around, call.text()) : ({} as AssetPart);
        if (skip) continue;
        const use = make(call, { ...rest, api: `${trait.path.join("::")}::${method}`, what: `.${method}()`, method, operation: METHOD_OP[method]!, function: "signature", typeEvidence: { how: `receiver type unresolved; trait ${trait.path.join("::")} is imported in this file${rest.family ? ` and ${only} is the only public-key crate it imports` : ""}`, type: null, crate: trait.crate, probes: probe } });
        if (use.proposed === "confirmable") use.proposed = "needs_validation";
        use.blockers.push("receiver type did not resolve: the algorithm is inferred from the file's imports, not from the receiver");
        uses.push(use);
        continue;
      }
      if (LOOKALIKE.has(method)) lookalikes.push({ ...loc(call), name: method, reason: `receiver type did not resolve to a modeled crate's type (typeOf ${probe.typeOf!.split(":")[0]}; definition ${probe.definition!.split(":")[0]}); ${cratesHere.length ? `file imports ${cratesHere.join(", ")}` : "file imports no modeled crate"}` });
    }

    const isVerify = (call: SgNode) => /^(verify|verify_strict)$/.test(call.field("function")?.field("field")?.text() ?? "");
    const headers: RustHeader[] = [];
    for (const item of root.findAll({ rule: { kind: "const_item" } })) {
      const value = strLit(item.field("value"));
      if (value && SIGNATURE_HEADER.test(value)) headers.push({ ...loc(item), header: value, constant: ident(item.field("name")?.text()), role: "declare" });
    }
    for (const call of root.findAll({ rule: { kind: "call_expression" } })) {
      const callee = call.field("function");
      if (callee?.kind() !== "field_expression" || callee.field("field")?.text() !== "get") continue;
      const argument = callArgs(call)[0];
      if (argument?.kind() !== "identifier" || !/^[A-Z][A-Z0-9_]*HEADER[A-Z0-9_]*$/.test(argument.text())) continue;
      const fn = enclosingFn(call);
      const header: RustHeader = { ...loc(call), header: null, constant: ident(argument.text()), role: "read", inFunction: fnName(fn) };
      const def = definition.get(argument)?.[0];
      if (def) {
        const item = [def.node, ...def.node.ancestors()].find((node) => node.kind() === "const_item");
        const value = strLit(item?.field("value"));
        header.header = value && SIGNATURE_HEADER.test(value) ? value : null;
        header.definition = { status: item ? "resolved" : "resolved-not-const", at: loc(def.node) };
      } else header.definition = { status: "no-edge (joined by constant name instead)" };
      if (fn) {
        try {
          const reached = await crawl(callGraph("rust").callees, fn, { maxDepth: 4, maxSteps: 5_000 });
          const verifiers: (Loc & { inFunction: string })[] = [];
          for (const [node] of reached) for (const verify of node.findAll({ rule: { kind: "call_expression" } }).filter(isVerify)) verifiers.push({ ...loc(verify), inFunction: fnName(node.kind() === "function_item" ? node : enclosingFn(node)) });
          const unique = [...new Map(verifiers.map((item) => [`${item.file}:${item.line}`, item])).values()];
          header.link = { how: `callGraph(rust).callees from ${fnName(fn)} (${reached.size} function(s) reached)`, status: unique.length ? "resolved" : "unresolved", verifiers: unique };
          if (!unique.length) {
            const local = new Map(root.findAll({ rule: { kind: "function_item" } }).map((item) => [item.field("name")?.text() ?? "", item]));
            const hits: (Loc & { inFunction: string })[] = [];
            for (const inner of fn.findAll({ rule: { kind: "call_expression" } })) {
              const target = local.get(inner.field("function")?.text() ?? "");
              if (!target || target.equals(fn)) continue;
              for (const verify of target.findAll({ rule: { kind: "call_expression" } }).filter(isVerify)) hits.push({ ...loc(verify), inFunction: fnName(target) });
            }
            if (hits.length) header.link = { how: `${header.link.how}; then syntax fallback: same-file call by function name`, status: "resolved-by-syntax", verifiers: [...new Map(hits.map((item) => [`${item.file}:${item.line}`, item])).values()] };
          }
        } catch (error) {
          header.link = { how: "callGraph(rust).callees", status: `error: ${String(error).slice(0, 120)}`, verifiers: [] };
        }
      }
      headers.push(header);
    }

    const markers: RustFileScan["markers"] = [];
    const usedLines = new Set(uses.map((use) => use.line));
    for (const literal of root.findAll({ rule: { kind: "string_literal" } })) {
      const value = literal.text().slice(1, -1);
      if (value.length > 24 || !PUBLIC_KEY_LITERAL.test(value) || usedLines.has(loc(literal).line)) continue;
      markers.push({ ...loc(literal), value, context: String(literal.parent()?.kind() ?? "?") });
    }
    for (const item of root.findAll({ rule: { any: [{ kind: "const_item" }, { kind: "static_item" }] } })) {
      const name = item.field("name")?.text() ?? "";
      if (/(PUBLIC_KEY|PUBKEY|PRIVATE_KEY|SIGNING_KEY|VERIFY(ING)?_KEY)/.test(name) && /^[A-Z0-9_]+$/.test(name)) markers.push({ ...loc(item), value: name, context: "constant named like key material (value not read)" });
    }
    const models = [...new Set(imports.map((entry) => table.get(entry.crate)!.library))].sort();
    const unmodeled = [...notModeled].map(([crate, line]) => ({ crate, line }));
    if (!imports.length && !uses.length && !headers.length && !lookalikes.length && !markers.length && !unmodeled.length) return null;
    return JSON.parse(JSON.stringify({ file, imports, uses, headers, lookalikes, markers: markers.slice(0, 40), probes, models, notModeled: unmodeled })) as RustFileScan;
  }

  return { reexports, scan };
}
