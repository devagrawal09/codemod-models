/**
 * Sprig crypto functions in Helm chart templates (`templates/*.yaml`, `templates/*.tpl`).
 * A text match inside `{{ }}`: these files are not in the semantic index.
 * Sizes are from Masterminds/sprig `crypto.go` (`generatePrivateKey` and the
 * `generateCertificate*` functions), not from the docs page:
 * - `genPrivateKey` with no argument, `""`, or `"rsa"` → `rsa.GenerateKey(4096)`.
 *   `"ecdsa"` → `ecdsa.GenerateKey(elliptic.P256())`. `"ed25519"` → `ed25519.GenerateKey`.
 *   `"dsa"` → `dsa.GenerateParameters(..., dsa.L2048N256)`. Any other literal returns
 *   "Unknown type" and generates nothing. The spelling is exact (`"RSA"` is not `"rsa"`).
 * - `genCA`, `genSelfSignedCert`, `genSignedCert` each call `rsa.GenerateKey(2048)`.
 * - `genCAWithKey`, `genSelfSignedCertWithKey`, `genSignedCertWithKey` sign with the
 *   PEM they are given. The algorithm is recorded only when that argument is a
 *   `genPrivateKey` call this pass can read; otherwise the family stays unknown.
 * `evidence_level` is `"command"`, same as an openssl line. The Factory schema has no
 * `command` level; `crypto-inventory-1` keeps `code` on the factory record.
 */
import type { CommandUse } from "./commands.ts";

const NAMES = ["genSelfSignedCertWithKey", "genSignedCertWithKey", "genCAWithKey", "genSelfSignedCert", "genSignedCert", "genCA", "genPrivateKey"] as const;
type SprigName = (typeof NAMES)[number];

const WITH_KEY = new Set<SprigName>(["genCAWithKey", "genSelfSignedCertWithKey", "genSignedCertWithKey"]);
const GENERATES_RSA_2048 = new Set<SprigName>(["genCA", "genSelfSignedCert", "genSignedCert"]);

/** A Helm template under a `templates/` directory. */
export function isHelmTemplate(file: string): boolean {
  return /(^|\/)templates\/.+\.(ya?ml|tpl)$/i.test(file);
}

interface Classified {
  operation: string;
  family: string;
  algorithm: string | null;
  parameters: string | null;
  key_bits: number | null;
  function: string;
  blockers: string[];
}

function rsa(bits: number, operation: string): Classified {
  return { operation, family: "RSA", algorithm: "RSA", parameters: null, key_bits: bits, function: operation === "sign" ? "signature" : "other", blockers: [] };
}

function ecdsa(): Classified {
  return { operation: "keygen", family: "ECDSA", algorithm: "ECDSA P-256", parameters: "P-256", key_bits: 256, function: "other", blockers: [] };
}

function ed25519(): Classified {
  return { operation: "keygen", family: "EdDSA", algorithm: "Ed25519", parameters: "Ed25519", key_bits: 256, function: "signature", blockers: [] };
}

function dsa(): Classified {
  return { operation: "keygen", family: "DSA", algorithm: "DSA", parameters: "L2048N256", key_bits: 2048, function: "signature", blockers: [] };
}

function unknown(operation: string, blocker: string): Classified {
  return { operation, family: "unknown", algorithm: null, parameters: null, key_bits: null, function: operation === "sign" ? "signature" : "other", blockers: [blocker] };
}

/** `"rsa"` / `'rsa'` / `` `rsa` ``, or a bare word. Null when it is not a literal. */
function literal(token: string): string | null {
  const quoted = /^"([^"\\]*)"$/.exec(token) ?? /^'([^'\\]*)'$/.exec(token) ?? /^`([^`]*)`$/.exec(token);
  if (quoted) return quoted[1]!;
  if (/^[A-Za-z0-9_-]+$/.test(token)) return token;
  const wrapped = /^\(\s*("(?:[^"\\]*)"|'(?:[^'\\]*)'|`[^`]*`)\s*\)$/.exec(token);
  return wrapped ? literal(wrapped[1]!) : null;
}

/** The type `genPrivateKey` would generate, or null when the argument is not a known literal. */
function privateKey(token: string | null): Classified | null {
  if (token === null) return rsa(4096, "keygen");
  const value = literal(token);
  if (value === null) return null;
  if (value === "" || value === "rsa") return rsa(4096, "keygen");
  if (value === "ecdsa") return ecdsa();
  if (value === "ed25519") return ed25519();
  if (value === "dsa") return dsa();
  return null;
}

function asSign(classified: Classified): Classified {
  return { ...classified, operation: "sign", function: "signature" };
}

function splitTop(text: string, sep: string): string[] {
  const parts: string[] = [];
  let cur = "";
  let quote: string | null = null;
  let depth = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (quote) {
      cur += c;
      if (c === "\\" && quote !== "`" && i + 1 < text.length) {
        cur += text[++i];
        continue;
      }
      if (c === quote) quote = null;
      continue;
    }
    if (c === '"' || c === "'" || c === "`") {
      quote = c;
      cur += c;
      continue;
    }
    if (c === "(") depth += 1;
    else if (c === ")") depth = Math.max(0, depth - 1);
    if (c === sep && depth === 0) {
      parts.push(cur);
      cur = "";
      continue;
    }
    cur += c;
  }
  parts.push(cur);
  return parts;
}

function tokens(text: string): string[] {
  const out: string[] = [];
  let i = 0;
  while (i < text.length) {
    if (/\s/.test(text[i]!)) {
      i += 1;
      continue;
    }
    const quote = text[i] === '"' || text[i] === "'" || text[i] === "`" ? text[i] : null;
    if (quote) {
      let j = i + 1;
      while (j < text.length && text[j] !== quote) {
        if (text[j] === "\\" && quote !== "`") j += 1;
        j += 1;
      }
      out.push(text.slice(i, Math.min(j + 1, text.length)));
      i = j + 1;
      continue;
    }
    if (text[i] === "(") {
      let depth = 0;
      let j = i;
      let q: string | null = null;
      for (; j < text.length; j++) {
        const c = text[j]!;
        if (q) {
          if (c === "\\" && q !== "`") j += 1;
          else if (c === q) q = null;
          continue;
        }
        if (c === '"' || c === "'" || c === "`") q = c;
        else if (c === "(") depth += 1;
        else if (c === ")" && --depth === 0) {
          j += 1;
          break;
        }
      }
      out.push(text.slice(i, j));
      i = j;
      continue;
    }
    let j = i;
    while (j < text.length && !/\s/.test(text[j]!) && text[j] !== "|" && text[j] !== "}") j += 1;
    out.push(text.slice(i, j));
    i = j;
  }
  return out.filter((token) => token.length > 0 && token !== "}}" && token !== "-}}");
}

function nameAt(text: string, index: number): SprigName | null {
  if (index > 0 && /[A-Za-z0-9_]/.test(text[index - 1]!)) return null;
  for (const name of NAMES) {
    if (!text.startsWith(name, index)) continue;
    const next = text[index + name.length];
    if (next && /[A-Za-z0-9_]/.test(next)) continue;
    return name;
  }
  return null;
}

interface Call {
  name: SprigName;
  line: number;
  args: string[];
  piped: string | null;
  api: string;
}

function callsIn(text: string): Call[] {
  const out: Call[] = [];
  let quote: string | null = null;
  let comment = false;
  let action = 0;
  for (let i = 0; i < text.length; i++) {
    if (comment) {
      if (text.startsWith("*/", i)) {
        comment = false;
        i += 1;
      }
      continue;
    }
    if (quote) {
      if (text[i] === "\\" && quote !== "`") {
        i += 1;
        continue;
      }
      if (text[i] === quote) quote = null;
      continue;
    }
    if (text.startsWith("{{", i)) {
      let j = i + 2;
      if (text[j] === "-") j += 1;
      while (j < text.length && /\s/.test(text[j]!)) j += 1;
      if (text.startsWith("/*", j)) {
        comment = true;
        i = j + 1;
        continue;
      }
      action += 1;
      i += 1;
      continue;
    }
    if (text.startsWith("}}", i) && action > 0) {
      action -= 1;
      i += 1;
      continue;
    }
    if (action === 0) continue;
    if (text[i] === '"' || text[i] === "'" || text[i] === "`") {
      quote = text[i]!;
      continue;
    }
    const name = nameAt(text, i);
    if (!name) continue;
    const start = text.lastIndexOf("{{", i);
    const prefix = start >= 0 ? text.slice(start, i) : "";
    const piped = /\|\s*$/.test(prefix) ? splitTop(prefix.replace(/^\{\{-?\s*/, ""), "|").at(-2)?.trim() || null : null;
    let end = i + name.length;
    let q: string | null = null;
    let depth = 0;
    for (; end < text.length; end++) {
      const c = text[end]!;
      if (q) {
        if (c === "\\" && q !== "`") {
          end += 1;
          continue;
        }
        if (c === q) q = null;
        continue;
      }
      if (c === '"' || c === "'" || c === "`") q = c;
      else if (c === "(") depth += 1;
      else if (c === ")") depth = Math.max(0, depth - 1);
      else if (depth === 0 && (c === "|" || text.startsWith("}}", end))) break;
    }
    const argText = text.slice(i + name.length, end);
    const line = text.slice(0, i).split(/\r?\n/).length;
    const api = `${name}${argText}`.replace(/\s+/g, " ").trim().slice(0, 180);
    out.push({ name, line, args: tokens(argText), piped, api });
    // Stay inside the arguments so a nested genPrivateKey is its own call.
    i += name.length - 1;
  }
  return out;
}

function classify(call: Call): Classified {
  if (call.name === "genPrivateKey") {
    const token = call.args[0] ?? call.piped;
    const known = privateKey(call.args.length || call.piped ? token : null);
    if (known && !call.args.length && !call.piped) return known;
    if (known) return known;
    const shown = literal(token ?? "");
    return unknown("keygen", shown === null ? "genPrivateKey's type is not a literal; the omitted-argument default (RSA 4096) does not apply" : `genPrivateKey ${JSON.stringify(shown)} is not a type Sprig generates (rsa, ecdsa, ed25519, dsa)`);
  }
  if (GENERATES_RSA_2048.has(call.name)) return rsa(2048, "keygen");
  const key = call.piped ?? call.args.at(-1) ?? null;
  const nested = key ? /^\(?\s*genPrivateKey\b/.test(key) : false;
  if (nested && key) {
    const inner = key.replace(/^\(\s*/, "").replace(/\s*\)$/, "");
    const type = tokens(inner.replace(/^genPrivateKey\b/, ""))[0] ?? null;
    const known = privateKey(type);
    if (known) return asSign(known);
  }
  return unknown("sign", `the private key passed to ${call.name} decides the algorithm`);
}

function finish(file: string, call: Call, classified: Classified): CommandUse {
  const known = classified.family !== "unknown" && classified.algorithm !== null && typeof classified.key_bits === "number";
  return {
    file,
    line: call.line,
    tool: "sprig",
    api: call.api,
    operation: classified.operation,
    family: classified.family,
    algorithm: classified.algorithm,
    parameters: classified.parameters,
    key_bits: classified.key_bits,
    function: classified.function,
    proposed: known ? "confirmable" : "needs_validation",
    blockers: classified.blockers,
    evidence_level: "command",
  };
}

/**
 * Sprig public-key calls in one Helm template. Empty when the path is not under `templates/`.
 * A Helm comment is not a call. The omitted-argument default applies only when
 * `genPrivateKey` is given no argument and no pipeline input.
 */
export function helmUses(file: string, text: string): CommandUse[] {
  if (!isHelmTemplate(file) || text.length > 1_000_000) return [];
  const out: CommandUse[] = [];
  const seen = new Set<string>();
  for (const call of callsIn(text)) {
    const key = `${call.line}:${call.api}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(finish(file, call, classify(call)));
  }
  return out;
}
