import type { SgNode } from "codemod/ast-grep";
import { callGraph, crawl, symbols, types } from "codemod/semantic";
import type { AssetTable, CryptoOp, LibrarySecurity, Loc, RustCrate } from "@codemod-models/security-facts-1";
import { namesFromGlob, useBindings } from "./globs.ts";
import type { Reach } from "./js.ts";
import { rustWorkspace } from "./rust-workspace.ts";
import { crateKey, pickRust } from "./versions.ts";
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
  if (/Config|Connector|Acceptor|RootCertStore/.test(type ?? "")
      || (/builder|dangerous/.test(leaf) && /Tls|Ssl|Verifier|SmtpTransport/.test(type ?? ""))) return "tls-config";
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
  /** A resolved local call linked to a modeled operation; not runtime reach. */
  localCaller?: {
    target: Loc & { column: number };
    via?: (Loc & { column?: number; api: string })[];
    sinks: (Loc & { column?: number; api: string })[];
  };
  /** Modeled operations in possible workspace implementations of a resolved trait call. */
  traitSinks?: (Loc & { api: string })[];
  /** Backward call-graph walk from this call site, when requested by the audit. */
  reach?: Reach;
  /** The call site itself is in test code, independently of its callers. */
  testContext?: boolean;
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
  lookalikes: (Loc & { column?: number; name: string; reason: string })[];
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
const KEY_TYPE_OPS = new Set(["key-import", "keygen", "key-export", "sign", "verify", "encrypt", "decrypt", "key-agreement"]);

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
    const file = root.getRoot().relativeFilename();
    const workspace = rustWorkspace();
    const own = workspace.library(file);
    const table = crateTable(pickRust(crates, own?.version ? { ...versions, [own.crate]: own.version } : versions));
    const modeledMethods = new Map<string, { crate: string; receiver: string; op: CryptoOp }[]>();
    const pathFacts = new Map<string, CryptoOp>();
    const workspaceMethods = new Map<string, CryptoOp>();
    const workspaceTypes = new Set<string>();
    const pathLeaves = new Set<string>();
    for (const [crate, { security }] of table) {
      for (const op of security.crypto ?? []) {
        if (op.access !== "property" && IDENT.test(op.api)) {
          const api = op.api.startsWith(`${crate}::`) ? op.api : `${crate}::${op.api}`;
          if (!pathFacts.has(api)) pathFacts.set(api, op);
          pathLeaves.add(api.split("::").at(-1)!);
          const owner = api.slice(0, api.lastIndexOf("::"));
          if (/[A-Z]\w*$/.test(owner.split("::").at(-1) ?? "")) workspaceTypes.add(owner);
        }
        const match = /^([\w:]+)\(\)\.(\w+)$/.exec(op.api);
        if (!match || op.access === "property") continue;
        const receiver = match[1]!;
        const method = match[2]!;
        workspaceTypes.add(`${crate}::${receiver}`);
        workspaceMethods.set(`${crate}::${receiver}::${method}`, op);
        const entries = modeledMethods.get(method) ?? [];
        entries.push({ crate, receiver, op });
        modeledMethods.set(method, entries);
      }
    }
    const crateOf = (segment: string | undefined) => (segment !== undefined && table.has(segment) ? segment : null);
    const factOf = (crate: string) => table.get(crate)!.fact;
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

    type PathHit = NonNullable<ReturnType<typeof expand>> & { workspace?: true };
    type Origin = (PathHit & { at: SgNode; trait?: true; smartPointer?: true }) | { local: string; struct?: SgNode };
    const smartPointer = (hit: Origin | null): Origin | null => hit && "path" in hit ? { ...hit, smartPointer: true } : hit;
    const child = (node: SgNode | null | undefined) => node?.children().find((item) => item.isNamed()) ?? null;
    const kind = (node: SgNode | null | undefined) => String(node?.kind() ?? "");
    const findDef = (node: SgNode | null) => {
      try { return node ? definition.get(node)?.[0]?.node ?? null : null; }
      catch { return null; }
    };
    const lookupItem = (node: SgNode | null, kinds: string[]) =>
      node ? [node, ...node.ancestors()].find((item) => kinds.includes(kind(item))) : undefined;
    const exactDefinition = (token: SgNode | null) => {
      if (!token) return null;
      try {
        const targets = definition.get(token) ?? [];
        return targets.length === 1 ? targets[0]!.node : null;
      } catch { return null; }
    };
    const declared = (target: SgNode | null, kinds: string[]) => {
      const item = lookupItem(target, kinds);
      return item && target && (item.equals(target) || item.field("name")?.equals(target)) ? item : null;
    };
    const workspacePath = (item: SgNode): PathHit | null => {
      const source = workspace.library(item.getRoot().relativeFilename());
      const model = source && table.get(source.crate);
      if (!source || !model || crateKey(model.library) !== source.package) return null;
      const resolved = workspace.item(item);
      return resolved ? { ...resolved, workspace: true, via: "resolved workspace declaration" } : null;
    };

    // When the engine has no workspace, only these lexical scopes can supply a local item.
    const lexicalItem = (name: string, at: SgNode, kinds: string[]) => {
      for (const scope of at.ancestors()) {
        if (!["block", "declaration_list", "source_file"].includes(kind(scope))) continue;
        const item = scope.children().find((item) => kinds.includes(kind(item)) && item.field("name")?.text() === name);
        if (item) return item;
        if (scope.kind() === "declaration_list" && scope.parent()?.kind() === "mod_item") break;
      }
      return undefined;
    };
    const typeItems = ["type_item", "struct_item", "enum_item", "union_item", "trait_item", "mod_item", "type_parameter"];
    const scopeImports = new Map<string, ReturnType<typeof useBindings>>();
    function* importScopes(at: SgNode) {
      for (const scope of at.ancestors()) {
        if (!["source_file", "block", "declaration_list"].includes(kind(scope))) continue;
        let imports = scopeImports.get(scope.key());
        if (!imports) {
          imports = scope.children().filter((node) => node.kind() === "use_declaration").flatMap((node) => useBindings(node.text()));
          scopeImports.set(scope.key(), imports);
        }
        yield imports;
        if (scope.parent()?.kind() === "mod_item") break;
      }
    }
    const scopedImport = (name: string, at: SgNode) => {
      for (const imports of importScopes(at)) {
        const binding = imports.find((item) => item.local === name && !item.wildcard);
        if (binding) return binding;
      }
      return undefined;
    };
    const hasAnyhowContext = (at: SgNode) => {
      if (lexicalItem("anyhow", at, typeItems)) return false;
      for (const imports of importScopes(at)) {
        if (imports.some((item) => !item.wildcard && item.path.join("::") === "anyhow::Context")) return true;
      }
      return false;
    };
    const builtinPaths: Record<string, readonly string[]> = {
      Arc: ["std::sync::Arc", "alloc::sync::Arc"],
      Rc: ["std::rc::Rc", "alloc::rc::Rc"],
      Box: ["std::boxed::Box", "alloc::boxed::Box"],
      Result: ["std::result::Result", "core::result::Result"],
      Option: ["std::option::Option", "core::option::Option"],
    };
    const stdType = (head: SgNode | null): string | null => {
      if (!head) return null;
      const text = head.text().replace(/\s*::\s*/g, "::");
      const [first] = text.replace(/^::/, "").split("::");
      const name = first ?? "";
      if (!text.startsWith("::") && lexicalItem(name, head, typeItems)) return null;
      const binding = !text.startsWith("::") && scopedImport(name, head);
      if (binding) {
        const path = [...binding.path, ...text.split("::").slice(1)].filter(Boolean).join("::");
        return Object.keys(builtinPaths).find((key) => builtinPaths[key]!.includes(path)) ?? null;
      }
      const path = text.replace(/^::/, "");
      return Object.keys(builtinPaths).find((key) => builtinPaths[key]!.includes(path)) ??
        (text === path && ["Box", "Result", "Option"].includes(text) ? text : null);
    };
    const typePath = (name: string, at: SgNode, depth: number, unwrap = false, checkDefinition = true): Origin | null => {
      if (depth >= 12 || !IDENT.test(name)) return null;
      const head = name.split("::")[0]!;
      const headNode = at.text() === head ? at : checkDefinition
        ? at.findAll({ rule: { any: [{ kind: "identifier" }, { kind: "type_identifier" }] } }).find((node) => node.text() === head)
        : null;
      const found = checkDefinition && headNode ? findDef(headNode) : null;
      const owner = lookupItem(found, typeItems);
      const def = owner && found && (owner.equals(found) || owner.field("name")?.equals(found)) ? owner : null;
      // Query the terminal type, not the first module or the spelling of an import alias.
      // A semantic hit on a workspace item cannot be replaced by a same-named external model.
      const terminal = checkDefinition && at.text().replace(/\s*::\s*/g, "::").replace(/^::/, "") === name
        ? at.field("name") ?? at : null;
      const resolvedItem = declared(exactDefinition(terminal), typeItems);
      if (resolvedItem) {
        if (resolvedItem.kind() === "type_item") {
          const hit = fromType(resolvedItem.field("type"), depth + 1, unwrap);
          return hit && "path" in hit ? { ...hit, via: "resolved type alias → " + hit.via } : hit;
        }
        const known = workspacePath(resolvedItem);
        if (known && workspaceTypes.has(known.path.join("::"))) return { ...known, at };
        // An actual item of unknown identity must not be treated as a modeled crate by
        // name. Leave named module imports and generic bound handling to the existing pass.
        // An installed crate source can resolve outside the target. Let the external
        // import path handle it; this local guard concerns only workspace declarations.
        if (workspace.library(resolvedItem.getRoot().relativeFilename()) &&
            ["struct_item", "enum_item", "union_item"].includes(kind(resolvedItem))) {
          return { local: head, ...(resolvedItem.kind() === "struct_item" ? { struct: resolvedItem } : {}) };
        }
      }
      const item = def ?? lexicalItem(head, at, typeItems);
      if (item?.kind() === "type_item" && head === name) {
        const hit = fromType(item.field("type"), depth + 1, unwrap);
        return hit && "path" in hit ? { ...hit, via: "type alias " + name + " → " + hit.via } : hit;
      }
      if (item && item.kind() !== "type_parameter") return { local: head, ...(item.kind() === "struct_item" && head === name ? { struct: item } : {}) };
      const useDecl = lookupItem(found, ["use_declaration"]);
      const semanticImport = useDecl && useBindings(useDecl.text()).find((candidate) => candidate.local === head && !candidate.wildcard);
      const binding = semanticImport ?? scopedImport(head, at);
      if (binding) {
        const crate = crateOf(binding.path.find(Boolean));
        if (crate) return { crate, path: [...binding.path, ...name.split("::").slice(1)], via: semanticImport ? "symbols(rust).definition → use import" : "scoped use import", at };
        if (!["crate", "super", "self"].includes(binding.path[0]!)) return { local: head };
      }
      if (at.getRoot().relativeFilename() !== file && !crateOf(head)) return null;
      const resolved = expand(name.split("::"));
      return resolved ? { ...resolved, at } : null;
    };
    function fromType(node: SgNode | null | undefined, depth: number, unwrap = false): Origin | null {
      if (!node || depth >= 12) return null;
      if (node.kind() === "reference_type") return fromType(node.field("type"), depth + 1, unwrap);
      if (node.kind() === "dynamic_type" || node.kind() === "abstract_type" || node.kind() === "bounded_type") {
        const bound = node.field("trait") ?? child(node);
        const hit = fromType(bound, depth + 1);
        return hit && "path" in hit && (hit.trait || modeledTrait(hit)) ? { ...hit, trait: true } : null;
      }
      if (node.kind() === "bracketed_type") return fromType(child(node), depth + 1, unwrap);
      if (node.kind() === "qualified_type") return fromType(node.field("type"), depth + 1, unwrap);
      if (node.text() === "Self") {
        const impl = lookupItem(node, ["impl_item"]);
        return fromType(impl?.field("type"), depth + 1, unwrap);
      }
      if (node.kind() === "generic_type" || node.kind() === "generic_type_with_turbofish") {
        const head = node.field("type");
        const wrapper = stdType(head);
        if (wrapper === "Result" || wrapper === "Option") {
          return unwrap ? fromType(child(node.field("type_arguments")), depth + 1) : { local: wrapper };
        }
        if (wrapper === "Arc" || wrapper === "Box" || wrapper === "Rc") {
          return unwrap ? null : smartPointer(fromType(child(node.field("type_arguments")), depth + 1));
        }
        const hit = fromType(head, depth + 1);
        return hit && "path" in hit ? { ...hit, at: node } : hit;
      }
      const text = node.text().trim().replace(/\s*::\s*/g, "::");
      return typePath(text.replace(/^::/, ""), node, depth, unwrap);
    }
    const receiverBinding = (node: SgNode): SgNode | undefined => {
      const key = node.kind() === "field_expression" ? node.field("field") : node;
      const def = findDef(key);
      const binding = lookupItem(def, ["let_declaration", "parameter", "field_declaration"]);
      if (node.kind() !== "identifier") return binding;
      const owner = binding?.kind() === "parameter" && binding.parent()?.kind() === "parameters" ? enclosingFn(node) : null;
      const parameter = owner && binding && enclosingFn(binding)?.equals(owner);
      if (def && !parameter) return binding;
      for (const scope of node.ancestors()) {
        if (scope.kind() === "block") {
          const prior = scope.children().filter((n) => n.kind() === "let_declaration" && n.range().end.index <= node.range().start.index);
          // The fallback definition probe can return a parameter even after a
          // same-name let shadows it. Only an already-visible lexical binding wins.
          const shadow = prior.reverse().find((n) => patternBinds(n.field("pattern"), node.text()));
          if (shadow) return shadow;
        } else if (scope.kind() === "function_item") {
          return binding ?? scope.field("parameters")?.children().find((n) => n.field("pattern")?.text() === node.text());
        } else if (parameter && scope.kind() === "closure_expression"
            && patternBinds(scope.field("parameters"), node.text())) {
          return binding;
        }
      }
      return binding;
    };
    const factFor = (path: PathHit, method: string) =>
      modeledMethods.get(method)?.find(({ crate, receiver }) => {
        const tail = path.path.slice(path.path.indexOf(crate) + 1).join("::");
        return path.crate === crate && (tail === receiver || tail === "prelude::" + receiver);
      })?.op;
    const relativePath = (path: PathHit) => path.path.slice(path.path.indexOf(path.crate) + 1).join("::");
    const modeledTrait = (path: PathHit) => factOf(path.crate).traits?.includes(relativePath(path));
    const modeledResult = (path: PathHit, api: string, at: SgNode, unwrap: boolean): Origin | undefined => {
      const result = factOf(path.crate).returns?.[api];
      if (!result) return undefined;
      if (Boolean(result.fallible) !== unwrap) return { local: result.fallible ? "Result" : result.type };
      return { crate: path.crate, path: [path.crate, ...result.type.split("::")], at, via: `modeled return of ${path.crate}::${api}`, ...(path.workspace ? { workspace: true } : {}) };
    };
    const functionFor = (call: SgNode, callee: SgNode): SgNode | undefined => {
      const def = findDef(call) ?? findDef(callee.field("field") ?? callee);
      const fn = lookupItem(def, ["function_item", "function_signature_item"]);
      if (fn && def && (fn.equals(def) || fn.field("name")?.equals(def))) return fn;
      if (callee.kind() === "identifier") return lexicalItem(callee.text(), callee, ["function_item"]);
      return undefined;
    };
    const fromTuple = (binding: SgNode, receiver: SgNode, depth: number): Origin | null => {
      const pattern = binding.field("pattern");
      const value = binding.field("value");
      if (pattern?.kind() !== "tuple_pattern" || value?.kind() !== "call_expression") return null;
      const slots = pattern.children().filter((item) => item.isNamed() || item.kind() === "_");
      if (slots.some((item) => !["identifier", "_"].includes(kind(item)))) return null;
      const index = slots.findIndex((item) => item.text() === receiver.text());
      let callee = value.field("function");
      if (callee?.kind() === "generic_function") callee = callee.field("function");
      if (index < 0 || callee?.kind() !== "scoped_identifier") return null;
      const maker = fromType(callee.field("path"), depth + 1);
      if (!maker || !("path" in maker)) return null;
      const api = [...maker.path.slice(maker.path.indexOf(maker.crate) + 1), callee.field("name")?.text()].join("::");
      const tuple = factOf(maker.crate).tupleReturns?.[api];
      if (!tuple || tuple.length !== slots.length || !tuple[index]) return null;
      return { crate: maker.crate, path: [maker.crate, ...tuple[index]!.split("::")], at: value, via: `tuple slot ${index} of modeled ${api}` };
    };
    const fromBound = (annotation: SgNode, depth: number): Origin | null => {
      const type = annotation.kind() === "reference_type" ? annotation.field("type") : annotation;
      if (type?.kind() !== "type_identifier") return null;
      const fn = enclosingFn(annotation);
      const param = fn?.field("type_parameters")?.children().find((item) => item.field("name")?.text() === type.text() || child(item)?.text() === type.text());
      if (!param) return null;
      const bounds = param.field("bounds") ?? param.children().find((item) => item.kind() === "trait_bounds");
      const hits = (bounds?.children() ?? []).filter((node) => node.isNamed()).flatMap((node) => {
        const hit = fromType(node, depth + 1);
        return hit && "path" in hit && modeledTrait(hit) ? [hit] : [];
      });
      return hits.length === 1 ? { ...hits[0]!, trait: true, via: "explicit modeled trait bound through " + hits[0]!.via } : null;
    };
    // A uniquely used `Result<T, E>` parameter (or `T` itself) fixes a bare `-> T`.
    // Don't infer a concrete receiver from a bounded/method generic or multiple inputs.
    const genericReturn = (fn: SgNode, annotation: SgNode, call: SgNode, depth: number): Origin | null => {
      if (annotation.kind() !== "type_identifier" || call.field("function")?.kind() !== "identifier") return null;
      const parameter = fn.field("type_parameters")?.children().find((item) => item.field("name")?.text() === annotation.text());
      if (!parameter || parameter.field("bounds") || fn.children().some((node) => node.kind() === "where_clause")) return null;
      const parameters = fn.field("parameters")?.children().filter((node) => node.kind() === "parameter") ?? [];
      const uses = parameters.flatMap((param, index) => {
        const type = param.field("type");
        const words: string[] = type?.text().match(/\b\w+\b/g) ?? [];
        if (!words.includes(annotation.text())) return [];
        const wrapper = type?.kind() === "generic_type" ? stdType(type.field("type")) : null;
        const first = child(type?.field("type_arguments"));
        const unwrap = wrapper === "Result" || wrapper === "Option";
        return [{ index, valid: type?.text() === annotation.text() || (unwrap && first?.text() === annotation.text()), unwrap }];
      });
      if (uses.length !== 1 || !uses[0]!.valid) return null;
      const arg = callArgs(call)[uses[0]!.index];
      return originOf(arg ?? null, depth + 1, uses[0]!.unwrap);
    };

    // Follow the result, never a constructor found by searching an argument or a closure.
    function originOf(node: SgNode | null, depth = 0, unwrap = false): Origin | null {
      if (!node || depth >= 12) return null;
      if (["try_expression", "await_expression", "parenthesized_expression", "reference_expression"].includes(kind(node))) {
        return originOf(node.field("value") ?? child(node), depth + 1, unwrap || node.kind() === "try_expression");
      }
      if (node.kind() === "match_expression") {
        const arms = node.field("body")?.children().filter((arm) => arm.kind() === "match_arm") ?? [];
        const live = arms.filter((arm) => arm.field("value")?.kind() !== "return_expression");
        const results = live.map((arm) => {
          const expr = arm.field("value");
          const parts = expr?.kind() === "block" ? expr.children().filter((node) => node.isNamed()) : [];
          const value = parts.length === 1 ? parts[0]! : expr;
          const success = /^(?:Ok|Some)\(\s*([a-z_]\w*)\s*\)$/.exec(arm.field("pattern")?.text() ?? "");
          if (success && value?.kind() === "identifier" && value.text() === success[1]) return originOf(node.field("value"), depth + 1, true);
          return originOf(value, depth + 1, unwrap);
        });
        const first = results[0];
        const key = (hit: Origin) => "path" in hit ? hit.path.join("::") : hit.local;
        if (!first || !results.every((hit) => hit && key(hit) === key(first))) return null;
        return results.some((hit) => hit && "path" in hit && hit.smartPointer) ? smartPointer(first) : first;
      }
      if (node.kind() === "call_expression") {
        let callee = node.field("function");
        if (callee?.kind() === "generic_function") callee = callee.field("function");
        if (!callee) return null;
        const fn = functionFor(node, callee);
        const annotation = fn?.field("return_type");
        if (fn && annotation) {
          const returned = (!unwrap ? genericReturn(fn, annotation, node, depth) : null) ?? fromType(annotation, depth + 1, unwrap);
          if (returned) return returned;
          // A definition can have an opaque or generic Result alias. Fall back
          // to an exact workspace API's return fact, not a constructor guess.
          if (callee.kind() !== "scoped_identifier" && callee.kind() !== "field_expression") return null;
        }
        if (callee.kind() === "field_expression") {
          const method = callee.field("field")?.text() ?? "";
          const receiver = callee.field("value");
          if (["unwrap", "expect", "map_err"].includes(method)) {
            // map_err preserves the success type, but does not itself unwrap it.
            return originOf(receiver, depth + 1, unwrap || method === "unwrap" || method === "expect");
          }
          if (!fn && (method === "context" || method === "with_context") && callArgs(node).length === 1
              && hasAnyhowContext(node)) {
            // anyhow::Context changes the error, not the success type. Require a
            // known Result/Option receiver and a separate `?`/unwrap to extract it.
            const wrapper = originOf(receiver, depth + 1);
            if (wrapper && "local" in wrapper && (wrapper.local === "Result" || wrapper.local === "Option")
                && !wrapper.struct) {
              return unwrap ? originOf(receiver, depth + 1, true) : { local: "Result" };
            }
          }
          if (method === "or_else" && unwrap && !fn) {
            // Joining fallible results is safe only if both success paths resolve to
            // the same modeled type. Read the closure's result, not calls in its arguments.
            const args = callArgs(node);
            const closure = args.length === 1 && args[0]?.kind() === "closure_expression" ? args[0] : null;
            const body = closure?.field("body");
            const items = body?.kind() === "block" ? body.children().filter((item) => item.isNamed()) : null;
            const fallback = items ? (items.length === 1 ? items[0]! : null) : (body ?? null);
            if (!fallback) return null;
            const primary = originOf(receiver, depth + 1, true);
            const alternate = originOf(fallback, depth + 1, true);
            if (primary && "path" in primary && alternate && "path" in alternate
                && primary.path.join("::") === alternate.path.join("::")) {
              return { ...primary, via: `or_else success paths agree → ${primary.via}` };
            }
            return null;
          }
          const hit = originOf(receiver, depth + 1);
          if (hit && "path" in hit && (!annotation || hit.workspace)) {
            const result = modeledResult(hit, `${relativePath(hit)}::${method}`, node, unwrap);
            if (result) return result;
          }
          if (annotation) return null;
          // Builder configuration methods preserve the builder for fluent chains.
          if (hit && "path" in hit && (factOf(hit.crate).tlsMethods?.includes(method) || factOf(hit.crate).tlsBuilderPassthrough?.includes(method))) return hit;
          return null;
        }
        if (callee.kind() === "scoped_identifier") {
          const head = callee.field("path");
          const leaf = callee.field("name")?.text() ?? "";
          if (leaf === "new" && ["Arc", "Box", "Rc"].includes(stdType(head) ?? "") && callArgs(node).length === 1) {
            return smartPointer(originOf(callArgs(node)[0]!, depth + 1, unwrap));
          }
          const hit = fromType(head, depth + 1);
          if (!hit) return null;
          if (annotation && (!("path" in hit) || !hit.workspace)) return null;
          if ("local" in hit) return /^(new|default)$/.test(leaf) ? hit : null;
          const result = modeledResult(hit, `${relativePath(hit)}::${leaf}`, node, unwrap);
          if (result) return result;
          if (annotation) return null;
          const type = hit.path.at(-1) ?? "";
          if (!/^[A-Z]\w*$/.test(type)) return null;
          const security = table.get(hit.crate)!.security;
          const constructor = /^(new|default|builder(?:_\w+)?)$/.test(leaf);
          const keyMaker = /^(from_\w+|try_from|import|generate(?:_\w+)?|random(?:_\w+)?|new_random)$/.test(leaf) && isModeledKeyType(security, type);
          if (constructor || keyMaker) return { ...hit, at: node, via: "constructor " + leaf + " through " + hit.via };
        }
        if (callee.kind() === "identifier" && !valueShadows(callee, callee.text())) {
          const hit = bound(callee.text());
          if (hit) return modeledResult(hit, relativePath(hit), node, unwrap) ?? null;
        }
        return null;
      }
      if (node.kind() === "struct_expression") return fromType(node.field("name"), depth + 1);
      if (node.kind() === "self") return fromType(lookupItem(node, ["impl_item"])?.field("type"), depth + 1);
      const binding = receiverBinding(node);
      const annotation = binding?.field("type");
      if (annotation) return fromType(annotation, depth + 1, unwrap) ?? (binding?.kind() === "parameter" ? fromBound(annotation, depth + 1) : null);
      if (binding?.kind() === "let_declaration") {
        if (binding.field("pattern")?.text() === node.text()) return originOf(binding.field("value"), depth + 1, unwrap);
        return fromTuple(binding, node, depth + 1);
      }

      if (node.kind() === "field_expression") {
        const owner = originOf(node.field("value"), depth + 1);
        const field = node.field("field")?.text();
        if (!owner || !field) return null;
        if ("path" in owner) {
          const fields = factOf(owner.crate).fields?.[relativePath(owner)];
          const type = fields && Object.hasOwn(fields, field) ? fields[field] : null;
          return type && !unwrap ? {
            crate: owner.crate, path: [owner.crate, ...type.split("::")], at: owner.at,
            via: `modeled field ${relativePath(owner)}.${field} through ${owner.via}`,
          } : null;
        }
        const body = owner.struct?.field("body");
        if (field && /^\d+$/.test(field)) {
          const slots = body?.children().filter((item) => item.isNamed() && !/attribute|visibility/.test(kind(item)));
          return fromType(slots?.[Number(field)], depth + 1, unwrap);
        }
        const fieldDecl = body?.children().find((item) => item.field("name")?.text() === field);
        return fromType(fieldDecl?.field("type"), depth + 1, unwrap) ?? { local: owner.local };
      }
      return null;
    }
    const checkedType = (node: SgNode): Origin | null => {
      // The checker returns display text, not identity. Use only its outer path, with
      // in-scope bindings/shadowing; do not treat arbitrary type arguments as receivers.
      const value = typeOf?.get(node) ?? typeOf?.get(node, { partial: true });
      if (!value) return null;
      const outer = /^(?:&\s*(?:'\w+\s*)?(?:mut\s+)?)?([A-Za-z_]\w*(?:::[A-Za-z_]\w*)*)(?:\s*<[^]*>)?$/.exec(value.trim())?.[1];
      return outer ? typePath(outer, node, 0, false, false) : null;
    };

    // Managed-key requests have independent fields: a key id or message might
    // itself contain another algorithm-looking value. Only read the selected
    // expression, not the whole statement (the legacy constant matcher).
    const requestValue = (node: SgNode | null | undefined, depth = 0): SgNode | null => {
      if (!node || depth >= 8) return null;
      if (node.kind() === "identifier") {
        const binding = receiverBinding(node);
        const pattern = binding?.field("pattern");
        if (binding?.kind() === "let_declaration" && pattern?.text() === node.text()
            && !binding.children().some((part) => part.kind() === "mutable_specifier")
            && binding.range().end.index < node.range().start.index) {
          return requestValue(binding.field("value"), depth + 1);
        }
      }
      if (node.kind() === "reference_expression" || node.kind() === "type_cast_expression"
          || node.kind() === "parenthesized_expression" || node.kind() === "try_expression") {
        return requestValue(node.field("value") ?? node.children().find((part) => part.isNamed()), depth + 1);
      }
      if (node.kind() === "call_expression") {
        const callee = node.field("function");
        const args = callArgs(node);
        if (callee?.text() === "Some" && args.length === 1) return requestValue(args[0], depth + 1);
        if (callee?.kind() === "field_expression" && !args.length) {
          const method = callee.field("field")?.text();
          const receiver = callee.field("value");
          if (method === "into" || method === "try_into") return requestValue(receiver, depth + 1);
          if (method === "unwrap" && receiver?.kind() === "call_expression"
              && receiver.field("function")?.field("field")?.text() === "try_into") {
            return requestValue(receiver, depth + 1);
          }
        }
      }
      return node;
    };
    const requestField = (node: SgNode | null | undefined, name: string): SgNode | null => {
      const value = requestValue(node);
      if (value?.kind() !== "struct_expression") return null;
      const field = value.field("body")?.children().find((part) => part.kind() === "field_initializer" && part.field("field")?.text() === name);
      return field?.field("value") ?? null;
    };
    const requestAsset = (node: SgNode | null | undefined, enums: string[], names: AssetTable) => {
      const value = requestValue(node);
      if (!value) return undefined;
      if (value.kind() === "integer_literal") {
        return Object.hasOwn(names, value.text()) ? names[value.text()] : undefined;
      }
      if (value.kind() !== "identifier" && value.kind() !== "scoped_identifier") return undefined;
      const text = value.text().replace(/\s*::\s*/g, "::").replace(/^::/, "");
      const path = text.split("::");
      const imported = scopedImport(path[0]!, value);
      if (imported) path.splice(0, 1, ...imported.path);
      const variant = path.at(-1)!;
      return enums.includes(path.at(-2) ?? "") && Object.hasOwn(names, variant) ? names[variant] : undefined;
    };
    const explicitOperation = (op: CryptoOp, call: SgNode, receiverArg = 0): AssetPart => {
      const selector = op.rustAlgorithm;
      let asset = op.algorithm?.find((rule) => "fixed" in rule)?.fixed;
      if (selector) {
        const source = selector.from;
        let selected: AssetTable[string] | undefined;
        if ("arg" in source) {
          const arg = callArgs(call)[source.arg + receiverArg];
          selected = requestAsset(source.fields.reduce<SgNode | null>((node, field) => requestField(node, field), arg ?? null), selector.enums, selector.names);
          const refine = selector.refine;
          if (refine && selected && selected !== "symmetric" && selected.family === refine.family) {
            selected = requestAsset(requestField(arg, refine.field), refine.enums, refine.names) ?? selected;
          }
          const size = selector.size;
          if (size && selected && selected !== "symmetric" && selected.family === size.family) {
            const bits = requestValue(requestField(arg, size.field));
            const n = bits?.kind() === "integer_literal" && /^\d+$/.test(bits.text()) ? Number(bits.text()) : 0;
            if (Number.isSafeInteger(n) && n > 0) selected = { ...selected, key_bits: n };
          }
        } else {
          let current = call;
          const fields = new Map<string, AssetTable[string] | undefined>();
          for (let i = 0; i < 24; i++) {
            const field = current.parent();
            const next = field?.parent();
            if (field?.kind() !== "field_expression" || !field.field("value")?.equals(current)
                || next?.kind() !== "call_expression" || !next.field("function")?.equals(field)) break;
            const method = field.field("field")?.text() ?? "";
            if (source.setters.includes(method)) {
              // Last setter wins for the same field, including unresolved
              // values. Two distinct fields must agree (e.g. a legacy alias).
              fields.set(method.replace(/^set_/, ""), requestAsset(callArgs(next)[0], selector.enums, selector.names));
            }
            if (method === "send") {
              if (!fields.size) selected = selector.defaultOnSend;
              break;
            }
            current = next;
          }
          const values = [...fields.values()];
          if (values.length && values.every((value) => value === values[0])) selected = values[0];
        }
        if (selected === "symmetric") return { family: "symmetric", protocol: op.protocol ?? null, proposed: "out_of_scope" };
        asset = selected;
      }
      if (op.scope === "symmetric") return { family: "symmetric", protocol: op.protocol ?? null, proposed: "out_of_scope" };
      return {
        ...(asset ? { family: asset.family, algorithm: asset.algorithm, parameters: asset.parameters ?? null, key_bits: asset.key_bits } : {}),
        protocol: op.protocol ?? null,
        function: asset?.function ?? op.function ?? "other",
        ...(op.managed ? { proposed: "needs_validation", blockers: [op.managed, ...(!asset && op.note ? [op.note] : [])] } : {}),
      };
    };

    const uses: RustUse[] = [];
    const lookalikes: RustFileScan["lookalikes"] = [];
    const make = (call: SgNode, part: Partial<RustUse>, token = rustCallToken(call)): RustUse => {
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
      } else if (use.proposed === "needs_validation" && !part.proposed && use.family !== "unknown" && use.algorithm && typeof use.key_bits === "number") use.proposed = "confirmable";
      else if (use.proposed === "needs_validation" && use.family !== "unknown" && use.key_bits === null && !use.blockers.length) use.blockers.push("key size is not shown in code (decided by the key material, which is not read)");
      else if (use.proposed === "needs_validation" && use.family === "unknown" && !use.blockers.length) use.blockers.push("the algorithm is not fixed by this call");
      return use;
    };

    let callees: ReturnType<typeof callGraph>["callees"] | undefined;
    function resolvedWorkspaceCall(call: SgNode, token: SgNode | null, method: string | null) {
      let fn: SgNode | null = null;
      // Avoid launching whole-workspace Rust call-graph resolution in consumers that
      // already have nominal origin evidence from an import or an annotation.
      if (own && table.has(own.crate)) {
        try {
          const edges = ((callees ??= callGraph("rust").callees).get(call) ?? []).filter(({ site }) => site.equals(call));
          if (edges.length > 1) return null;
          if (edges.length === 1 && ["direct", "method"].includes(edges[0]!.via)) fn = declared(edges[0]!.node, ["function_item"]);
        } catch { /* definition evidence can still stand */ }
      }
      fn ??= declared(exactDefinition(token), ["function_item"]);
      const name = fn?.field("name")?.text();
      if (!fn || !name) return null;
      const impl = fn.parent()?.parent();
      let target: PathHit | null = null;
      if (impl?.kind() === "impl_item") {
        if (impl.field("trait")) return null; // no arbitrary trait method based on a familiar receiver
        const receiver = fromType(impl.field("type"), 0);
        if (receiver && "path" in receiver && receiver.workspace &&
            workspace.library(fn.getRoot().relativeFilename())?.crate === receiver.crate) {
          target = { ...receiver, path: [...receiver.path, name], via: "resolved workspace call and receiver declaration" };
        }
      } else if (!method) target = workspacePath(fn);
      if (!target) return null;
      const api = target.path.join("::");
      return workspaceMethods.has(api) || pathFacts.has(api) ? target : null;
    }

    const groupFields = new Set([...table.values()].flatMap(({ fact }) => Object.values(fact.tlsGroupFields ?? {})));
    if (groupFields.size) {
      for (const field of root.findAll({ rule: { kind: "field_initializer" } })) {
        const token = field.field("field");
        const value = field.field("value");
        if (!token || !value || !groupFields.has(token.text())) continue;
        const literal = field.parent()?.parent();
        if (literal?.kind() !== "struct_expression") continue;
        const hit = fromType(literal.field("name"), 0);
        if (!hit || "local" in hit) continue;
        const type = relativePath(hit);
        const fact = factOf(hit.crate);
        const groupField = fact.tlsGroupFields?.[type];
        if (groupField !== token.text()) continue;
        const path = [...hit.path, groupField];
        const { skip, ...asset } = assetOf(fact, path, value.text());
        if (skip) continue;
        uses.push(make(literal, {
          ...asset, api: path.join("::"), what: `${groupField}: ${value.text().slice(0, 120)}`,
          operation: "tls-config", protocol: "TLS", function: "key_exchange",
          typeEvidence: { how: `group configuration field on a type resolved through ${hit.via}`, type, crate: hit.crate, probes: { path: "resolved" } },
        }, token));
      }
    }

    for (const call of root.findAll({ rule: { kind: "call_expression" } })) {
      let callee = call.field("function");
      if (callee?.kind() === "generic_function") callee = callee.field("function");
      if (!callee) continue;
      const fn = enclosingFn(call);
      const around = (call.ancestors().find((ancestor) => ancestor.kind() === "let_declaration" || ancestor.kind() === "expression_statement") ?? call).text().slice(0, 600);

      /**
       * Classify the resolved path by its exact call fact first, never by a bare/suffix match.
       * Crate exclusions and algorithm evidence still come from the Rust model. For calls
       * without a fact, keep the name heuristic and its key-type guard on conversions.
       */
      const emitPath = (hit: PathHit, leaf: string, what: string, method: string | null = null) => {
        const security = table.get(hit.crate)?.security;
        const fact = factOf(hit.crate);
        if (!security) return;
        const type = hit.path.length >= 2 ? hit.path[hit.path.length - 2]! : null;
        const api = hit.path.join("::").replace(/^::/, "");
        const methodFact = workspaceMethods.get(api);
        let op = pathFacts.get(api) ?? (hit.workspace || fact.exactOps ? methodFact : undefined);
        const guard = op?.rustArgType;
        let operandEvidence = "";
        if (guard) {
          /** Nominal provenance only: a checker display name alone does not establish an overload. */
          const operand = originOf(callArgs(call)[guard.arg] ?? null);
          const fromImport = leaf === "from" && scopedImport("From", call);
          const shadowsFrom = leaf === "from" && (lexicalItem("From", call, typeItems)
            || (fromImport && !["core::convert::From", "std::convert::From"].includes(fromImport.path.filter(Boolean).join("::"))));
          if (shadowsFrom || !operand || !("path" in operand) || operand.trait || operand.smartPointer
              || operand.crate !== hit.crate || relativePath(operand) !== guard.type
              || /\bas\b/.test(callee?.field("path")?.text() ?? "")) op = undefined;
          else operandEvidence = `; argument ${guard.arg} resolves to ${operand.crate}::${guard.type} through ${operand.via}`;
        }
        if ((hit.workspace || fact.exactOps) && !op) return;
        const { skip, ...rest } = op?.algorithm?.length === 0
          ? { skip: false, family: "unknown", algorithm: null, key_bits: null, function: "other" as const, blockers: op.note ? [op.note] : [] }
          : fact.exactOps && op
          ? explicitOperation(op, call, !method && op === methodFact ? 1 : 0)
          : assetOf(fact, hit.path, around, call.text());
        if (skip) return;
        const operation = op?.operation ?? pathOperation(leaf, type);
        // A binary decoding call may construct key material (e.g. a compressed
        // curve point) even when its type isn't a named key in the model.
        if (!op && operation === "key-import" && /^(from_|try_from$)/.test(leaf) && !/^from_(slice|bytes)$/.test(leaf)
            && type && /^[A-Z]/.test(type) && !isModeledKeyType(security, type)) return;
        const symmetric = rest.family === "HMAC" || op?.scope === "symmetric";
        const fixed = hit.workspace ? op?.algorithm?.find((rule) => "fixed" in rule)?.fixed : undefined;
        uses.push(make(call, { ...rest, ...(fixed ? { family: fixed.family, algorithm: fixed.algorithm, parameters: fixed.parameters ?? null, key_bits: fixed.key_bits } : {}),
          ...(hit.workspace && op ? { function: fixed?.function ?? op.function ?? rest.function, protocol: op.protocol ?? rest.protocol ?? null } : {}),
          ...(op?.protocol ? { protocol: op.protocol } : {}),
          api, what, method, operation, ...(symmetric ? { proposed: "out_of_scope" as const } : {}), typeEvidence: { how: `path resolved through ${hit.via}${operandEvidence}`, type, crate: hit.crate, probes: hit.workspace ? { path: "resolved", workspace: "resolved" } : { path: "resolved" } } }));
      };

      if (callee.kind() === "scoped_identifier") {
        const text = callee.text().replace(/\s+/g, " ");
        const leaf = callee.field("name")?.text() ?? "";
        const typed = fromType(callee.field("path"), 0);
        if (typed && !("local" in typed)) {
          // A qualified trait clause names a different dispatch contract from an
          // inherent API. The local model does not get to override it.
          if (!typed.workspace || !/\bas\b/.test(callee.field("path")?.text() ?? "")) {
            emitPath({ ...typed, path: [...typed.path, leaf] }, leaf, `${ident(text) ?? leaf}(..)`);
          }
        }
        else if (pathLeaves.has(leaf) || modeledMethods.has(leaf)) {
          const hit = resolvedWorkspaceCall(call, callee.field("name"), null);
          if (hit) emitPath(hit, leaf, `${ident(text) ?? leaf}(..)`);
        }
        continue;
      }

      if (callee.kind() === "identifier") {
        const name = callee.text();
        const direct = (own && table.has(own.crate) && pathLeaves.has(name)) || scopedImport(name, callee)
          ? resolvedWorkspaceCall(call, callee, null) : null;
        if (direct) { emitPath(direct, name, `${name}(..)`); continue; }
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
      const heuristic = Object.hasOwn(METHOD_OP, method) ? METHOD_OP[method] : undefined;
      if (!heuristic && !modeledMethods.has(method) && !tlsMethods.has(method)) continue;
      const receiver = callee.field("value");
      if (!receiver) continue;
      let origin: Origin | null = null;
      try { origin = originOf(receiver) ?? checkedType(receiver); }
      catch { /* an unavailable probe is not evidence */ }
      if (origin && "local" in origin) {
        if (modeledMethods.has(method)) {
          const hit = resolvedWorkspaceCall(call, callee.field("field"), method);
          if (hit) emitPath(hit, method, `.${method}()`, method);
        }
        continue;
      }
      if (origin) {
        if (origin.trait) {
          const trait = origin.path.at(-1) ?? "";
          if ((heuristic === "sign" && trait.endsWith("Signer")) || (heuristic === "verify" && trait.endsWith("Verifier"))) {
            uses.push(make(call, {
              api: [...origin.path, method].join("::"), what: `.${method}()`, method, operation: heuristic, function: "signature",
              typeEvidence: { how: origin.via, type: trait, crate: origin.crate, probes: {} },
              blockers: ["The bound fixes the operation, but the implementing type decides the algorithm"],
            }));
          }
          continue;
        }
        const op = factFor(origin, method);
        const tls = factOf(origin.crate).tlsMethods?.includes(method);
        const type = origin.path.at(-1) ?? null;
        const security = table.get(origin.crate)!.security;
        const fact = factOf(origin.crate);
        // A module/type being modeled does not make every .verify() a signature operation.
        if (!op && (origin.workspace || fact.exactOps)) continue;
        if (!op && !tls && (!heuristic || !isModeledKeyType(security, type))) continue;
        const path = [...origin.path, method];
        const { skip, ...rest } = op?.algorithm?.length === 0
          ? { skip: false, family: "unknown", algorithm: null, key_bits: null, function: "other" as const, blockers: op.note ? [op.note] : [] }
          : op && fact.exactOps ? explicitOperation(op, call) : assetOf(fact, path, around + "\n" + origin.at.text().slice(0, 400), call.text());
        if (skip && !op && !tls) continue;
        const fixed = op?.algorithm?.find((rule) => "fixed" in rule)?.fixed;
        uses.push(make(call, {
          ...rest,
          ...(fixed ? { family: fixed.family, algorithm: fixed.algorithm, parameters: fixed.parameters ?? null, key_bits: fixed.key_bits } : {}),
          ...(op && !fact.exactOps ? { function: fixed?.function ?? op.function ?? rest.function ?? "other", protocol: op.protocol ?? rest.protocol ?? null } : {}),
          ...(tls ? { function: "key_exchange", protocol: "TLS", blockers: ["TLS setting: the key exchange and certificate algorithms are negotiated at connection time, not fixed in this code"] } : {}),
          ...(op?.scope === "symmetric" ? { proposed: "out_of_scope" as const } : {}),
          api: path.join("::"), what: "." + method + "()", method, operation: op?.operation ?? (tls ? "tls-config" : heuristic!),
          typeEvidence: { how: "receiver resolved through " + origin.via, type: origin.path.slice(1).join("::"), crate: origin.crate, probes: origin.workspace ? { workspace: "resolved" } : {} },
        }));
        continue;
      }
      if (modeledMethods.has(method)) {
        const hit = resolvedWorkspaceCall(call, callee.field("field"), method);
        if (hit) { emitPath(hit, method, `.${method}()`, method); continue; }
      }
      const target = functionFor(call, callee);
      if (target?.kind() === "function_item") continue;
      if (LOOKALIKE.has(method) || (NEEDS_TYPE.has(method) && cratesHere.length)) {
        const token = rustCallToken(call);
        lookalikes.push({ ...loc(token), column: token.range().start.column + 1, name: method, reason: "receiver type did not resolve to a modeled crate's type" });
      }
    }

    if ([...table.values()].some(({ fact }) => fact.typeSelections?.length)) {
      for (const impl of root.findAll({ rule: { kind: "impl_item" } })) {
        const trait = impl.field("trait");
        if (!trait) continue;
        const origin = fromType(trait, 0);
        if (!origin || !("path" in origin)) continue;
        for (const selection of factOf(origin.crate).typeSelections ?? []) {
          if (relativePath(origin) !== selection.trait) continue;
          const item = impl.field("body")?.children().find((node) =>
            node.kind() === "type_item" && node.field("name")?.text() === selection.item);
          const value = item?.field("type");
          if (!value) continue;
          const constructor = fromType(value, 0);
          const arg = constructor && "path" in constructor && constructor.crate === origin.crate
            ? child(constructor.at.field("type_arguments")) : null;
          const group = arg && fromType(arg, 0);
          const constructorPath = constructor && "path" in constructor ? relativePath(constructor) : "";
          const groups = selection.groups && Object.hasOwn(selection.groups, constructorPath)
            ? selection.groups[constructorPath] : undefined;
          const groupPath = group && "path" in group && group.crate === origin.crate ? relativePath(group) : "";
          const asset = groups && Object.hasOwn(groups, groupPath) ? groups[groupPath] : undefined;
          uses.push(make(trait, {
            api: `${origin.path.join("::")}::${selection.item}`,
            what: `type ${selection.item} = ${value.text().slice(0, 160)}`,
            operation: selection.operation,
            function: selection.function,
            protocol: selection.protocol,
            ...(asset ? { family: asset.family, algorithm: asset.algorithm, parameters: asset.parameters ?? null, key_bits: asset.key_bits } : {}),
            typeEvidence: { how: `associated type selected by an implementation of the trait resolved through ${origin.via}`, type: impl.field("type")?.text() ?? null, crate: origin.crate, probes: {} },
            blockers: [asset ? "This implementation selects an algorithm; it does not execute a key exchange" : "The implementation selects the exchange type; its algorithm was not resolved"],
          }));
        }
      }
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
    const models = [...new Set([
      ...imports.map((entry) => table.get(entry.crate)!.library),
      ...uses.flatMap(({ typeEvidence }) => typeEvidence.crate ? [table.get(typeEvidence.crate)!.library] : []),
    ])].sort();
    const unmodeled = [...notModeled].map(([crate, line]) => ({ crate, line }));
    if (!imports.length && !uses.length && !headers.length && !lookalikes.length && !markers.length && !unmodeled.length) return null;
    return JSON.parse(JSON.stringify({ file, imports, uses, headers, lookalikes, markers: markers.slice(0, 40), probes, models, notModeled: unmodeled })) as RustFileScan;
  }

  return { reexports, scan };
}
