/**
 * Gaps the crypto inventory's Rust pass leaves on OpenSK-shaped wasefire calls. Pure: a `.rs`
 * source and the crate facts in, uses out. No `codemod/*` import, so the fixture tests run
 * without the engine.
 *
 * The inventory matches a curve only when `P256` / `P384` is in the call path or the statement.
 * OpenSK writes it on a type instead: `struct SecretKey(Private<P256>)`, then `Private::generate()`
 * and `self.0.sign(..)` inside an `impl` of that type. This pass reads that generic argument from
 * a field, a tuple field, a `let` annotation, a parameter, or a function return type in the same
 * file. One hop: a `let` initialized by a same-file function takes that function's return type.
 *
 * `Shared::new` and a path or method `shared` on an ECDH API are key-agreement. `public` and
 * `export` on a modeled key type are key-export; the inventory never emits them (`METHOD_OP`).
 *
 * A call through an OpenSK trait (`Ecdsa`, `EcSecretKey`, `Ecdh`, `Ed25519`) is not followed.
 * The impl in this file is. The call site in another crate is not.
 */
import type { LibrarySecurity, RustCrate } from "../../security-facts/1/src/types.ts";

export type CurveName = "P-256" | "P-384";

/** One call this pass classified. The fields `scanRust` puts on a use, so a scan can be patched. */
export interface RustGapUse {
  file: string;
  line: number;
  column: number;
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
  proposed: "confirmable" | "needs_validation";
  blockers: string[];
  typeEvidence: { how: string; type: string | null; crate: string | null; probes: Record<string, string> };
}

/** A curve the engine's `types` / `symbols` already read, keyed by the call's line. Syntax fills the rest. */
export interface CurveHint {
  curve: CurveName;
  how: string;
}

const TRACKED_METHOD = new Set(["sign", "try_sign", "sign_prehash", "verify", "verify_prehash", "public", "export", "shared", "generate", "import", "new"]);
/** Methods the inventory drops. A scan that already has the line is not given a second use. */
const ADD_METHOD = new Set(["public", "export", "shared"]);

interface Binding {
  local: string;
  path: string[];
}
interface FieldType {
  index: number;
  name: string | null;
  text: string;
}
interface StructDef {
  name: string;
  fields: FieldType[];
}
interface FnDef {
  name: string;
  start: number;
  end: number;
  params: { name: string; text: string }[];
  returnText: string | null;
  implType: string | null;
}
interface LetDef {
  name: string;
  line: number;
  at: number;
  end: number;
  text: string | null;
  initCallee: string | null;
  fnStart: number;
}
interface FileIndex {
  bindings: Map<string, Binding>;
  structs: Map<string, StructDef>;
  fns: FnDef[];
  lets: LetDef[];
}

/** `P384` before `P256` so a name that contains both does not take the shorter one. */
export function curveIn(text: string): CurveName | null {
  if (/\b(?:Software)?P384(?:Ecdsa|Ecdh)?\b/.test(text)) return "P-384";
  if (/\b(?:Software)?P256(?:Ecdsa|Ecdh)?\b/.test(text)) return "P-256";
  return null;
}

const curveToken = (curve: CurveName) => (curve === "P-384" ? "P384" : "P256");

/** Comments and string bodies become spaces, so indexes and line numbers stay the source's. */
function mask(source: string): string {
  const out = source.split("");
  let i = 0;
  const blank = (from: number, to: number) => {
    for (let j = from; j < to; j++) if (out[j] !== "\n") out[j] = " ";
  };
  while (i < source.length) {
    const c = source[i]!;
    const n = source[i + 1];
    if (c === "/" && n === "/") {
      const end = source.indexOf("\n", i);
      blank(i, end < 0 ? source.length : end);
      i = end < 0 ? source.length : end;
      continue;
    }
    if (c === "/" && n === "*") {
      const end = source.indexOf("*/", i + 2);
      blank(i, end < 0 ? source.length : end + 2);
      i = end < 0 ? source.length : end + 2;
      continue;
    }
    if (c === '"') {
      let j = i + 1;
      while (j < source.length && source[j] !== "\n") {
        if (source[j] === "\\") j += 2;
        else if (source[j] === '"') {
          j++;
          break;
        } else j++;
      }
      blank(i + 1, Math.max(i + 1, j - (source[j - 1] === '"' ? 1 : 0)));
      i = j;
      continue;
    }
    if (c === "'") {
      let j = i + 1;
      while (j < source.length && source[j] !== "\n" && source[j] !== "'") j += source[j] === "\\" ? 2 : 1;
      if (source[j] === "'") j++;
      blank(i + 1, j);
      i = j;
      continue;
    }
    i++;
  }
  return out.join("");
}

function lineAt(source: string, index: number): number {
  let line = 1;
  for (let i = 0; i < index && i < source.length; i++) if (source[i] === "\n") line++;
  return line;
}

function matchDelim(text: string, open: number, left: string, right: string): number {
  let depth = 0;
  for (let i = open; i < text.length; i++) {
    if (text[i] === left) depth++;
    else if (text[i] === right) {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function splitTop(body: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < body.length; i++) {
    const c = body[i];
    if (c === "<" || c === "(" || c === "[" || c === "{") depth++;
    else if (c === ">" || c === ")" || c === "]" || c === "}") depth = Math.max(0, depth - 1);
    else if (c === "," && depth === 0) {
      parts.push(body.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(body.slice(start));
  return parts.map((part) => part.trim()).filter(Boolean);
}

function stripVis(text: string): string {
  return text.replace(/^(?:pub(?:\([^)]*\))?\s+)+/, "").trim();
}

/** `Result<Private<P256>, Error>` → `Private<P256>`. `Self` stays `Self`. */
function unwrapType(text: string): string {
  let body = text.replace(/^[&*]+\s*(?:mut\s+)?/, "").trim();
  const wrapped = /^(?:Result|Option)\s*<\s*([\s\S]+)\s*>$/.exec(body);
  if (wrapped) {
    const inner = splitTop(wrapped[1]!)[0] ?? wrapped[1]!;
    body = inner.trim();
  }
  return body;
}

/** The type name a `use` binds: `Private<P256>` and `ecdh::Private<P256>` are both `Private`. */
function typeBase(text: string): string | null {
  const body = unwrapType(text);
  const path = /^([A-Za-z_]\w*(?:::[A-Za-z_]\w*)*)/.exec(body);
  if (!path) return null;
  const segments = path[1]!.split("::");
  return segments[segments.length - 1] ?? null;
}

function typePath(text: string): string[] | null {
  const body = unwrapType(text);
  const path = /^([A-Za-z_]\w*(?:::[A-Za-z_]\w*)*)/.exec(body);
  return path ? path[1]!.split("::") : null;
}

/** Bindings a `use` tree introduces. Same shape as the inventory's reader, kept here so this file does not load it. */
function useBindings(text: string): Binding[] {
  const out: Binding[] = [];
  const body = text.replace(/\s+/g, " ").replace(/^.*?use /, "").replace(/;$/, "").trim();
  const walk = (source: string, prefix: string[]) => {
    const part = source.trim();
    const brace = part.indexOf("{");
    if (brace >= 0 && part.endsWith("}")) {
      const head = part.slice(0, brace).replace(/::$/, "").trim();
      const pre = [...prefix, ...head.split("::").filter(Boolean)];
      const inner = part.slice(brace + 1, -1);
      let depth = 0;
      let start = 0;
      for (let i = 0; i <= inner.length; i++) {
        const ch = inner[i];
        if (ch === "{") depth++;
        else if (ch === "}") depth--;
        else if ((ch === "," && depth === 0) || i === inner.length) {
          const item = inner.slice(start, i).trim();
          if (item) walk(item, pre);
          start = i + 1;
        }
      }
      return;
    }
    const match = /^(.*?)(?: as ([A-Za-z_]\w*))?$/.exec(part);
    if (!match) return;
    const segments = match[1]!.split("::").map((segment) => segment.trim()).filter(Boolean);
    if (!segments.length) return;
    if (segments[segments.length - 1] === "self") segments.pop();
    if (segments[segments.length - 1] === "*") return;
    const path = [...prefix, ...segments];
    out.push({ local: match[2] ?? path[path.length - 1]!, path });
  };
  walk(body, []);
  return out;
}

function indexFile(masked: string): FileIndex {
  const bindings = new Map<string, Binding>();
  for (const match of masked.matchAll(/(?:^|\n)\s*(?:pub(?:\([^)]*\))?\s+)?use\s+[^;]+;/g)) {
    for (const binding of useBindings(match[0]!)) bindings.set(binding.local, binding);
  }
  const structs = new Map<string, StructDef>();
  for (const match of masked.matchAll(/\bstruct\s+([A-Za-z_]\w*)\b[^{;(]*?(\(|\{)/g)) {
    const name = match[1]!;
    const open = match.index! + match[0].length - 1;
    const left = masked[open]!;
    const right = left === "(" ? ")" : "}";
    const close = matchDelim(masked, open, left, right);
    if (close < 0) continue;
    const body = masked.slice(open + 1, close);
    const fields: FieldType[] = [];
    if (left === "(") {
      splitTop(body).forEach((part, index) => fields.push({ index, name: null, text: stripVis(part) }));
    } else {
      splitTop(body).forEach((part, index) => {
        const named = /^(?:pub(?:\([^)]*\))?\s+)?([A-Za-z_]\w*)\s*:\s*([\s\S]+)$/.exec(part);
        if (named) fields.push({ index, name: named[1]!, text: named[2]!.trim() });
      });
    }
    structs.set(name, { name, fields });
  }
  const impls: { type: string; start: number; end: number }[] = [];
  for (const match of masked.matchAll(/\bimpl\b(?:\s*<[^>{]*>)?\s*([^{;]+?)\s*\{/g)) {
    const header = match[1] ?? "";
    const forName = /\bfor\s+([A-Za-z_]\w*)/.exec(header);
    const names = header.match(/[A-Za-z_]\w*/g) ?? [];
    const type = forName?.[1] ?? names.filter((item) => item !== "impl").pop();
    if (!type) continue;
    const open = match.index! + match[0].length - 1;
    const close = matchDelim(masked, open, "{", "}");
    if (close < 0) continue;
    impls.push({ type, start: match.index!, end: close });
  }
  const fns: FnDef[] = [];
  for (const match of masked.matchAll(/\bfn\s+([A-Za-z_]\w*)\s*(?:<[^>(]*>\s*)?\(/g)) {
    const name = match[1]!;
    const open = match.index! + match[0].length - 1;
    const close = matchDelim(masked, open, "(", ")");
    if (close < 0) continue;
    const params = splitTop(masked.slice(open + 1, close)).flatMap((part) => {
      const cleaned = part.replace(/\s+/g, " ").trim();
      if (!cleaned || /^(?:&?\s*mut\s+)?self$/.test(cleaned) || cleaned === "&self" || cleaned === "&mut self") return [];
      const named = /^(?:mut\s+)?([A-Za-z_]\w*)\s*:\s*([\s\S]+)$/.exec(cleaned);
      return named ? [{ name: named[1]!, text: named[2]!.trim() }] : [];
    });
    const after = masked.slice(close + 1, close + 400);
    const ret = /^\s*->\s*([^{;]+?)(?:\bwhere\b|\{|;)/.exec(after);
    const brace = masked.indexOf("{", close);
    const semi = masked.indexOf(";", close);
    if (brace < 0 || (semi >= 0 && semi < brace)) continue;
    const end = matchDelim(masked, brace, "{", "}");
    if (end < 0) continue;
    const impl = impls.find((item) => match.index! >= item.start && match.index! <= item.end);
    fns.push({ name, start: match.index!, end, params, returnText: ret ? unwrapType(ret[1]!.trim()) : null, implType: impl?.type ?? null });
  }
  const lets: LetDef[] = [];
  for (const fn of fns) {
    const body = masked.slice(fn.start, fn.end);
    for (const match of body.matchAll(/\blet\s+(?:mut\s+)?([A-Za-z_]\w*)\s*(?::\s*([^=;]+?))?\s*=\s*([^;]*);/g)) {
      const init = match[3] ?? "";
      const callee = /^([A-Za-z_]\w*)\s*\(/.exec(init.trim());
      const at = fn.start + match.index!;
      lets.push({
        name: match[1]!,
        line: lineAt(masked, at),
        at,
        end: at + match[0].length,
        text: match[2] ? unwrapType(match[2].trim()) : null,
        initCallee: callee?.[1] ?? null,
        fnStart: fn.start,
      });
    }
  }
  return { bindings, structs, fns, lets };
}

function expand(segments: string[], index: FileIndex, crates: Set<string>): { crate: string; path: string[] } | null {
  if (crates.has(segments[0]!)) return { crate: segments[0]!, path: segments };
  const binding = index.bindings.get(segments[0]!);
  if (!binding || !crates.has(binding.path[0]!)) return null;
  return { crate: binding.path[0]!, path: [...binding.path, ...segments.slice(1)] };
}

function assetOf(fact: RustCrate, path: string, around: string): { family: string; algorithm: string | null; parameters: string | null; key_bits: number | null; function: string; note: string | null } | "skip" | null {
  const full = path;
  if (fact.notPublicKey && new RegExp(fact.notPublicKey).test(full)) return "skip";
  if (fact.kind === "fixed" && fact.asset) {
    return { family: fact.asset.family, algorithm: fact.asset.algorithm, parameters: fact.asset.parameters ?? null, key_bits: fact.asset.key_bits, function: fact.asset.function ?? "other", note: fact.note };
  }
  const text = `${full} ${around}`;
  for (const constant of fact.constants ?? []) {
    if (!new RegExp(constant.pattern).test(text)) continue;
    const asset = constant.asset;
    return { family: asset.family, algorithm: asset.algorithm, parameters: asset.parameters ?? null, key_bits: asset.key_bits, function: asset.function ?? "other", note: constant.note ?? null };
  }
  if (fact.kind === "multi" || fact.constants?.length) return { family: "unknown", algorithm: null, parameters: null, key_bits: null, function: "other", note: fact.note };
  return null;
}

interface FoundCall {
  at: number;
  line: number;
  token: number;
  callee: string;
  method: string | null;
  receiver: string | null;
  leaf: string;
  segments: string[];
  statement: string;
  fn: FnDef | null;
}

function callsOf(masked: string, fns: FnDef[]): FoundCall[] {
  const found: FoundCall[] = [];
  const pattern = /([A-Za-z_]\w*(?:::[A-Za-z_]\w*)+|(?:[A-Za-z_]\w*)(?:\s*\.\s*(?:[A-Za-z_]\w*|\d+))+)\s*\(/g;
  for (const match of masked.matchAll(pattern)) {
    const callee = match[1]!.replace(/\s+/g, "");
    const at = match.index!;
    if (/\bfn\s+$/.test(masked.slice(Math.max(0, at - 8), at))) continue;
    let method: string | null = null;
    let receiver: string | null = null;
    let segments: string[];
    let leaf: string;
    if (callee.includes(".")) {
      const parts = callee.split(".");
      method = parts.pop() ?? "";
      receiver = parts.join(".");
      if (!method || !TRACKED_METHOD.has(method) || /^\d+$/.test(method)) continue;
      leaf = method;
      segments = [];
    } else {
      segments = callee.split("::");
      leaf = segments[segments.length - 1]!;
      if (!TRACKED_METHOD.has(leaf) && !/^(generate|sign|verify|shared|import|new|public|export)/.test(leaf)) continue;
    }
    const fn = fns.find((item) => at >= item.start && at <= item.end) ?? null;
    const open = at + match[0].length - 1;
    const close = matchDelim(masked, open, "(", ")");
    const statement = masked.slice(at, close < 0 ? Math.min(masked.length, at + 200) : close + 1).replace(/\s+/g, " ");
    const token = method ? at + match[1]!.lastIndexOf(method) : at;
    found.push({ at, line: lineAt(masked, token), token, callee, method, receiver, leaf, segments, statement, fn });
  }
  return found;
}

function fieldOf(struct: StructDef, receiver: string): FieldType | null {
  const tuple = /^self\.(\d+)$/.exec(receiver);
  if (tuple) return struct.fields.find((field) => field.index === Number(tuple[1]) && field.name === null) ?? null;
  const named = /^self\.([A-Za-z_]\w*)$/.exec(receiver);
  if (named) return struct.fields.find((field) => field.name === named[1]) ?? null;
  return null;
}

interface CurveAt {
  curve: CurveName;
  how: string;
  typeText: string;
}

function curveFromText(text: string, how: string): CurveAt | null {
  const curve = curveIn(text);
  return curve ? { curve, how, typeText: unwrapType(text) } : null;
}

/** The curve written on a type in this file, not on the call. Null when the file does not say. */
function curveOfCall(call: FoundCall, index: FileIndex, calledType: string | null): CurveAt | null {
  const inStatement = curveFromText(call.statement, "curve in the call statement");
  if (inStatement) return inStatement;
  const holding = index.lets.find((item) => item.text && call.at >= item.at && call.at <= item.end);
  if (holding?.text) {
    const hit = curveFromText(holding.text, `syntax: let ${holding.name} is ${holding.text.replace(/\s+/g, " ")}`);
    if (hit) return hit;
  }
  const fn = call.fn;
  const implType = fn?.implType ?? null;
  const struct = implType ? index.structs.get(implType) : undefined;
  if (call.receiver && struct) {
    const field = fieldOf(struct, call.receiver);
    if (field) {
      const hit = curveFromText(field.text, `syntax: ${field.name === null ? `tuple field ${field.index}` : `field ${field.name}`} of ${implType} is ${field.text.replace(/\s+/g, " ")}`);
      if (hit) return hit;
    }
  }
  if (call.receiver && fn && /^[A-Za-z_]\w*$/.test(call.receiver)) {
    const param = fn.params.find((item) => item.name === call.receiver);
    if (param) {
      const hit = curveFromText(param.text, `syntax: parameter ${param.name} is ${unwrapType(param.text).replace(/\s+/g, " ")}`);
      if (hit) return hit;
    }
    const lets = index.lets.filter((item) => item.fnStart === fn.start && item.name === call.receiver && item.line <= call.line);
    const annotated = lets.filter((item) => item.text).pop();
    if (annotated?.text) {
      const hit = curveFromText(annotated.text, `syntax: let ${annotated.name} is ${annotated.text.replace(/\s+/g, " ")}`);
      if (hit) return hit;
    }
    const init = lets.filter((item) => item.initCallee).pop();
    const target = init?.initCallee ? index.fns.find((item) => item.name === init.initCallee && item.returnText && curveIn(item.returnText)) : undefined;
    if (target?.returnText) {
      const hit = curveFromText(target.returnText, `syntax: let ${init!.name} initialized by ${target.name}, whose return type is ${target.returnText.replace(/\s+/g, " ")}`);
      if (hit) return hit;
    }
  }
  if (!call.receiver && calledType && fn?.returnText) {
    const ret = fn.returnText;
    const retBase = typeBase(ret);
    if (retBase === calledType || (retBase === "Self" && struct)) {
      const fromReturn = curveFromText(ret, `syntax: return type of ${fn.name} is ${ret.replace(/\s+/g, " ")}`);
      if (fromReturn && retBase === calledType) return fromReturn;
    }
  }
  if (!call.receiver && calledType && struct) {
    const matched = struct.fields.filter((field) => typeBase(field.text) === calledType && curveIn(field.text));
    const curves = new Set(matched.map((field) => curveIn(field.text)));
    if (matched.length && curves.size === 1) {
      const field = matched[0]!;
      return curveFromText(field.text, `syntax: impl ${implType} ${field.name === null ? `tuple field ${field.index}` : `field ${field.name}`} is ${field.text.replace(/\s+/g, " ")}`);
    }
  }
  if (call.receiver === null) {
    const args = call.statement;
    const argReceivers = [...args.matchAll(/&?\s*(self\.\d+|self\.[A-Za-z_]\w*)/g)].map((match) => match[1]!.replace(/\s+/g, ""));
    if (struct) {
      const hits = argReceivers.flatMap((receiver) => {
        const field = fieldOf(struct, receiver);
        return field ? [curveFromText(field.text, `syntax: argument ${receiver} is ${field.text.replace(/\s+/g, " ")}`)].filter((item): item is CurveAt => Boolean(item)) : [];
      });
      const curves = new Set(hits.map((hit) => hit.curve));
      if (hits.length && curves.size === 1) return hits[0]!;
    }
  }
  return null;
}

function operationOf(leaf: string, path: string, family: string): string {
  if ((leaf === "new" || leaf === "shared") && (/ecdh/.test(path) || family === "ECDH")) return "key-agreement";
  if (leaf === "public" || leaf === "export") return "key-export";
  if (/^verify/.test(leaf)) return "verify";
  if (/^(sign|try_sign)/.test(leaf)) return "sign";
  if (/^(generate|random)/.test(leaf)) return "keygen";
  return "other";
}

/**
 * Classifies the wasefire-shaped calls in one file. A curve the engine already read (`hints`)
 * wins; otherwise the curve is the generic argument of a type declared in this file.
 */
export function classifyRustSource(file: string, source: string, libraries: readonly LibrarySecurity[], hints?: ReadonlyMap<number, CurveHint>): RustGapUse[] {
  const table = new Map<string, { fact: RustCrate; library: string }>();
  for (const library of libraries) if (library.rust) table.set(library.rust.crate, { fact: library.rust, library: library.library.name });
  const masked = mask(source);
  const index = indexFile(masked);
  const uses: RustGapUse[] = [];
  for (const call of callsOf(masked, index.fns)) {
    let resolved: { crate: string; path: string[] } | null = null;
    let typeText: string | null = null;
    if (call.segments.length) {
      resolved = expand(call.segments, index, new Set(table.keys()));
    } else if (call.receiver && call.fn) {
      const struct = call.fn.implType ? index.structs.get(call.fn.implType) : undefined;
      const field = struct ? fieldOf(struct, call.receiver) : null;
      const annotated = index.lets.filter((item) => item.fnStart === call.fn!.start && item.name === call.receiver && item.text && item.line <= call.line).pop()?.text ?? null;
      const init = index.lets.filter((item) => item.fnStart === call.fn!.start && item.name === call.receiver && item.initCallee && item.line <= call.line).pop();
      const hopped = init?.initCallee ? index.fns.find((item) => item.name === init.initCallee)?.returnText ?? null : null;
      const declared = field?.text ?? call.fn.params.find((item) => item.name === call.receiver)?.text ?? annotated ?? hopped;
      if (declared) {
        typeText = unwrapType(declared);
        const segments = typePath(declared);
        if (segments) resolved = expand(segments, index, new Set(table.keys())) ?? expand([segments[segments.length - 1]!], index, new Set(table.keys()));
      }
    }
    if (!resolved) continue;
    const fact = table.get(resolved.crate);
    if (!fact) continue;
    const calledType = call.segments.length >= 2 ? call.segments[call.segments.length - 2]! : typeBase(typeText ?? "");
    const syntactic = curveOfCall(call, index, calledType);
    const hint = hints?.get(call.line);
    const curve = hint?.curve ?? syntactic?.curve ?? null;
    const how = hint?.how ?? syntactic?.how ?? (call.method ? "syntax: receiver type in this file" : "path resolved through a use import");
    const around = `${call.statement} ${curve ? curveToken(curve) : ""}`.trim();
    const path = [...resolved.path, ...(call.method ? [call.method] : [])].join("::");
    const asset = assetOf(fact.fact, path, around);
    if (!asset || asset === "skip") continue;
    if (call.method && (call.method === "public" || call.method === "export" || call.method === "shared") && asset.family === "unknown" && !curve) continue;
    const operation = operationOf(call.leaf, path, asset.family);
    let blockers = asset.note ? [asset.note] : [];
    if (curve) blockers = blockers.map((item) => item.replaceAll("curve default: absent", `curve from declared type (${how})`));
    if (syntactic?.how && !hint) blockers.push(syntactic.how);
    else if (hint) blockers.push(hint.how);
    const knownSize = asset.family !== "unknown" && asset.algorithm && typeof asset.key_bits === "number";
    uses.push({
      file,
      line: call.line,
      // SgNode.range() columns count Unicode scalars, not JS code units or UTF-8 bytes.
      column: [...source.slice(source.lastIndexOf("\n", call.token - 1) + 1, call.token)].length + 1,
      api: path,
      operation,
      what: call.method ? `.${call.method}()` : `${call.callee}(..)`,
      method: call.method,
      inFunction: call.fn?.name ?? "<anonymous>",
      family: asset.family,
      algorithm: asset.algorithm,
      parameters: asset.parameters,
      key_bits: asset.key_bits,
      function: operation === "key-agreement" ? "key_exchange" : asset.function,
      protocol: null,
      proposed: knownSize ? "confirmable" : "needs_validation",
      blockers,
      typeEvidence: { how, type: typeText ?? calledType, crate: resolved.crate, probes: { syntax: how } },
    });
  }
  return uses;
}

const FILLABLE = new Set(["unknown", "ECDSA", "ECDH", "EC"]);

function sameCall(use: { line: number; column?: number; api: string; method: string | null }, hit: RustGapUse): boolean {
  if (use.line !== hit.line || (use.column !== undefined && use.column !== hit.column)) return false;
  if (use.method && hit.method) return use.method === hit.method;
  const leaf = use.api.split("::").pop();
  return Boolean(leaf) && hit.api.endsWith(`::${leaf}`);
}

/** Patches a `scanRust` result: curve from the declared type, key-agreement, and the methods the inventory dropped. */
export function applyRustGaps<T extends { file: string; uses: Array<{ line: number; column?: number; api: string; operation: string; method: string | null; family: string; algorithm: string | null; parameters: string | null; key_bits: number | null; function: string; proposed: string; blockers: string[]; typeEvidence: { how: string; type: string | null; crate: string | null; probes: Record<string, string> } }> }>(
  scan: T,
  source: string,
  libraries: readonly LibrarySecurity[],
  hints?: ReadonlyMap<number, CurveHint>,
): T {
  const found = classifyRustSource(scan.file, source, libraries, hints);
  for (const use of scan.uses) {
    const hit = found.find((item) => sameCall(use, item));
    if (!hit) continue;
    if (hit.operation === "key-agreement" && use.operation === "other") {
      use.operation = "key-agreement";
      if (!use.function || use.function === "other") use.function = "key_exchange";
    }
    if (use.key_bits == null && hit.key_bits != null && FILLABLE.has(use.family) && hit.family !== "unknown") {
      use.family = hit.family;
      use.algorithm = hit.algorithm;
      use.parameters = hit.parameters;
      use.key_bits = hit.key_bits;
      use.function = hit.function;
      if (use.proposed === "needs_validation") use.proposed = "confirmable";
      use.blockers = use.blockers.filter((item) => !/key size is not shown|curve default: absent|not named next to the call/.test(item));
      if (hit.typeEvidence.how) use.blockers.push(hit.typeEvidence.how);
      use.typeEvidence = { ...use.typeEvidence, how: `${use.typeEvidence.how}; ${hit.typeEvidence.how}`, type: use.typeEvidence.type ?? hit.typeEvidence.type, crate: use.typeEvidence.crate ?? hit.typeEvidence.crate };
    }
  }
  for (const hit of found) {
    const dropped = (hit.method && ADD_METHOD.has(hit.method)) || hit.api.endsWith("::shared") || (hit.operation === "key-agreement" && hit.api.endsWith("::new"));
    if (!dropped) continue;
    if (scan.uses.some((use) => sameCall(use, hit))) continue;
    scan.uses.push(hit);
  }
  return scan;
}
