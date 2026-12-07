/**
 * Receiver-method matches (`key.sign()`, `x.encrypt()`): a class of this repository is not a
 * crypto call. A parameter whose type is a modeled library type is, classified by that type's
 * facts (needs validation when the facts do not fix the algorithm). A type that does not resolve
 * is left as it was. No `codemod/*` import: the fixture tests call this, and `receiver-scan.ts`
 * feeds it what `types` and `symbols().definition` resolved.
 */
import type { Asset, CryptoOp, LibrarySecurity } from "../../security-facts/1/src/types.ts";

/** Method names that read as signing or encryption on a value, whatever the value is. */
export const RECEIVER_METHODS = new Set([
  "sign", "verify", "encrypt", "decrypt", "generateKey", "generateKeyPair", "generateKeyPairSync",
  "signJwt", "verifyJwt", "signToken", "verifyToken", "verifySignature", "createSign", "createVerify",
]);

const STEM = /^(sign|verify|encrypt|decrypt|generateKey|generate_key|decapsulate|encapsulate|exchange)/;

const DEFAULT_FUNCTION: Record<string, string> = {
  sign: "signature", verify: "signature", "jwt-sign": "signature", "jwt-verify": "signature", "cert-verify": "signature",
  "key-agreement": "key_exchange", kem: "key_exchange", encrypt: "public_key_encryption", decrypt: "public_key_encryption",
};

const SKIP_TYPE = new Set([
  "None", "str", "bytes", "int", "float", "bool", "list", "dict", "tuple", "set", "object",
  "Optional", "Union", "Any", "List", "Dict", "Tuple", "Sequence", "Mapping", "Iterable", "Callable",
  "string", "number", "boolean", "void", "undefined", "null", "Promise", "Array", "Buffer", "Uint8Array",
]);

/** What the receiver of a method call resolved to. */
export type ReceiverKind = "local" | "modeled" | "unknown";

/**
 * `drop`: a class or interface of this repository. `finding`: a modeled library type whose facts
 * cover this method. `unconfirmed`: a modeled library type, but this method is not in its facts
 * (leave the lookalike). `unchanged`: the type did not resolve.
 */
export function receiverAction(kind: ReceiverKind, matched: boolean): "drop" | "finding" | "unconfirmed" | "unchanged" {
  if (kind === "local") return "drop";
  if (kind === "modeled") return matched ? "finding" : "unconfirmed";
  return "unchanged";
}

/** A method a model lists on a value (`Wallet().signMessage`), or one of the lookalike names. */
export function isReceiverMethod(name: string, libraries: readonly LibrarySecurity[] = []): boolean {
  if (RECEIVER_METHODS.has(name)) return true;
  if (!STEM.test(name)) return false;
  for (const library of libraries) {
    for (const op of library.crypto ?? []) {
      const cut = op.api.lastIndexOf(").");
      if (cut >= 0 && op.api.slice(cut + 2).split(".").at(-1) === name) return true;
    }
  }
  return false;
}

/** Identifiers in a type annotation, skipping builtins (`Optional[Ed25519PrivateKey]` → that class). */
export function annotationNames(type: string): string[] {
  const bare = type.trim().replace(/^['"]|['"]$/g, "");
  return [...new Set([...bare.matchAll(/[A-Za-z_][\w]*/g)].map((match) => match[0]!).filter((name) => !SKIP_TYPE.has(name)))];
}

function apiMatches(pattern: string, api: string): boolean {
  if (pattern === api) return true;
  if (!pattern.includes("*")) return false;
  const want = pattern.split(".");
  const got = api.split(".");
  return want.length === got.length && want.every((segment, index) => segment === "*" || segment === got[index]);
}

export function modeledModule(module: string, libraries: readonly LibrarySecurity[]): LibrarySecurity | null {
  let best: { library: LibrarySecurity; module: string } | null = null;
  for (const library of libraries) {
    for (const name of library.library.modules) {
      if (module === name || module.startsWith(`${name}.`) || module.startsWith(`${name}/`)) {
        if (!best || name.length > best.module.length) best = { library, module: name };
      }
    }
  }
  return best?.library ?? null;
}

/** A modeled library type's method, when `module` is that library and `typeName` is one of its declared types. */
export interface DeclaredHit {
  library: LibrarySecurity;
  /** As the facts write it: `Wallet().signMessage`. */
  api: string;
  /** With the top-level module: `ethers.Wallet().signMessage`. */
  fullPath: string;
  op: CryptoOp;
}

export function matchDeclared(libraries: readonly LibrarySecurity[], typeName: string, method: string, module: string | null): DeclaredHit | null {
  if (!module || !typeName || !method) return null;
  const library = modeledModule(module, libraries);
  if (!library?.types) return null;
  const top = library.library.modules.find((name) => module === name || module.startsWith(`${name}.`) || module.startsWith(`${name}/`))!;
  const rest = module.startsWith(`${top}.`) ? module.slice(top.length + 1) : module.startsWith(`${top}/`) ? module.slice(top.length + 1) : "";
  for (const [api, names] of Object.entries(library.types)) {
    if (!names.includes(typeName)) continue;
    const path = api.replace(/\(\)(\.[A-Za-z_][\w]*)*$/, "");
    if (rest && !path.startsWith(rest) && !rest.endsWith(path.split(".").pop()!)) continue;
    const methodApi = `${api}.${method}`;
    const op = (library.crypto ?? []).find((fact) => fact.api === methodApi || apiMatches(fact.api, methodApi));
    if (!op) continue;
    return { library, api: methodApi, fullPath: `${top}.${methodApi}`, op };
  }
  return null;
}

export interface DeclaredDraft {
  family: string;
  algorithm: string | null;
  parameters: string | null;
  key_bits: number | null;
  function: string | null;
  proposed: "confirmable" | "needs_validation" | "out_of_scope";
  blockers: string[];
  how: string;
}

/** The model's fixed algorithm, or needs-validation when the type is known and the algorithm is not. */
export function draftFromOp(op: CryptoOp): DeclaredDraft {
  if (op.scope === "symmetric") {
    return { family: "symmetric", algorithm: null, parameters: null, key_bits: null, function: op.function ?? null, proposed: "out_of_scope", blockers: [], how: op.note ?? "outside a public-key inventory" };
  }
  const fixed = op.algorithm?.find((rule): rule is { fixed: Asset } => "fixed" in rule);
  const blockers: string[] = [];
  let family = "unknown";
  let algorithm: string | null = null;
  let parameters: string | null = null;
  let key_bits: number | null = null;
  let fn = op.function ?? DEFAULT_FUNCTION[op.operation] ?? null;
  let how = "receiver type is a modeled library type; the algorithm is not fixed at this call";
  if (fixed) {
    family = fixed.fixed.family;
    algorithm = fixed.fixed.algorithm;
    parameters = fixed.fixed.parameters ?? null;
    key_bits = fixed.fixed.key_bits;
    if (fixed.fixed.function) fn = fixed.fixed.function;
    how = `${op.api.split("(")[0]} fixes the algorithm`;
  } else if (op.note) blockers.push(op.note);
  let proposed: DeclaredDraft["proposed"] = "needs_validation";
  if (family !== "unknown" && algorithm && fn && typeof key_bits === "number") proposed = "confirmable";
  else if (family !== "unknown" && key_bits === null) blockers.push("key size is not shown in code (decided by the key material, which is not read)");
  else if (!blockers.length) blockers.push(how);
  return { family, algorithm, parameters, key_bits, function: fn, proposed, blockers, how };
}

/** A classified call, in the shape `finalize` reads. Reach is filled by the scan when the engine answers. */
export interface DeclaredUse {
  file: string;
  line: number;
  api: string;
  operation: string;
  callee: string;
  resolution: { status: string; module: string; imported: string; via: "declared-type"; definedAt: { file: string; line: number } };
  function: string | null;
  family: string;
  algorithm: string | null;
  parameters: string | null;
  key_bits: number | null;
  protocol: string | null;
  algorithmSource: { how: string };
  proposed: DeclaredDraft["proposed"];
  blockers: string[];
  reach: { status: string; from: string; functions: unknown[]; entries: unknown[] };
}

export function buildDeclaredUse(file: string, line: number, method: string, hit: DeclaredHit, inFunction: string | null, definedAtLine: number): DeclaredUse {
  const draft = draftFromOp(hit.op);
  return {
    file,
    line,
    api: `${hit.library.library.name}.${hit.api}`,
    operation: hit.op.operation,
    callee: method,
    resolution: { status: "module", module: hit.library.library.modules[0] ?? hit.library.library.name, imported: hit.api, via: "declared-type", definedAt: { file, line: definedAtLine } },
    function: draft.function,
    family: draft.family,
    algorithm: draft.algorithm,
    parameters: draft.parameters,
    key_bits: draft.key_bits,
    protocol: hit.op.protocol ?? null,
    algorithmSource: { how: draft.how },
    proposed: draft.proposed,
    blockers: draft.blockers,
    reach: { status: "unknown", from: inFunction ?? "<module>", functions: [], entries: [] },
  };
}

export interface ScriptLookalike {
  line: number;
  name: string;
  reason: string;
}

/**
 * Same-file reading of a JavaScript or TypeScript fixture, for tests without the engine. The
 * workflow uses `symbols().definition` and `types()` (`receiver-scan.ts`) and the same decision.
 * An unresolved receiver stays a lookalike: that is what the inventory does today.
 */
export function classifyJsSource(file: string, source: string, libraries: readonly LibrarySecurity[]): { uses: DeclaredUse[]; lookalikes: ScriptLookalike[] } {
  const local = new Set<string>();
  for (const match of source.matchAll(/(?:class|interface|enum)\s+([A-Za-z_$][\w$]*)/g)) local.add(match[1]!);
  const imported = new Map<string, { module: string; exported: string }>();
  for (const match of source.matchAll(/import\s+(?:type\s+)?\{([^}]+)\}\s+from\s+["']([^"']+)["']/g)) {
    const module = match[2]!;
    for (const part of match[1]!.split(",")) {
      const alias = /^\s*([A-Za-z_$][\w$]*)\s+as\s+([A-Za-z_$][\w$]*)/.exec(part);
      const plain = /^\s*([A-Za-z_$][\w$]*)/.exec(part);
      if (alias) imported.set(alias[2]!, { module, exported: alias[1]! });
      else if (plain) imported.set(plain[1]!, { module, exported: plain[1]! });
    }
  }
  const uses: DeclaredUse[] = [];
  const lookalikes: ScriptLookalike[] = [];
  const boundBefore = (index: number, name: string): string | null => {
    const before = source.slice(0, index);
    let type: string | null = null;
    const param = new RegExp(`function\\s+[A-Za-z_$][\\w$]*\\s*\\(([^)]*\\b${name}\\s*:\\s*([A-Za-z_$][\\w$]*))`, "g");
    for (const hit of before.matchAll(param)) type = hit[2] ?? type;
    const made = new RegExp(`(?:const|let|var)\\s+${name}\\s*(?::\\s*([A-Za-z_$][\\w$]*))?\\s*=\\s*new\\s+([A-Za-z_$][\\w$]*)`, "g");
    for (const hit of before.matchAll(made)) type = hit[1] ?? hit[2] ?? type;
    return type;
  };
  for (const match of source.matchAll(/(?<![\w$])([A-Za-z_$][\w$]*)\s*\.\s*([A-Za-z_$][\w$]*)\s*\(/g)) {
    const recv = match[1]!;
    const method = match[2]!;
    if (!isReceiverMethod(method, libraries)) continue;
    const line = source.slice(0, match.index ?? 0).split("\n").length;
    const type = recv === "this" ? [...local][0] ?? null : boundBefore(match.index ?? 0, recv);
    let kind: ReceiverKind = "unknown";
    let module: string | null = null;
    let typeName = type ?? "";
    if (type && local.has(type)) kind = "local";
    else if (recv === "this" && local.size) kind = "local";
    else if (type && imported.has(type)) {
      const imp = imported.get(type)!;
      module = imp.module;
      typeName = imp.exported;
      kind = modeledModule(module, libraries) ? "modeled" : "unknown";
    }
    const hit = kind === "modeled" ? matchDeclared(libraries, typeName, method, module) : null;
    const action = receiverAction(kind, Boolean(hit));
    if (action === "drop") continue;
    if (action === "finding" && hit) {
      uses.push(buildDeclaredUse(file, line, method, hit, null, line));
      continue;
    }
    lookalikes.push({ line, name: method, reason: kind === "modeled" ? "receiver type is a modeled library type; this method is not in its facts" : "method call on a value whose type did not resolve" });
  }
  return { uses, lookalikes };
}
