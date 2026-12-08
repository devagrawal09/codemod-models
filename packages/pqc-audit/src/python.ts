/**
 * The Python pass of the public-key inventory. Pure: a `.py` source and the PyPI models' crypto
 * facts in, uses out, in the same shape the JavaScript pass gives `finalize`. No `codemod/*`
 * import, so the fixture tests run without the engine.
 *
 * Imports are matched the way the facts are written (security-facts-1): an Api path is the import
 * path without its top-level name, so `import jwt as j` / `from jwt import encode` /
 * `rsa.generate_private_key` reach the same path. `{ arg, option }` is the parameter, by keyword or
 * by position (`arg: -1` is keyword-only); an option list walks into a dict literal. `{ absent,
 * default }` applies only when none of those arguments is passed. An omitted argument is the
 * library default. A passed value that is not a literal does not take it.
 *
 * Reach is unknown here. The workflow's scan (`python-scan.ts`) fills it when `callGraph("python")`
 * and `entryPoints("python")` answer, and leaves it unknown when they do not.
 *
 * A method on a parameter (`key.sign()`) is a library call only when the annotation names a type
 * the model declares and that name is imported from the library. A class defined in this file is
 * not. A receiver with no annotation is left unmatched.
 */
import { absentFillsSize, sizeDefault } from "../../crypto-inventory/1/src/defaults.ts";
import { ALGORITHM_ALLOWLIST, CURVES, JWA, KEY_TYPES, WEBCRYPTO } from "../../crypto-inventory/1/src/vocab.ts";
import type { AlgorithmRule, Arg, Asset, AssetTable, CryptoOp, LibrarySecurity, Vocabulary } from "../../security-facts/1/src/types.ts";
import { annotationNames, isReceiverMethod, matchDeclared, type DeclaredHit } from "./receivers.ts";

/** One argument of a call, as written. */
export interface PyValue {
  kind: "string" | "number" | "name" | "list" | "dict" | "record" | "none" | "other";
  text?: string;
  items?: PyValue[];
  entries?: { key: string; value: PyValue }[];
}

export interface PyArg {
  /** Keyword name, or null for a positional argument. */
  name: string | null;
  /** Position among positional arguments, or null for a keyword. */
  index: number | null;
  value: PyValue;
}

/** A call the reader found, before facts are applied. The engine scan may fill unresolved values. */
export interface ExtractedCall {
  line: number;
  /** Callee text, `jwt.encode` or `key.sign`. */
  callee: string;
  args: PyArg[];
  /** Function around the call, or null at module level. */
  inFunction: string | null;
  /** Import the callee resolved through, when the reader could. */
  importLine: number | null;
  /** Full import path (`jwt.encode`, `cryptography.hazmat...generate_private_key`), or null. */
  fullPath: string | null;
  /** Api of the call that made the receiver (`...generate_private_key`), for `receiver.method`. */
  makerPath: string | null;
  makerLine: number | null;
  /** A modeled receiver shape established by semantic lookup (e.g. a narrowed type). */
  receiverType?: string;
  /** A semantic receiver origin, or null if the value behind the receiver could not be proved. */
  receiverOrigin?: string | null;
  /** Exact modeled origin of a workspace function's return, when its returns agree. */
  returned?: PythonOrigin & { via?: "forwarded-receiver"; maker?: PythonOrigin };
  /** `declared-type` when the receiver's annotation names a modeled library type. */
  via?: string;
}

interface PythonOrigin {
  path: string;
  args: PyArg[];
  file: string;
  line: number;
}

/** A name's annotation (`key: Ed25519PrivateKey`), for a method on that name. */
export interface PyAnnotation {
  name: string;
  type: string;
  inFunction: string | null;
  line: number;
}

export interface Extracted {
  file: string;
  calls: ExtractedCall[];
  /** Classes defined in this file. A receiver annotated with one is not a library key. */
  classes?: string[];
  annotations?: PyAnnotation[];
}

/** One classified call. The fields `finalize` reads off a JavaScript use. */
export interface PyUse {
  file: string;
  line: number;
  api: string;
  operation: string;
  callee: string | null;
  resolution: { status: string; module?: string; imported?: string; via?: string; definedAt?: { file: string; line: number } };
  function: string | null;
  family: string;
  algorithm: string | null;
  parameters: string | null;
  key_bits: number | null;
  protocol: string | null;
  algorithmSource: { how: string; libraryDefault?: string; keyOrigin?: { file: string; line: number; api: string } };
  proposed: "confirmable" | "needs_validation" | "rejected" | "out_of_scope";
  blockers: string[];
  reach: { status: string; from: string; functions: unknown[]; entries: unknown[] };
}

export interface PyScan {
  file: string;
  uses: PyUse[];
  notInApiTable: { api: string; file: string; line: number }[];
  models: string[];
}

const DEFAULT_FUNCTION: Record<string, string> = {
  sign: "signature", verify: "signature", "jwt-sign": "signature", "jwt-verify": "signature", "cert-verify": "signature",
  "key-agreement": "key_exchange", kem: "key_exchange", encrypt: "public_key_encryption", decrypt: "public_key_encryption",
};

const curveTable = (): AssetTable => Object.fromEntries(Object.entries(CURVES).map(([name, curve]) => [name, { family: "ECDH", algorithm: `ECDH ${curve.parameters}`, ...curve, function: "key_exchange" as const }]));

function tableOf(names: Vocabulary): AssetTable {
  if (typeof names !== "string") return names;
  if (names === "jwa") return JWA;
  if (names === "webcrypto") return WEBCRYPTO;
  if (names === "node-key-type") return KEY_TYPES;
  return curveTable();
}

function lookup(table: AssetTable, value: string): Asset | "symmetric" | null {
  if (Object.hasOwn(table, value)) return table[value]!;
  const lower = value.toLowerCase();
  for (const [key, entry] of Object.entries(table)) if (key.toLowerCase() === lower) return entry;
  return null;
}

function apiMatches(pattern: string, api: string): boolean {
  if (pattern === api) return true;
  if (!pattern.includes("*")) return false;
  const want = pattern.split(".");
  const got = api.split(".");
  return want.length === got.length && want.every((segment, index) => segment === "*" || segment === got[index]);
}

const allow = (value: string | null): string | null => (value === null ? null : ALGORITHM_ALLOWLIST.test(value) ? value : "[not allowlisted]");

/* ------------------------------------------------------------------------------------------------ */
/* Reader: imports, calls, assignments. Enough for aliases, from-imports and attribute access.      */
/* ------------------------------------------------------------------------------------------------ */

interface Stmt {
  line: number;
  indent: number;
  text: string;
}

/** Statements, joining a parenthesized or backslash-continued line. Comments and strings stay intact. */
function statements(source: string): Stmt[] {
  const out: Stmt[] = [];
  let i = 0;
  let line = 1;
  let start = 1;
  let indent = 0;
  let counting = true;
  let buf = "";
  let depth = 0;
  let quote: "'" | '"' | null = null;
  let triple = false;
  let comment = false;
  const flush = () => {
    const text = buf.trim();
    if (text) out.push({ line: start, indent, text });
    buf = "";
    counting = true;
    indent = 0;
  };
  while (i < source.length) {
    const c = source[i]!;
    if (c === "\n") {
      line += 1;
      if (comment) comment = false;
      if (!quote && depth === 0 && !buf.endsWith("\\")) flush();
      else buf += "\n";
      start = buf ? start : line;
      i += 1;
      continue;
    }
    if (comment) {
      i += 1;
      continue;
    }
    if (counting && (c === " " || c === "\t")) {
      indent += c === "\t" ? 8 : 1;
      i += 1;
      continue;
    }
    if (counting) {
      counting = false;
      if (!buf) start = line;
    }
    if (!quote && c === "#") {
      comment = true;
      i += 1;
      continue;
    }
    if (quote) {
      if (c === "\\" && !triple) {
        buf += c + (source[i + 1] ?? "");
        i += 2;
        continue;
      }
      if (triple && source.startsWith(quote + quote + quote, i)) {
        buf += quote + quote + quote;
        i += 3;
        quote = null;
        triple = false;
        continue;
      }
      if (!triple && c === quote) quote = null;
      buf += c;
      i += 1;
      continue;
    }
    const prefixed = /[rRuUbBfF]/.test(source[i - 1] ?? "") && /[A-Za-z0-9_]/.test(source[i - 2] ?? " ") ? false : /^[rRuUbBfF]{0,2}['"]/.test(source.slice(Math.max(0, i - 2), i + 1));
    if ((c === "'" || c === '"') && (i === 0 || !/[A-Za-z0-9_]/.test(source[i - 1] ?? "") || prefixed)) {
      // A prefix sits before the quote; the quote is `c` only when we are on it.
    }
    if (c === "'" || c === '"') {
      const prev = source[i - 1] ?? "";
      if (!/[A-Za-z0-9_]/.test(prev) || /[rRuUbBfF]/.test(prev)) {
        quote = c;
        triple = source.startsWith(c + c + c, i);
        buf += triple ? c + c + c : c;
        i += triple ? 3 : 1;
        continue;
      }
    }
    if (c === "(" || c === "[" || c === "{") depth += 1;
    else if (c === ")" || c === "]" || c === "}") depth = Math.max(0, depth - 1);
    buf += c;
    i += 1;
  }
  flush();
  return out;
}

interface Binding {
  module: string;
  /** `"*"` for `import m` / `import m as x`: attributes extend the module path. Else the exported name. */
  exported: string;
  line: number;
}

interface Assignment {
  name: string;
  line: number;
  inFunction: string | null;
  /** The call this name was assigned from, when the right-hand side is a call. */
  call: number | null;
  value: PyValue;
}

function splitTop(text: string, sep: string): string[] {
  const parts: string[] = [];
  let buf = "";
  let depth = 0;
  let quote: string | null = null;
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (quote) {
      buf += c;
      if (c === "\\" ) { buf += text[i + 1] ?? ""; i += 1; continue; }
      if (c === quote) quote = null;
      continue;
    }
    if (c === "'" || c === '"') { quote = c; buf += c; continue; }
    if (c === "(" || c === "[" || c === "{") depth += 1;
    else if (c === ")" || c === "]" || c === "}") depth = Math.max(0, depth - 1);
    if (c === sep && depth === 0) { parts.push(buf.trim()); buf = ""; continue; }
    buf += c;
  }
  if (buf.trim()) parts.push(buf.trim());
  return parts;
}

function unquote(text: string): string | null {
  const body = text.trim().replace(/^[rRuUbBfF]+/, "");
  const q = body[0];
  if ((q !== "'" && q !== '"') || !body.endsWith(q) || body.length < 2) return null;
  const triple = body.startsWith(q + q + q);
  const inner = triple ? body.slice(3, -3) : body.slice(1, -1);
  if (!triple && inner.includes(q)) return null;
  return inner.replace(/\\n/g, "\n").replace(/\\t/g, "\t").replace(/\\'/g, "'").replace(/\\"/g, '"').replace(/\\\\/g, "\\");
}

function parseValue(text: string): PyValue {
  const raw = text.trim();
  if (!raw || raw === "..." ) return { kind: "other" };
  if (raw === "None") return { kind: "none" };
  if (/^-?\d+$/.test(raw)) return { kind: "number", text: raw };
  const str = unquote(raw);
  if (str !== null && !raw.replace(/^[rRuUbBfF]+/, "").startsWith(raw.trim()[0] + raw.trim()[0] + raw.trim()[0])) return { kind: "string", text: str };
  if (str !== null && !str.includes("{")) return { kind: "string", text: str };
  if (raw.startsWith("[") && raw.endsWith("]")) return { kind: "list", items: splitTop(raw.slice(1, -1), ",").filter(Boolean).map(parseValue) };
  if (raw.startsWith("{") && raw.endsWith("}") && raw.includes(":")) {
    const entries = splitTop(raw.slice(1, -1), ",").filter(Boolean).flatMap((pair) => {
      const cut = splitTop(pair, ":");
      if (cut.length < 2) return [];
      const key = unquote(cut[0]!) ?? (/^[A-Za-z_]\w*$/.test(cut[0]!) ? cut[0]! : null);
      if (key === null) return [];
      return [{ key, value: parseValue(cut.slice(1).join(":")) }];
    });
    return { kind: "dict", entries };
  }
  if (/^[A-Za-z_]\w*$/.test(raw)) return { kind: "name", text: raw };
  const attr = /^(?:[A-Za-z_]\w*\.)*([A-Za-z_]\w*)\(\s*\)$/.exec(raw) ?? /^[A-Za-z_]\w*(?:\.[A-Za-z_]\w*)+$/.exec(raw);
  if (attr) return { kind: "name", text: attr[1] ?? raw.split(".").pop()! };
  const record = /^([A-Za-z_]\w*(?:\.[A-Za-z_]\w*)*)\(([\s\S]+)\)$/.exec(raw);
  if (record) {
    const args = parseArgs(record[2]!);
    if (args.length && args.every(({ name }) => name !== null) &&
        new Set(args.map(({ name }) => name)).size === args.length)
      return { kind: "record", text: record[1], entries: args.map(({ name, value }) => ({ key: name!, value })) };
  }
  return { kind: "other", text: raw.slice(0, 80) };
}

function parseArgs(inner: string): PyArg[] {
  const args: PyArg[] = [];
  let positional = 0;
  for (const part of splitTop(inner, ",")) {
    if (!part || part === "*" || part === "/") continue;
    const kw = /^([A-Za-z_]\w*)\s*=\s*([\s\S]+)$/.exec(part);
    if (kw && !part.startsWith("**")) args.push({ name: kw[1]!, index: null, value: parseValue(kw[2]!) });
    else args.push({ name: null, index: positional++, value: parseValue(part) });
  }
  return args;
}

/** The `(` of a call, and the callee text before it. Skips a `def` / `class` header. */
function callsIn(text: string, baseLine: number) {
  const out: { callee: string; args: string; line: number; start: number; end: number; receiver: number | null }[] = [];
  const closes = new Map<number, number>();
  let quote: string | null = null;
  let triple = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (quote) {
      if (c === "\\" && !triple) { i += 1; continue; }
      if (triple && text.startsWith(quote + quote + quote, i)) { i += 2; quote = null; triple = false; continue; }
      if (!triple && c === quote) quote = null;
      continue;
    }
    if (c === "'" || c === '"') {
      const prev = text[i - 1] ?? "";
      if (!/[A-Za-z0-9_]/.test(prev) || /[rRuUbBfF]/.test(prev)) {
        quote = c;
        triple = text.startsWith(c + c + c, i);
        if (triple) i += 2;
      }
      continue;
    }
    if (c !== "(") continue;
    let j = i - 1;
    while (j >= 0 && /\s/.test(text[j]!)) j -= 1;
    const end = j + 1;
    while (j >= 0 && /[A-Za-z0-9_.]/.test(text[j]!)) j -= 1;
    const suffix = text.slice(j + 1, end);
    let receiver: number | null = null;
    if (/^\.[A-Za-z_]\w*$/.test(suffix)) {
      while (j >= 0 && /\s/.test(text[j]!)) j -= 1;
      receiver = closes.get(j) ?? null;
      if (receiver !== null) j = out[receiver]!.start - 1;
    }
    const callee = text.slice(j + 1, end).replace(/\s/g, "");
    if (!callee || /^(if|while|for|with|return|assert|elif|except)$/.test(callee)) continue;
    let depth = 1;
    let k = i + 1;
    let q: string | null = null;
    let t3 = false;
    for (; k < text.length && depth; k++) {
      const d = text[k]!;
      if (q) {
        if (d === "\\" && !t3) { k += 1; continue; }
        if (t3 && text.startsWith(q + q + q, k)) { k += 2; q = null; t3 = false; continue; }
        if (!t3 && d === q) q = null;
        continue;
      }
      if (d === "'" || d === '"') { q = d; t3 = text.startsWith(d + d + d, k); if (t3) k += 2; continue; }
      if (d === "(") depth += 1;
      else if (d === ")") depth -= 1;
    }
    if (depth) continue;
    const line = baseLine + text.slice(0, i).split("\n").length - 1;
    closes.set(k - 1, out.length);
    out.push({ callee, args: text.slice(i + 1, k - 1), line, start: j + 1, end: k, receiver });
    // Keep scanning the argument text: any positional or keyword argument may contain a call.
  }
  return out;
}

interface Scope {
  bindings: Map<string, Binding>;
  assigns: Assignment[];
  makers?: Map<ExtractedCall, ExtractedCall>;
}

function bindingOf(name: string, scope: Scope, line: number, fn: string | null): Assignment | Binding | null {
  const local = [...scope.assigns].reverse().find((item) => item.name === name && item.line < line && item.inFunction === fn);
  if (local) return local;
  return scope.bindings.get(name) ?? [...scope.assigns].reverse().find((item) => item.name === name && item.line < line && item.inFunction === null) ?? null;
}

/** A local record already available to the reader must not be replaced by one of its scalar fields. */
export function hasLocalRecord(arg: PyArg, call: ExtractedCall, scope: Scope): boolean {
  if (arg.value.kind !== "name" || !arg.value.text) return false;
  const bound = bindingOf(arg.value.text, scope, call.line, call.inFunction);
  return !!bound && "value" in bound && (bound.value.kind === "dict" || bound.value.kind === "record");
}

/** Parameter annotations on a `def` header (`key: Ed25519PrivateKey`). */
function paramTypes(header: string): { name: string; type: string }[] {
  const open = header.indexOf("(");
  const close = header.lastIndexOf(")");
  if (open < 0 || close <= open) return [];
  const out: { name: string; type: string }[] = [];
  for (const part of splitTop(header.slice(open + 1, close), ",")) {
    const trimmed = part.trim();
    if (!trimmed || trimmed === "*" || trimmed === "/" || trimmed.startsWith("*")) continue;
    const match = /^([A-Za-z_]\w*)\s*:\s*(.+)$/.exec(trimmed);
    if (!match) continue;
    const type = match[2]!.replace(/\s*=\s*[\s\S]*$/, "").trim();
    if (type) out.push({ name: match[1]!, type });
  }
  return out;
}

/** Read imports, assignments and calls. Assignments of a name to a call are linked after the calls exist. */
export function extractPython(file: string, source: string): Extracted & { scope: Scope } {
  const bindings = new Map<string, Binding>();
  const assigns: Assignment[] = [];
  const calls: ExtractedCall[] = [];
  const classes: string[] = [];
  const annotations: PyAnnotation[] = [];
  const fns: { name: string; indent: number }[] = [];
  const fnAt = (indent: number) => {
    while (fns.length && fssafe(fns, indent)) fns.pop();
    return fns.at(-1)?.name ?? null;
  };
  const fssafe = (stack: { indent: number }[], indent: number) => stack.length > 0 && indent <= stack.at(-1)!.indent;
  let callId = 0;
  const chains = new Map<number, number>();
  for (const stmt of statements(source)) {
    const head = stmt.text.replace(/\s+/g, " ").trim();
    const fn = fnAt(stmt.indent);
    const def = /^(?:async\s+)?def\s+([A-Za-z_]\w*)/.exec(head);
    if (def) {
      while (fns.length && fns.at(-1)!.indent >= stmt.indent) fns.pop();
      fns.push({ name: def[1]!, indent: stmt.indent });
      for (const param of paramTypes(head)) annotations.push({ name: param.name, type: param.type, inFunction: def[1]!, line: stmt.line });
      continue;
    }
    const cls = /^class\s+([A-Za-z_]\w*)/.exec(head);
    if (cls) {
      classes.push(cls[1]!);
      continue;
    }
    const imported = /^import\s+(.+)$/.exec(head);
    const from = /^from\s+(\.*)([\w.]+)\s+import\s+(.+)$/.exec(head);
    if (imported) {
      for (const item of splitTop(imported[1]!, ",")) {
        const alias = /^(.*?)\s+as\s+([A-Za-z_]\w*)$/.exec(item);
        const module = (alias ? alias[1]! : item).trim();
        if (!module || module.startsWith(".")) continue;
        const local = alias ? alias[2]! : module.split(".")[0]!;
        bindings.set(local, { module: alias ? module : local, exported: "*", line: stmt.line });
      }
      continue;
    }
    if (from) {
      if (from[1]) continue;
      const module = from[2]!;
      // statements() has already joined the lines and removed comments. The grouping belongs
      // to the import list, not to an item: split its commas at the top level.
      const targets = from[3]!;
      const list = /^\(([^()]*)\)$/.exec(targets)?.[1] ?? targets;
      for (const item of splitTop(list, ",")) {
        if (item === "*") continue;
        const alias = /^(.*?)\s+as\s+([A-Za-z_]\w*)$/.exec(item);
        const exported = (alias ? alias[1]! : item).trim();
        const local = alias ? alias[2]! : exported;
        if (!/^[A-Za-z_]\w*(?:\.[A-Za-z_]\w*)*$/.test(exported) || !/^[A-Za-z_]\w*$/.test(local)) continue;
        bindings.set(local, { module, exported, line: stmt.line });
      }
      continue;
    }
    const annotated = /^([A-Za-z_]\w*)\s*:\s*([^=]+?)(?:\s*=\s*[\s\S]+)?$/.exec(stmt.text.trim());
    if (annotated) annotations.push({ name: annotated[1]!, type: annotated[2]!.trim(), inFunction: fn, line: stmt.line });
    const assign = /^([A-Za-z_]\w*)\s*(?::\s*[^=]+?)?\s*=\s*([\s\S]+)$/.exec(stmt.text);
    const found = callsIn(stmt.text, stmt.line);
    const ids = found.map(() => callId++);
    if (assign && !assign[2]!.trim().startsWith("=")) {
      const rhs = assign[2]!.trim();
      const match = found.find((call) => stmt.text.slice(call.start, call.end) === rhs && call.end === stmt.text.length);
      assigns.push({ name: assign[1]!, line: stmt.line, inFunction: fn, call: match ? ids[found.indexOf(match)]! : null, value: parseValue(rhs) });
    }
    found.forEach((call, index) => {
      if (call.receiver !== null) {
        chains.set(ids[index]!, ids[call.receiver]!);
      }
      calls.push({ line: call.line, callee: call.callee, args: parseArgs(call.args), inFunction: fn, importLine: null, fullPath: null, makerPath: null, makerLine: null, });
    });
  }
  const scope = { bindings, assigns, makers: new Map<ExtractedCall, ExtractedCall>() };
  // Resolve in source order so an assignment can see the call it names.
  for (const [id, call] of calls.entries()) {
    const parts = call.callee.split(".");
    const bound = bindingOf(parts[0]!, scope, call.line, call.inFunction);
    const makerId = chains.get(id) ?? (parts.length === 2 && bound && "value" in bound ? bound.call : null);
    const maker = makerId == null ? null : calls[makerId];
    if (maker) {
      scope.makers.set(call, maker);
      if (maker.fullPath) {
        call.fullPath = `${maker.fullPath}().${parts.at(-1)}`;
        call.makerPath = maker.fullPath;
        call.makerLine = maker.line;
        if (chains.has(id)) call.importLine = maker.importLine;
      }
    } else if (bound && "module" in bound && parts.every((part) => /^[A-Za-z_]\w*$/.test(part))) {
      const rest = bound.exported === "*" ? parts.slice(1) : [bound.exported, ...parts.slice(1)];
      call.fullPath = [bound.module, ...rest].join(".");
      call.importLine = bound.line;
    }
  }
  return { file, calls, classes, annotations, scope };
}

/* ------------------------------------------------------------------------------------------------ */
/* Facts                                                                                            */
/* ------------------------------------------------------------------------------------------------ */

function libraryFor(full: string, libraries: readonly LibrarySecurity[]): { library: LibrarySecurity; api: string; top: string } | null {
  let best: { library: LibrarySecurity; module: string } | null = null;
  for (const library of libraries) {
    for (const module of library.library.modules) {
      if (full === module || full.startsWith(`${module}.`)) {
        if (!best || module.length > best.module.length) best = { library, module };
      }
    }
  }
  if (!best) return null;
  const top = best.module.split(".")[0]!;
  const api = full.startsWith(`${top}.`) ? full.slice(top.length + 1) : full;
  // A method on a maker is `generate_private_key().sign`: the `()` stays, the top name is already gone.
  return api ? { library: best.library, api, top } : null;
}

export function modeledResult(path: string, libraries: readonly LibrarySecurity[], args: readonly PyArg[] = []): string | null {
  const hit = libraryFor(path, libraries);
  if (!hit) return null;
  const when = hit.library.resultWhen?.[hit.api];
  if (when) {
    const value = argAt(args, when.arg);
    if (value?.kind !== "string" || value.text !== when.equals) return null;
  }
  const result = hit.library.results?.[hit.api] ?? (hit.library.types?.[`${hit.api}()`] ? `${hit.api}()` : null);
  if (!result) return null;
  if (typeof result === "string") return `${hit.top}.${result}`;
  const qualified = `${result.module}.${result.api}`;
  const target = libraryFor(qualified, libraries);
  return target?.library.types?.[target.api] ? qualified : null;
}

export function modeledOperation(path: string, libraries: readonly LibrarySecurity[]): boolean {
  const hit = libraryFor(path, libraries);
  return !!hit && !!opOf(hit.library, hit.api);
}

/** A typed receiver must be classified with its call arguments, not as a bare receiver method. */
export function modeledArgumentDependent(path: string, libraries: readonly LibrarySecurity[]): boolean {
  const hit = libraryFor(path, libraries);
  return !!hit && !!opOf(hit.library, hit.api, (op) => op.whenArg !== undefined);
}

export function modeledReceiver(path: string, libraries: readonly LibrarySecurity[]): string | null {
  const hit = libraryFor(path, libraries);
  return hit?.library.types?.[`${hit.api}()`] ? `${path}()` : null;
}

export function modeledMethod(made: string | null, method: string, narrowed: string | undefined, libraries: readonly LibrarySecurity[], args: readonly PyArg[] = []): string | null {
  const modeled = (path: string) => {
    const hit = libraryFor(path, libraries);
    return hit && (hit.library.results?.[hit.api] || opOf(hit.library, hit.api));
  };
  const shape = narrowed ?? (made ? modeledResult(made, libraries, args) : null);
  const canonical = shape ? `${shape}.${method}` : null;
  if (narrowed && canonical && modeled(canonical)) return canonical;
  const direct = made ? `${made}().${method}` : null;
  if (direct && modeled(direct)) return direct;
  return canonical && modeled(canonical) ? canonical : null;
}

/** A property write is only a modeled API on the proven result of a modeled maker. */
export function modeledPropertyWrite(made: string, member: string, libraries: readonly LibrarySecurity[]): DeclaredHit | null {
  const shape = modeledResult(made, libraries);
  if (!shape) return null;
  const fullPath = `${shape}.${member}`;
  const hit = libraryFor(fullPath, libraries);
  const op = hit?.library.crypto?.find((fact) => fact.access === "property-write" && apiMatches(fact.api, hit.api));
  return hit && op ? { library: hit.library, api: hit.api, fullPath, op } : null;
}

function argAt(args: readonly PyArg[], arg: Arg): PyValue | undefined {
  if (typeof arg === "number") return args.find((item) => item.index === arg)?.value;
  if (!("option" in arg)) return undefined;
  const head = [arg.option].flat()[0];
  const keyword = head && args.find((item) => item.name === head);
  const positional = arg.arg >= 0 ? args.find((item) => item.index === arg.arg) : undefined;
  return (keyword || positional)?.value;
}

function argValue(call: ExtractedCall, arg: Arg, scope: Scope, fn: string | null, library?: LibrarySecurity): PyValue | undefined {
  if (typeof arg === "number" || !("option" in arg)) return undefined;
  const literal = (value: PyValue | undefined): PyValue | undefined => {
    if (value?.kind !== "name" || !value.text) return value;
    const bound = bindingOf(value.text, scope, call.line, fn);
    return bound && "value" in bound && bound.value.kind !== "name" ? bound.value : value;
  };
  let value = literal(argAt(call.args, arg));
  for (const key of [arg.option].flat().slice(1)) {
    if (!value) return undefined;
    if (value.kind !== "dict") {
      if (value.kind !== "record" || !value.text || !library?.recordTypes) return { kind: "other" };
      const [head, ...suffix] = value.text.split(".");
      const bound = bindingOf(head!, scope, call.line, fn);
      if (!bound || !("module" in bound)) return { kind: "other" };
      const hit = libraryFor([bound.module, ...(bound.exported === "*" ? [] : [bound.exported]), ...suffix].join("."), [library]);
      if (!hit || !library.recordTypes.includes(hit.api)) return { kind: "other" };
    }
    const entry: { key: string; value: PyValue } | undefined = value.entries?.find((item) => item.key === key);
    if (!entry) return undefined;
    value = literal(entry.value);
  }
  return value;
}

function argPassed(call: ExtractedCall, arg: Arg): boolean {
  // A splat can supply the option; do not classify it as an omitted library default.
  if (call.args.some(({ value }) => value.kind === "other" && value.text?.startsWith("*"))) return true;
  if (typeof arg === "number") return call.args.some((item) => item.index === arg);
  if (!("option" in arg)) return false;
  const name = [arg.option].flat()[0];
  if (!name) return false;
  if (call.args.some((item) => item.name === name)) return true;
  return arg.arg >= 0 && call.args.some((item) => item.index === arg.arg);
}

/** The arguments that can affect classification, excluding payload and other non-controls. */
export function modeledControls(origin: PythonOrigin, libraries: readonly LibrarySecurity[]): PyArg[] {
  const hit = libraryFor(origin.path, libraries);
  if (!hit) return [];
  const controls = (hit.library.crypto ?? []).filter((op) => apiMatches(op.api, hit.api)).flatMap((op) => [
    ...(op.whenArg ?? []),
    ...(op.algorithm ?? []).flatMap((rule) => "from" in rule ? [rule.from] : "absent" in rule ? rule.absent : []),
    ...(op.keySize === undefined ? [] : [op.keySize]),
    ...(op.curve === undefined ? [] : [op.curve]),
  ]);
  return origin.args.filter(({ name, index }) => controls.some((arg) =>
    typeof arg === "number" ? index === arg : "option" in arg &&
      (name === [arg.option].flat()[0] || index === arg.arg)));
}

function stringsOf(value: PyValue | undefined): string[] | null {
  if (!value) return null;
  if (value.kind === "string" && value.text !== undefined) return [value.text];
  if (value.kind === "number" && value.text !== undefined) return [value.text];
  if (value.kind === "name" && value.text) return [value.text];
  if (value.kind === "list" && value.items) {
    const items = value.items.map((item) => (item.kind === "string" || item.kind === "number" || item.kind === "name" ? item.text ?? null : null));
    return items.every((item) => item !== null) ? items as string[] : null;
  }
  return null;
}

const describe = (arg: Arg): string => (typeof arg === "number" ? `argument ${arg + 1}` : "chain" in arg ? arg.chain : `${[arg.option].flat().join(".")}`);

interface Draft {
  family: string;
  algorithm: string | null;
  parameters: string | null;
  key_bits: number | null;
  function: string | null;
  how: string;
  libraryDefault: string | null;
  proposed: PyUse["proposed"];
  blockers: string[];
  keyOrigin?: { file: string; line: number; api: string };
}

function applyAsset(draft: Draft, asset: { family: string; algorithm: string | null; parameters?: string | null; key_bits: number | null; function?: string | null }) {
  draft.family = asset.family;
  draft.algorithm = asset.algorithm;
  draft.parameters = asset.parameters ?? draft.parameters;
  draft.key_bits = asset.key_bits ?? draft.key_bits;
  if (asset.function) draft.function = asset.function;
}

function classifyOne(call: ExtractedCall, op: CryptoOp, library: LibrarySecurity, maker: Draft | null, makerAt: Draft["keyOrigin"], scope: Scope): Draft {
  const draft: Draft = {
    family: "unknown", algorithm: null, parameters: null, key_bits: null,
    function: op.function ?? DEFAULT_FUNCTION[op.operation] ?? null,
    how: "none", libraryDefault: null, proposed: "needs_validation", blockers: [],
  };
  const rules = op.algorithm ?? [];
  const fromArgs = rules.flatMap((other) => ("from" in other ? [other.from] : []));
  const pinDefault = (note: string) => {
    draft.libraryDefault = draft.libraryDefault ? `${draft.libraryDefault}; ${note}` : note;
    draft.how = `library default: ${draft.libraryDefault}`;
  };
  const clearDefault = () => {
    draft.libraryDefault = null;
  };
  if (op.scope === "symmetric") {
    draft.proposed = "out_of_scope";
    draft.family = "symmetric";
    draft.how = op.note ?? "hash / MAC / symmetric / random API: outside a public-key inventory";
    return draft;
  }
  let decided = false;
  let dynamic: string | null = null;
  for (const rule of rules) {
    if ("fixed" in rule) {
      clearDefault();
      applyAsset(draft, rule.fixed);
      draft.how = `${library.library.name} fixes the algorithm`;
      decided = true;
    } else if ("protocol" in rule) {
      clearDefault();
      applyAsset(draft, rule.protocol);
      draft.how = rule.why;
      decided = true;
    } else if ("from" in rule) {
      const value = argValue(call, rule.from, scope, call.inFunction, library);
      if (value === undefined) continue;
      const table = tableOf(rule.names);
      const known = (item: string) => lookup(table, item) !== null;
      const values = stringsOf(value);
      if (!values) {
        dynamic = `algorithm is not a literal at the call (${describe(rule.from)})`;
        continue;
      }
      if (rule.list || values.length > 1 && value.kind === "list") {
        const entries = values.map((item) => lookup(table, item));
        if (values.length && entries.every((entry) => entry === "symmetric")) {
          draft.family = "symmetric";
          draft.algorithm = `symmetric (${values.join(", ")})`;
          draft.how = `${describe(rule.from)} of ${op.api}`;
          draft.proposed = "out_of_scope";
          return draft;
        }
        const assets = entries.filter((entry): entry is Asset => entry !== null && entry !== "symmetric");
        if (assets.length === entries.length && assets.length) {
          const sameFamily = new Set(assets.map((asset) => asset.family)).size === 1;
          const sameSize = new Set(assets.map((asset) => `${asset.family}/${asset.key_bits}`)).size === 1;
          clearDefault();
          if (assets.length === 1) applyAsset(draft, assets[0]!);
          else if (sameFamily) applyAsset(draft, { family: assets[0]!.family, algorithm: values.join(" or "), key_bits: sameSize ? assets[0]!.key_bits : null, function: assets[0]!.function });
          else draft.blockers.push(`the allow-list names several algorithm families (${values.join(", ")}): the token header and the key decide`);
          draft.how = `${describe(rule.from)} of ${op.api} (list of ${values.length})`;
          decided = true;
          break;
        }
        dynamic = `the allow-list names several algorithm families (${values.map((item) => allow(item) ?? "?").join(", ")})`;
        continue;
      }
      const entry = lookup(table, values[0]!);
      if (entry === "symmetric") {
        draft.family = "symmetric";
        draft.algorithm = `symmetric (${values[0]})`;
        draft.how = `${describe(rule.from)} of ${op.api}`;
        draft.proposed = "out_of_scope";
        return draft;
      }
      if (entry) {
        clearDefault();
        applyAsset(draft, entry);
        draft.how = `${describe(rule.from)} of ${op.api}`;
        decided = true;
        break;
      }
      if (value.kind !== "none") dynamic = `value ${JSON.stringify(allow(values[0]!))} is not a public-key algorithm identifier this model knows`;
    } else if ("fromMaker" in rule) {
      const how = makerAt ? `method of the value made by ${makerAt.api} at ${makerAt.file}:${makerAt.line}` : `method of the value made by ${call.makerPath}`;
      if (rule.configuration && maker?.family === "symmetric" && maker.proposed === "out_of_scope") {
        return { ...draft, family: maker.family, algorithm: maker.algorithm, how, proposed: "out_of_scope" };
      }
      if (!maker || maker.proposed === "out_of_scope" || maker.family === "unknown") continue;
      applyAsset(draft, { family: maker.family, algorithm: maker.algorithm ?? maker.family, parameters: maker.parameters ?? undefined, key_bits: maker.key_bits, function: draft.function ?? maker.function ?? undefined });
      if (!maker.algorithm) draft.algorithm = null;
      draft.how = how;
      if (!rule.configuration) draft.keyOrigin = makerAt;
      draft.blockers.push(...maker.blockers);
      decided = maker.family !== "unknown";
      if (decided) break;
    } else if ("absent" in rule) {
      if (rule.absent.some((arg) => argPassed(call, arg))) continue;
      // A size or curve fill does not choose the family. It runs after a from rule has named one.
      if (absentFillsSize(rule.absent, fromArgs)) continue;
      if (rule.default === "symmetric") {
        draft.family = "symmetric";
        draft.algorithm = "symmetric";
        pinDefault(rule.note ?? "argument omitted: the library default is symmetric");
        draft.proposed = "out_of_scope";
        return draft;
      }
      applyAsset(draft, rule.default);
      pinDefault(rule.note ?? "none of the listed arguments is passed");
      decided = true;
    }
  }
  if (op.keySize !== undefined && draft.key_bits === null) {
    const value = argValue(call, op.keySize, scope, call.inFunction);
    const bits = value?.kind === "number" ? Number(value.text) : null;
    if (bits !== null && Number.isFinite(bits)) draft.key_bits = bits;
    else if (draft.family === "RSA" || draft.family === "DSA" || draft.family === "DH") draft.blockers.push("the key size is not a number literal at the call");
  }
  if (op.curve !== undefined && draft.key_bits === null) {
    const value = argValue(call, op.curve, scope, call.inFunction);
    const name = stringsOf(value)?.[0];
    const named = name ? CURVES[name] ?? CURVES[name.toLowerCase()] : undefined;
    if (named) {
      draft.parameters = named.parameters;
      draft.key_bits = named.key_bits;
      if (draft.algorithm && !draft.algorithm.includes(named.parameters)) draft.algorithm = `${draft.algorithm} ${named.parameters}`;
    }
  }
  if (!draft.libraryDefault && draft.family !== "unknown" && draft.family !== "symmetric") {
    const fill = sizeDefault(
      { family: draft.family, key_bits: draft.key_bits, parameters: draft.parameters },
      rules.flatMap((rule) =>
        "absent" in rule && rule.default !== "symmetric" && absentFillsSize(rule.absent, fromArgs)
          ? [{ family: rule.default.family, key_bits: rule.default.key_bits, parameters: rule.default.parameters, note: rule.note, passed: rule.absent.some((arg) => argPassed(call, arg)) }]
          : [],
      ),
    );
    if (fill) {
      if (fill.key_bits !== null) draft.key_bits = fill.key_bits;
      if (fill.parameters) {
        draft.parameters = fill.parameters;
        if (draft.algorithm && !draft.algorithm.includes(fill.parameters)) draft.algorithm = `${draft.algorithm} ${fill.parameters}`;
      }
      pinDefault(fill.note);
      decided = true;
    }
  }
  if (!decided && dynamic) draft.blockers.push(dynamic);
  if (!decided && !dynamic && draft.family === "unknown" && op.note) draft.blockers.push(op.note);
  if (!decided && !dynamic && draft.family === "unknown" && !op.note && !draft.blockers.length) draft.blockers.push("the algorithm is not fixed at this call: the key or a value from outside decides");
  if (op.managed) {
    draft.blockers.push(`the key is held by ${op.managed}; validate its public metadata without reading key material`);
  } else if (draft.libraryDefault && draft.proposed === "needs_validation") {
    if (!draft.blockers.some((item) => /library default/i.test(item))) draft.blockers.push("library default, not an explicit choice in this code");
  } else if (draft.proposed === "needs_validation" && draft.family !== "unknown" && draft.algorithm && draft.function && typeof draft.key_bits === "number") draft.proposed = "confirmable";
  else if (draft.proposed === "needs_validation" && draft.family !== "unknown" && draft.key_bits === null && !draft.blockers.some((item) => item.startsWith("key size"))) draft.blockers.push("key size is not shown in code (decided by the key material, which is not read)");
  return draft;
}

function opOf(library: LibrarySecurity, api: string, accepts: (op: CryptoOp) => boolean = () => true): CryptoOp | null {
  return library.crypto?.find((fact) => fact.access !== "property-write" && apiMatches(fact.api, api) && accepts(fact)) ?? null;
}

function callOp(library: LibrarySecurity, api: string, call: ExtractedCall, scope: Scope): CryptoOp | null {
  return opOf(library, api, (op) => !op.whenArg || op.whenArg.some((arg) => {
    const value = typeof arg === "number" ? call.args.find((a) => a.index === arg)?.value
      : argValue(call, arg, scope, call.inFunction, library);
    return value !== undefined && value.kind !== "none";
  }));
}

function nearestAnnotation(items: readonly PyAnnotation[], name: string, fn: string | null, line: number): PyAnnotation | null {
  const same = items.filter((item) => item.name === name && item.line <= line && item.inFunction === fn);
  if (same.length) return same[same.length - 1]!;
  const outer = items.filter((item) => item.name === name && item.line <= line && item.inFunction === null);
  return outer.at(-1) ?? null;
}

/**
 * A method whose receiver is a typed parameter of a modeled library type
 * (`key: Ed25519PrivateKey` then `key.sign`). A class defined in this file is left unmatched.
 * No annotation, or a type that is not an import of a modeled library, is left unmatched.
 */
function fillDeclared(extracted: Extracted & { scope?: Scope }, libraries: readonly LibrarySecurity[]) {
  const classes = new Set(extracted.classes ?? []);
  const scope = extracted.scope;
  if (!scope) return;
  for (const call of extracted.calls) {
    if (call.fullPath || call.callee.includes("(") || scope.makers?.has(call)) continue;
    const dot = call.callee.indexOf(".");
    if (dot <= 0) continue;
    const recv = call.callee.slice(0, dot);
    const method = call.callee.slice(dot + 1);
    if (!/^[A-Za-z_]\w*$/.test(recv) || !/^[A-Za-z_]\w*$/.test(method) || method.includes(".") || !isReceiverMethod(method, libraries)) continue;
    const ann = nearestAnnotation(extracted.annotations ?? [], recv, call.inFunction, call.line);
    if (!ann) continue;
    const names = annotationNames(ann.type);
    if (names.some((name) => classes.has(name))) continue;
    for (const name of names) {
      const bound = bindingOf(name, scope, call.line + 1, call.inFunction);
      if (!bound || !("module" in bound) || bound.exported === "*") continue;
      const hit = matchDeclared(libraries, bound.exported, method, bound.module);
      if (!hit) continue;
      call.fullPath = hit.fullPath;
      call.importLine = bound.line;
      call.via = "declared-type";
      break;
    }
  }
}

/** Classify extracted calls against the libraries' crypto facts. */
export function classifyExtracted(extracted: Extracted & { scope?: Scope }, libraries: readonly LibrarySecurity[]): PyScan {
  const scope: Scope = extracted.scope ?? { bindings: new Map(), assigns: [] };
  fillDeclared(extracted, libraries);
  const uses: PyUse[] = [];
  const notInApiTable: PyScan["notInApiTable"] = [];
  const models = new Set<string>();
  const drafts = new Map<ExtractedCall, Draft>();
  const wrappedResults = new Set<ExtractedCall>();
  const emptyScope: Scope = { bindings: new Map(), assigns: [] };
  // The extractor visits the receiver call before its member and a RHS before its uses.
  for (const call of extracted.calls) {
    const makerCall = scope.makers?.get(call);
    const method = call.callee.split(".").at(-1)!;
    if (call.returned) {
      call.fullPath = call.returned.path;
      call.via = call.returned.via ?? "wrapper";
      wrappedResults.add(call);
    } else if (makerCall?.fullPath || call.receiverType) {
      const fromWrapper = !!makerCall && wrappedResults.has(makerCall);
      if (fromWrapper) {
        if (call.receiverOrigin === null && !call.receiverType) continue;
        wrappedResults.add(call);
      }
      // A proved result can have a different nominal maker than the lexical call chain
      // (e.g. a fluent builder setter). Don't overwrite it with the last setter's API.
      const made = (fromWrapper && call.receiverOrigin !== undefined) || (call.via === "modeled-result" && call.receiverOrigin)
        ? call.receiverOrigin ?? null : makerCall?.fullPath ?? null;
      const direct = made ? `${made}().${method}` : null;
      const makerArgs = makerCall?.returned?.args ?? makerCall?.args.map((arg) => {
        if (arg.value.kind !== "name" || !arg.value.text) return arg;
        const bound = bindingOf(arg.value.text, scope, makerCall.line, makerCall.inFunction);
        return bound && "value" in bound && bound.value.kind === "string" ? { ...arg, value: bound.value } : arg;
      });
      call.fullPath = modeledMethod(made, method, call.receiverType, libraries, makerArgs)
        ?? (call.receiverOrigin === made && call.via === "modeled-result" ? call.fullPath : direct);
      call.makerLine = made === makerCall?.fullPath ? makerCall.line : null;
      call.makerPath = made;
      if (call.fullPath && call.fullPath !== direct) call.via = call.receiverType ? "guarded-type" : "modeled-result";
    }
    if (!call.fullPath) continue;
    const hit = libraryFor(call.fullPath, libraries);
    if (!hit) continue;
    models.add(hit.library.library.name);
    if ((hit.library.inert ?? []).some((api) => apiMatches(api, hit.api))) continue;
    const effective = call.returned ? { ...call, args: call.returned.args } : call;
    const effectiveScope = call.returned ? emptyScope : scope;
    const op = callOp(hit.library, hit.api, effective, effectiveScope);
    if (!op) {
      // The API is covered, but no modeled crypto/TLS control is used on this call.
      if (opOf(hit.library, hit.api)) continue;
      notInApiTable.push({ api: `${hit.library.library.name}.${hit.api}`, file: extracted.file, line: call.line });
      continue;
    }
    const forwardedMaker = call.returned?.maker;
    const makerHit = forwardedMaker && libraryFor(forwardedMaker.path, libraries);
    const makerOp = forwardedMaker && makerHit && callOp(makerHit.library, makerHit.api, { ...call, args: forwardedMaker.args }, emptyScope);
    const maker = forwardedMaker && makerHit && makerOp
      ? classifyOne({ ...call, args: forwardedMaker.args }, makerOp, makerHit.library, null, undefined, emptyScope)
      : makerCall && call.makerPath === makerCall.fullPath ? drafts.get(makerCall) ?? null : null;
    const makerAt = forwardedMaker ? { file: forwardedMaker.file, line: forwardedMaker.line, api: forwardedMaker.path } :
      maker && call.makerLine !== null && call.makerPath ? {
      file: makerCall?.returned?.file ?? extracted.file,
      line: makerCall?.returned?.line ?? call.makerLine,
      api: call.makerPath,
    } : undefined;
    const draft = classifyOne(effective, op, hit.library, maker, makerAt, effectiveScope);
    drafts.set(call, draft);
    const reachStatus = call.inFunction ? "unknown" : "top-level";
    uses.push({
      file: extracted.file,
      line: call.line,
      api: `${hit.library.library.name}.${hit.api}`,
      operation: op.operation,
      callee: call.callee.split(".").pop() ?? call.callee,
      resolution: { status: "module", module: hit.library.library.modules[0], imported: hit.api, via: call.via ?? "import", definedAt: call.returned
        ? { file: call.returned.file, line: call.returned.line } : { file: extracted.file, line: call.importLine ?? call.line } },
      function: draft.function,
      family: draft.family,
      algorithm: draft.algorithm,
      parameters: draft.parameters,
      key_bits: draft.key_bits,
      protocol: op.protocol ?? null,
      algorithmSource: { how: draft.how, ...(draft.libraryDefault ? { libraryDefault: draft.libraryDefault } : {}), ...(draft.keyOrigin ? { keyOrigin: draft.keyOrigin } : {}) },
      proposed: draft.proposed,
      blockers: [...new Set(draft.blockers)],
      reach: { status: reachStatus, from: call.inFunction ?? "<module>", functions: [], entries: [] },
    });
  }
  uses.sort((a, b) => a.line - b.line || a.api.localeCompare(b.api));
  return { file: extracted.file, uses, notInApiTable, models: [...models].sort() };
}

export function pythonCallArgs(text: string): PyArg[] {
  return parseArgs(text.slice(1, -1));
}

/** Python source → classified uses. The fixture tests call this. */
export function auditSource(file: string, source: string, libraries: readonly LibrarySecurity[]): PyScan {
  return classifyExtracted(extractPython(file, source), libraries);
}

/** Uses a report counts: `out_of_scope` is not a finding, same as the JavaScript pass. */
export function liveUses(scan: PyScan): PyUse[] {
  return scan.uses.filter((use) => use.proposed !== "out_of_scope");
}
