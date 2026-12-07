/**
 * `<script>` blocks in `.svelte` and `.vue` files. The block is parsed with the TypeScript grammar
 * (`parse()` in the workflow) and matched against the same library crypto facts the JavaScript
 * pass uses, but only on literal arguments: the file is not in the semantic index, so there is
 * no symbols, dataflow or call-graph lookup. Imports inside the block are resolved against the
 * models. Line numbers are mapped back onto the component file.
 */
import { authkitNextjs } from "../../authkit-nextjs/4/src/index.ts";
import { expressJwt } from "../../express-jwt/8/src/index.ts";
import { oauth4webapi } from "../../oauth4webapi/3/src/index.ts";
import { passportJwt } from "../../passport-jwt/4/src/index.ts";
import { solanaWeb3 } from "../../solana-web3.js/3/src/index.ts";
import { awsSdk } from "../../aws-sdk/2/src/index.ts";
import { awsSdkClientKms } from "../../aws-sdk-client-kms/3/src/index.ts";
import { awsSdkClientSecretsManager } from "../../aws-sdk-client-secrets-manager/3/src/index.ts";
import { azureKeyvaultKeys } from "../../azure-keyvault-keys/4/src/index.ts";
import { azureKeyvaultSecrets } from "../../azure-keyvault-secrets/4/src/index.ts";
import { cryptoJs } from "../../crypto-js/4/src/index.ts";
import { elliptic } from "../../elliptic/6/src/index.ts";
import { ethers } from "../../ethers/6/src/index.ts";
import { googleAuthLibrary as googleAuthLibrary10 } from "../../google-auth-library/10/src/index.ts";
import { googleAuthLibrary as googleAuthLibrary11 } from "../../google-auth-library/11/src/index.ts";
import { googleCloudKms as googleCloudKms5 } from "../../google-cloud-kms/5/src/index.ts";
import { googleCloudKms as googleCloudKms6 } from "../../google-cloud-kms/6/src/index.ts";
import { googleCloudSecretManager as googleCloudSecretManager6 } from "../../google-cloud-secret-manager/6/src/index.ts";
import { googleCloudSecretManager as googleCloudSecretManager8 } from "../../google-cloud-secret-manager/8/src/index.ts";
import { jose } from "../../jose/6/src/index.ts";
import { jsrsasign } from "../../jsrsasign/11/src/index.ts";
import { jwksRsa as jwksRsa3 } from "../../jwks-rsa/3/src/index.ts";
import { jwksRsa as jwksRsa4 } from "../../jwks-rsa/4/src/index.ts";
import { jws } from "../../jws/4/src/index.ts";
import { jsonwebtoken } from "../../jsonwebtoken/9/src/index.ts";
import { jwtDecode } from "../../jwt-decode/4/src/index.ts";
import { libsodiumWrappers as libsodiumWrappers07 } from "../../libsodium-wrappers/0.7/src/index.ts";
import { libsodiumWrappers as libsodiumWrappers08 } from "../../libsodium-wrappers/0.8/src/index.ts";
import { nestjsJwt as nestjsJwt11 } from "../../nestjs-jwt/11/src/index.ts";
import { nestjsJwt as nestjsJwt12 } from "../../nestjs-jwt/12/src/index.ts";
import { nobleCurves as nobleCurves1 } from "../../noble-curves/1/src/index.ts";
import { nobleCurves as nobleCurves2 } from "../../noble-curves/2/src/index.ts";
import { nobleEd25519 } from "../../noble-ed25519/3/src/index.ts";
import { noblePostQuantum as noblePostQuantum05 } from "../../noble-post-quantum/0.5/src/index.ts";
import { noblePostQuantum as noblePostQuantum07 } from "../../noble-post-quantum/0.7/src/index.ts";
import { node } from "../../node/24/src/index.ts";
import { nodeForge } from "../../node-forge/1/src/index.ts";
import { nodeJose } from "../../node-jose/2/src/index.ts";
import { nodeRsa as nodeRsa1 } from "../../node-rsa/1/src/index.ts";
import { nodeRsa as nodeRsa2 } from "../../node-rsa/2/src/index.ts";
import { nodeVault as nodeVault010 } from "../../node-vault/0.10/src/index.ts";
import { nodeVault as nodeVault013 } from "../../node-vault/0.13/src/index.ts";
import { openidClient } from "../../openid-client/6/src/index.ts";
import { openpgp } from "../../openpgp/6/src/index.ts";
import { peculiarX509 as peculiarX5091 } from "../../peculiar-x509/1/src/index.ts";
import { peculiarX509 as peculiarX5093 } from "../../peculiar-x509/3/src/index.ts";
import { secp256k1 as secp256k14 } from "../../secp256k1/4/src/index.ts";
import { secp256k1 as secp256k15 } from "../../secp256k1/5/src/index.ts";
import { selfsigned as selfsigned2 } from "../../selfsigned/2/src/index.ts";
import { selfsigned as selfsigned5 } from "../../selfsigned/5/src/index.ts";
import { simplewebauthnServer as simplewebauthnServer13 } from "../../simplewebauthn-server/13/src/index.ts";
import { simplewebauthnServer as simplewebauthnServer14 } from "../../simplewebauthn-server/14/src/index.ts";
import { ssh2 } from "../../ssh2/1/src/index.ts";
import { sshpk } from "../../sshpk/1/src/index.ts";
import { tweetnacl as tweetnacl014 } from "../../tweetnacl/0.14/src/index.ts";
import { tweetnacl as tweetnacl1 } from "../../tweetnacl/1/src/index.ts";
import { viem } from "../../viem/2/src/index.ts";
import { webPlatform } from "../../web-platform/1/src/index.ts";
import { webPush as webPush3 } from "../../web-push/3/src/index.ts";
import { webPush as webPush4 } from "../../web-push/4/src/index.ts";
import { xmlCrypto } from "../../xml-crypto/6/src/index.ts";
import { CURVES, lookup, tableOf } from "../../crypto-inventory/1/src/vocab.ts";
import type { Arg, Asset, CryptoOp, LibrarySecurity } from "../../security-facts/1/src/types.ts";

/** A node the TypeScript grammar's `parse().root()` satisfies. Tests build the same shape. */
export interface SyntaxNode {
  kind(): string;
  text(): string;
  field(name: string): SyntaxNode | null;
  children(): SyntaxNode[];
  parent(): SyntaxNode | null;
  equals(other: SyntaxNode): boolean;
  isNamed(): boolean;
  range(): { start: { line: number; index: number } };
  findAll(query: { rule: { kind: string } }): SyntaxNode[];
}

/** One `<script>` block. `line` is the 1-based file line of `source`'s first character. */
export interface ScriptBlock {
  line: number;
  source: string;
  lang: "ts" | "js";
}

/** A modeled call in a script block, shaped so the inventory's JavaScript record can take it. */
export interface EmbeddedUse {
  file: string;
  line: number;
  api: string;
  operation: string;
  callee: string | null;
  resolution: { status: "module"; module: string; imported: string; via: string; definedAt: { file: string; line: number } };
  function: string | null;
  family: string;
  algorithm: string | null;
  parameters: string | null;
  key_bits: number | null;
  protocol: string | null;
  algorithmSource: { how: string };
  proposed: "confirmable" | "needs_validation";
  blockers: string[];
}

export function isComponentFile(file: string): boolean {
  return /\.(svelte|vue)$/i.test(file);
}

function attr(attrs: string, name: string): string | null {
  const match = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'=/>]+))`, "i").exec(attrs);
  return match ? (match[1] ?? match[2] ?? match[3] ?? "") : null;
}

/** `ts` / `js`, or null when the tag is not a script the TypeScript grammar should read. */
function scriptLang(attrs: string): "ts" | "js" | null {
  const type = attr(attrs, "type");
  if (type && /json|ld\+json|importmap/i.test(type)) return null;
  const lang = (attr(attrs, "lang") ?? "").toLowerCase();
  if (!lang || lang === "js" || lang === "javascript") return "js";
  if (lang === "ts" || lang === "typescript") return "ts";
  return null;
}

function tagEnd(text: string, from: number): number {
  let quote: string | null = null;
  for (let i = from; i < text.length; i++) {
    const c = text[i]!;
    if (quote) {
      if (c === "\\" && quote === '"') {
        i += 1;
        continue;
      }
      if (c === quote) quote = null;
      continue;
    }
    if (c === '"' || c === "'") {
      quote = c;
      continue;
    }
    if (c === ">") return i + 1;
  }
  return -1;
}

/** `<script>` and `<script lang="ts">` (also `lang="js"`, `setup`, `context="module"`). Not `<script lang="css">` or JSON. */
export function extractScriptBlocks(text: string): ScriptBlock[] {
  const out: ScriptBlock[] = [];
  const open = /<script\b/gi;
  let match: RegExpExecArray | null;
  while ((match = open.exec(text))) {
    const end = tagEnd(text, match.index + match[0].length);
    if (end < 0) break;
    const attrs = text.slice(match.index + match[0].length, end - 1);
    const lang = scriptLang(attrs);
    const close = text.slice(end).search(/<\/script\s*>/i);
    if (close < 0) break;
    if (lang) {
      const source = text.slice(end, end + close);
      const line = text.slice(0, end).split(/\r?\n/).length;
      out.push({ line, source, lang });
    }
    open.lastIndex = end + close;
  }
  return out;
}

interface ManifestLike {
  dir: string;
  deps: Record<string, string>;
}

function declaredFor(manifests: readonly ManifestLike[], path: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const manifest of [...manifests].sort((a, b) => a.dir.length - b.dir.length)) {
    if (manifest.dir === "" || path.startsWith(`${manifest.dir}/`)) Object.assign(out, manifest.deps);
  }
  return out;
}

function modeledMajor(range: string | undefined, modeled: readonly string[], fallback?: string): string {
  const keyOf = (version: string): [number, number] => {
    const [major, minor] = version.split(".").map((part) => Number.parseInt(part, 10));
    return [major ?? 0, major === 0 ? minor ?? 0 : 0];
  };
  const sorted = [...modeled].sort((a, b) => keyOf(a)[0] - keyOf(b)[0] || keyOf(a)[1] - keyOf(b)[1]);
  const found = /(\d+)(?:\.(\d+))?/.exec(range ?? "");
  if (!found) return fallback !== undefined && sorted.includes(fallback) ? fallback : sorted.at(-1)!;
  const wanted: [number, number] = [Number(found[1]), Number(found[1]) === 0 ? Number(found[2] ?? 0) : 0];
  for (const major of sorted) {
    const key = keyOf(major);
    if (key[0] > wanted[0] || (key[0] === wanted[0] && key[1] >= wanted[1])) return major;
  }
  return sorted.at(-1)!;
}

/**
 * The JavaScript library models, at the major the nearest manifest declares (the workflow's
 * fallback when nothing is declared). Same set the JavaScript pass reads.
 */
export function librariesFor(manifests: readonly ManifestLike[], file: string): LibrarySecurity[] {
  const versions = declaredFor(manifests, file);
  const major = modeledMajor;
  return [
    ...node().security(),
    ...webPlatform().security(),
    ...jsonwebtoken().security(),
    ...jose().security(),
    ...cryptoJs().security(),
    ...(major(versions["tweetnacl"], ["0.14", "1"], "0.14") === "0.14" ? tweetnacl014() : tweetnacl1()).security(),
    ...(major(versions["google-auth-library"], ["10", "11"], "10") === "10" ? googleAuthLibrary10() : googleAuthLibrary11()).security(),
    ...jwtDecode().security(),
    ...(major(versions["@noble/curves"], ["1", "2"], "1") === "1" ? nobleCurves1() : nobleCurves2()).security(),
    ...nodeForge().security(),
    ...viem().security(),
    ...ethers().security(),
    ...jws().security(),
    ...(major(versions["secp256k1"], ["4", "5"], "4") === "4" ? secp256k14() : secp256k15()).security(),
    ...nobleEd25519().security(),
    ...(major(versions["@nestjs/jwt"], ["11", "12"], "11") === "11" ? nestjsJwt11() : nestjsJwt12()).security(),
    ...(major(versions["web-push"], ["3", "4"], "3") === "3" ? webPush3() : webPush4()).security(),
    ...elliptic().security(),
    ...ssh2().security(),
    ...(major(versions["jwks-rsa"], ["3", "4"], "3") === "3" ? jwksRsa3() : jwksRsa4()).security(),
    ...openidClient().security(),
    ...(major(versions["selfsigned"], ["2", "5"], "2") === "2" ? selfsigned2() : selfsigned5()).security(),
    ...(major(versions["@noble/post-quantum"], ["0.5", "0.7"], "0.5") === "0.5" ? noblePostQuantum05() : noblePostQuantum07()).security(),
    ...xmlCrypto().security(),
    ...nodeJose().security(),
    ...openpgp().security(),
    ...jsrsasign().security(),
    ...sshpk().security(),
    ...(major(versions["node-rsa"], ["1", "2"], "1") === "1" ? nodeRsa1() : nodeRsa2()).security(),
    ...(major(versions["libsodium-wrappers"], ["0.7", "0.8"], "0.7") === "0.7" ? libsodiumWrappers07() : libsodiumWrappers08()).security(),
    ...(major(versions["@simplewebauthn/server"], ["13", "14"], "13") === "13" ? simplewebauthnServer13() : simplewebauthnServer14()).security(),
    ...(major(versions["@peculiar/x509"], ["1", "3"], "1") === "1" ? peculiarX5091() : peculiarX5093()).security(),
    ...awsSdk().security(),
    ...awsSdkClientSecretsManager().security(),
    ...awsSdkClientKms().security(),
    ...(major(versions["@google-cloud/secret-manager"], ["6", "8"], "6") === "6" ? googleCloudSecretManager6() : googleCloudSecretManager8()).security(),
    ...azureKeyvaultSecrets().security(),
    ...(major(versions["node-vault"], ["0.10", "0.13"], "0.10") === "0.10" ? nodeVault010() : nodeVault013()).security(),
    ...azureKeyvaultKeys().security(),
    ...(major(versions["@google-cloud/kms"], ["5", "6"], "5") === "5" ? googleCloudKms5() : googleCloudKms6()).security(),
    ...authkitNextjs().security(), ...expressJwt().security(), ...oauth4webapi().security(), ...passportJwt().security(), ...solanaWeb3().security(),
  ];
}

function apiMatches(pattern: string, api: string): boolean {
  if (pattern === api) return true;
  if (!pattern.includes("*")) return false;
  const want = pattern.split(".");
  const got = api.split(".");
  return want.length === got.length && want.every((segment, index) => segment === "*" || segment === got[index]);
}

function libraryOf(libraries: readonly LibrarySecurity[], module: string): LibrarySecurity | null {
  for (const library of libraries) {
    if (library.library.modules.includes(module)) return library;
    if (library.library.modules.some((name) => module.startsWith(`${name}/`))) return library;
  }
  return null;
}

function globalOf(libraries: readonly LibrarySecurity[], name: string): LibrarySecurity | null {
  return libraries.find((library) => library.library.globals?.includes(name)) ?? null;
}

const WRAP = new Set(["await_expression", "parenthesized_expression", "as_expression", "non_null_expression", "satisfies_expression", "type_assertion"]);
const DEFAULT_FUNCTION: Record<string, string> = { sign: "signature", verify: "signature", "jwt-sign": "signature", "jwt-verify": "signature", "cert-verify": "signature", "key-agreement": "key_exchange", kem: "key_exchange", encrypt: "public_key_encryption", decrypt: "public_key_encryption" };

function named(node: SyntaxNode | null): SyntaxNode[] {
  return (node?.children() ?? []).filter((child) => child.isNamed() && child.kind() !== "comment");
}

function unwrap(node: SyntaxNode | null): SyntaxNode | null {
  let current = node;
  while (current && WRAP.has(current.kind())) current = named(current)[0] ?? null;
  return current;
}

function strVal(node: SyntaxNode | null): string | null {
  if (!node) return null;
  if (node.kind() === "string" || node.kind() === "string_fragment") {
    const text = node.text();
    if ((text.startsWith('"') && text.endsWith('"')) || (text.startsWith("'") && text.endsWith("'"))) return text.slice(1, -1);
    if (node.kind() === "string") {
      const inner = named(node).find((child) => child.kind() === "string_fragment");
      if (inner) return inner.text();
    }
    return node.kind() === "string_fragment" ? text : null;
  }
  if (node.kind() === "template_string" && !node.text().includes("${")) return node.text().slice(1, -1);
  return null;
}

function numVal(node: SyntaxNode | null): number | null {
  if (!node || node.kind() !== "number") return null;
  const text = node.text().replace(/_/g, "");
  return /^\d+$/.test(text) ? Number(text) : null;
}

function argsOf(call: SyntaxNode): SyntaxNode[] {
  const args = call.field("arguments");
  if (!args) return [];
  if (args.kind() === "template_string") return [args];
  return named(args);
}

function objectField(object: SyntaxNode, key: string): SyntaxNode | null {
  if (object.kind() !== "object") return null;
  // A later spread or dynamic property may replace an earlier literal.
  for (const child of named(object).reverse()) {
    if (child.kind() === "spread_element") return null;
    if (child.kind() === "shorthand_property_identifier" && child.text() === key) return null;
    const nameNode = child.field("key") ?? child.field("name");
    if (nameNode?.kind() === "computed_property_name" || nameNode?.text().includes("\\")) return null;
    const name = (nameNode ? (strVal(nameNode) ?? nameNode.text()) : "").replace(/^["']|["']$/g, "");
    if (name === key) return child.kind() === "pair" ? unwrap(child.field("value")) : null;
  }
  return null;
}

/** Only follow calls whose receiver is the matched builder or its direct fluent result. */
function chainedCall(builder: SyntaxNode, method: string): SyntaxNode | null {
  let hit: SyntaxNode | null = null;
  let recipients = 0;
  for (let node = builder; ; ) {
    const parent = node.parent();
    if (!parent) break;
    const receiver = WRAP.has(parent.kind()) ? unwrap(node) : null;
    if (receiver && unwrap(parent)?.equals(receiver)) {
      node = parent;
      continue;
    }
    if (parent.kind() !== "member_expression" || !parent.field("object")?.equals(node)) break;
    const next = parent.parent();
    if (next?.kind() !== "call_expression" || !next.field("function")?.equals(parent)) break;
    const property = parent.field("property")?.text();
    // General JOSE builders can configure multiple signatures/recipients in one expression.
    // A header on one of them is not evidence of the algorithm on every one.
    if ((property === "addSignature" || property === "addRecipient") && ++recipients > 1) return null;
    if (property === method) {
      if (hit) return null;
      hit = next;
    }
    node = next;
  }
  return hit;
}

function argNode(call: SyntaxNode, arg: Arg, jwk: SyntaxNode | null = null): SyntaxNode | null {
  const index = typeof arg === "number" ? arg : arg.arg;
  const chained = typeof arg === "object" && "chain" in arg;
  const source = chained ? chainedCall(call, arg.chain) : call;
  if (!source) return null;
  let node = !chained && index === 0 && jwk ? jwk : unwrap(argsOf(source)[index] ?? null);
  if (!node || typeof arg === "number") return node;
  for (const key of arg.option === undefined ? [] : [arg.option].flat()) {
    if (!node || node.kind() !== "object") return null;
    node = objectField(node, key);
  }
  return node;
}

/** Read a direct JWK literal or, conservatively, a local const object that cannot have escaped.
 * A const binding alone does not make its properties immutable. If its name appears elsewhere
 * (including possible writes, aliases and shadows), do not guess what `kty` reaches the call. */
function jwkObject(call: SyntaxNode, references: () => ReadonlyMap<string, SyntaxNode[]>): SyntaxNode | null {
  const arg = unwrap(argsOf(call)[0] ?? null);
  if (arg?.kind() === "object") return arg;
  if (arg?.kind() !== "identifier") return null;
  const names = references().get(arg.text());
  if (names?.length !== 2) return null;
  const name = names.find((item) => !item.equals(arg));
  const decl = name?.parent();
  if (!name || decl?.kind() !== "variable_declarator" || !decl.field("name")?.equals(name)) return null;
  const statement = decl.parent();
  if (statement?.kind() !== "lexical_declaration" || !/^const\b/.test(statement.text())) return null;
  const scope = statement.parent();
  if (!scope || !["program", "statement_block"].includes(scope.kind()) || statement.range().start.index >= call.range().start.index) return null;
  for (let node = call.parent(); node; node = node.parent()) {
    if (node.equals(scope)) {
      const value = unwrap(decl.field("value"));
      return value?.kind() === "object" ? value : null;
    }
  }
  return null;
}

function calleeChain(fn: SyntaxNode): { root: SyntaxNode | null; members: string[] } {
  const members: string[] = [];
  let node: SyntaxNode | null = fn;
  while (node && node.kind() === "member_expression") {
    members.unshift(node.field("property")?.text() ?? "");
    node = unwrap(node.field("object"));
  }
  return { root: node, members };
}

interface Binding {
  local: string;
  module: string;
  imported: string;
}

function importsOf(root: SyntaxNode): Binding[] {
  const out: Binding[] = [];
  for (const stmt of root.findAll({ rule: { kind: "import_statement" } })) {
    if (/^\s*import\s+type\b/.test(stmt.text())) continue;
    const source = strVal(stmt.field("source")) ?? strVal(named(stmt).find((child) => child.kind() === "string") ?? null);
    if (!source) continue;
    for (const spec of stmt.findAll({ rule: { kind: "import_specifier" } })) {
      if (spec.text().trim().startsWith("type ")) continue;
      const imported = spec.field("name")?.text();
      const local = (spec.field("alias") ?? spec.field("name"))?.text();
      if (imported && local) out.push({ local, module: source, imported });
    }
    for (const ns of stmt.findAll({ rule: { kind: "namespace_import" } })) {
      const local = named(ns).find((item) => item.kind() === "identifier")?.text() ?? [...ns.children()].reverse().find((item) => item.kind() === "identifier")?.text();
      if (local) out.push({ local, module: source, imported: "*" });
    }
    const clause = named(stmt).find((child) => child.kind() === "import_clause");
    const def = clause ? named(clause).find((child) => child.kind() === "identifier") : null;
    if (def) out.push({ local: def.text(), module: source, imported: "default" });
  }
  for (const decl of root.findAll({ rule: { kind: "variable_declarator" } })) {
    const value = unwrap(decl.field("value"));
    if (value?.kind() !== "call_expression") continue;
    const fn = value.field("function");
    if (fn?.kind() !== "identifier" || (fn.text() !== "require" && fn.text() !== "import")) continue;
    const module = strVal(unwrap(argsOf(value)[0] ?? null));
    if (!module) continue;
    const name = decl.field("name");
    if (!name) continue;
    if (name.kind() === "identifier") out.push({ local: name.text(), module, imported: fn.text() === "import" ? "*" : "default" });
    if (name.kind() === "object_pattern") {
      for (const prop of named(name)) {
        if (prop.kind() === "shorthand_property_identifier_pattern" || prop.kind() === "shorthand_property_identifier") out.push({ local: prop.text(), module, imported: prop.text() });
        if (prop.kind() === "pair_pattern" || prop.kind() === "pair") {
          const key = prop.field("key")?.text();
          const local = unwrap(prop.field("value") ?? prop.field("pattern"))?.text();
          if (key && local) out.push({ local, module, imported: key });
        }
      }
    }
  }
  return out;
}

function localNames(root: SyntaxNode): Set<string> {
  const names = new Set<string>();
  for (const decl of root.findAll({ rule: { kind: "variable_declarator" } })) {
    const name = decl.field("name");
    if (name?.kind() === "identifier") names.add(name.text());
  }
  for (const fn of root.findAll({ rule: { kind: "function_declaration" } })) {
    const name = fn.field("name");
    if (name) names.add(name.text());
  }
  return names;
}

function resolveCallee(call: SyntaxNode, bindings: readonly Binding[], locals: ReadonlySet<string>, libraries: readonly LibrarySecurity[]): { library: LibrarySecurity; api: string; module: string } | null {
  const fn = unwrap(call.kind() === "new_expression" ? call.field("constructor") : call.field("function"));
  if (!fn) return null;
  const { root, members } = calleeChain(fn);
  if (root?.kind() !== "identifier") return null;
  const name = root.text();
  const binding = bindings.find((item) => item.local === name);
  if (binding) {
    const library = libraryOf(libraries, binding.module);
    if (!library) return null;
    const api = binding.imported === "*" || binding.imported === "default" ? members.join(".") : [binding.imported, ...members].filter(Boolean).join(".");
    if (!api) return null;
    return { library, api, module: binding.module };
  }
  if (locals.has(name)) return null;
  const library = globalOf(libraries, name);
  if (!library) return null;
  const api = [name, ...members].filter(Boolean).join(".");
  return { library, api, module: "global" };
}

function apply(use: EmbeddedUse, asset: Asset) {
  use.family = asset.family;
  use.algorithm = asset.algorithm;
  use.parameters = asset.parameters ?? use.parameters;
  use.key_bits = asset.key_bits ?? use.key_bits;
  if (asset.function) use.function = asset.function;
}

function listValues(node: SyntaxNode): string[] | null {
  if (node.kind() !== "array") return null;
  const values = named(node).map((item) => strVal(unwrap(item)));
  return values.every((value) => value !== null) ? (values as string[]) : null;
}

function classify(call: SyntaxNode, hit: { library: LibrarySecurity; api: string; module: string }, file: string, line: number, references: () => ReadonlyMap<string, SyntaxNode[]>): EmbeddedUse | null {
  const op: CryptoOp | undefined = hit.library.crypto?.find((fact) => apiMatches(fact.api, hit.api));
  if (!op || op.scope === "symmetric") return null;
  const isJwk = hit.library.library.name === "jose" && hit.api === "importJWK";
  const jwk = isJwk ? jwkObject(call, references) : null;
  const kty = jwk ? strVal(objectField(jwk, "kty")) : null;
  if (kty === "oct") return null;
  const asymmetricJwk = kty === "RSA" || kty === "EC" || kty === "OKP" || kty === "AKP";
  const explicitAlg = isJwk ? argsOf(call)[1] : null;
  const fn = unwrap(call.kind() === "new_expression" ? call.field("constructor") : call.field("function"));
  const { members } = fn ? calleeChain(fn) : { members: [] };
  const use: EmbeddedUse = {
    file,
    line,
    api: `${hit.library.library.name}.${hit.api}`,
    operation: op.operation,
    callee: members.at(-1) ?? (fn?.kind() === "identifier" ? fn.text() : null),
    resolution: { status: "module", module: hit.module, imported: hit.api, via: "syntactic", definedAt: { file, line } },
    function: op.function ?? DEFAULT_FUNCTION[op.operation] ?? null,
    family: "unknown",
    algorithm: null,
    parameters: null,
    key_bits: null,
    protocol: op.protocol ?? null,
    algorithmSource: { how: `literal argument of ${hit.api} (syntactic match of a script block; not in the semantic index)` },
    proposed: "needs_validation",
    blockers: [],
  };
  let decided = false;
  for (const rule of op.algorithm ?? []) {
    if ("fixed" in rule) {
      apply(use, rule.fixed);
      decided = true;
      break;
    }
    if ("protocol" in rule) {
      apply(use, rule.protocol);
      decided = true;
      break;
    }
    if (!("from" in rule)) continue;
    // A supplied algorithm overrides the JWK's `alg`; an opaque override is not proof of HS.
    if (explicitAlg && typeof rule.from === "object") continue;
    const node = argNode(call, rule.from, jwk);
    if (!node) continue;
    const table = tableOf(rule.names);
    const values = listValues(node);
    if (values) {
      const entries = values.map((value) => lookup(table, value));
      if (values.length && entries.every((entry) => entry === "symmetric")) return null;
      const assets = entries.filter((entry): entry is Asset => entry !== null && entry !== "symmetric");
      if (assets.length === 1 && entries.length === 1) apply(use, assets[0]!);
      else if (assets.length && assets.length === entries.length && new Set(assets.map((asset) => asset.family)).size === 1) {
        apply(use, { ...assets[0]!, algorithm: values.join(" or "), key_bits: new Set(assets.map((asset) => asset.key_bits)).size === 1 ? assets[0]!.key_bits : null });
      } else use.blockers.push("the allow-list names several algorithm families");
      decided = true;
      break;
    }
    const value = strVal(node);
    if (value === null) continue;
    const entry = lookup(table, value);
    if (entry === "symmetric") {
      if (!isJwk) return null;
      use.blockers.push(asymmetricJwk ? "the literal algorithm conflicts with the JWK key type" : "the literal algorithm does not establish the opaque JWK's key type");
      break;
    }
    if (!entry) continue;
    apply(use, entry);
    if (typeof rule.from === "object" && "chain" in rule.from) {
      use.algorithmSource.how = `literal argument of ${hit.api}.${rule.from.chain} (syntactic match of a script block; not in the semantic index)`;
    }
    decided = true;
    break;
  }
  if (!decided && asymmetricJwk) {
    if (kty === "RSA") use.family = "RSA";
    use.algorithmSource.how = `literal JWK key type at ${hit.api} (syntactic match of a script block; not in the semantic index)`;
    use.blockers.push("the JWK key type is shown in code, but the algorithm is not resolved");
  }
  if (op.curve !== undefined) {
    const curveName = strVal(argNode(call, op.curve));
    const curve = curveName ? CURVES[curveName] ?? Object.entries(CURVES).find(([key]) => key.toLowerCase() === curveName.toLowerCase())?.[1] : undefined;
    if (curve) {
      use.parameters = curve.parameters;
      use.key_bits = curve.key_bits;
      if (use.algorithm && !use.algorithm.includes(curve.parameters)) use.algorithm = `${use.algorithm} ${curve.parameters}`;
    } else if ((use.family === "ECDSA" || use.family === "ECDH") && use.key_bits === null && !use.blockers.length) use.blockers.push("the curve is not a known name in code");
  }
  if (op.keySize !== undefined && use.key_bits === null) {
    const bits = numVal(argNode(call, op.keySize));
    if (bits !== null) use.key_bits = bits;
    else if (use.family === "RSA" || use.family === "DSA" || use.family === "DH") use.blockers.push("the key size is not a number literal at the call");
  }
  if (op.managed && !decided) return null;
  if (!decided && use.family === "unknown" && !use.blockers.length) use.blockers.push(op.note ?? "the algorithm is not a literal at this call");
  if (op.managed) use.blockers.push(op.managed);
  if (!op.managed && use.family !== "unknown" && use.algorithm && use.function && typeof use.key_bits === "number") use.proposed = "confirmable";
  else if (use.family !== "unknown" && use.key_bits === null && !use.blockers.some((item) => /key size|curve/.test(item))) use.blockers.push("key size is not shown in code (decided by the key material, which is not read)");
  return use;
}

/**
 * Modeled calls in one parsed script block. `lineOffset` is the block's `line` (the file line of
 * the source's first character). Local syntax only, without a semantic index.
 */
export function matchScript(root: SyntaxNode, libraries: readonly LibrarySecurity[], where: { file: string; lineOffset: number }): EmbeddedUse[] {
  const bindings = importsOf(root);
  const locals = localNames(root);
  let refs: Map<string, SyntaxNode[]> | undefined;
  const references = () => {
    if (refs) return refs;
    refs = new Map();
    for (const kind of ["identifier", "shorthand_property_identifier", "shorthand_property_identifier_pattern"]) {
      for (const node of root.findAll({ rule: { kind } })) {
        const name = node.text();
        const found = refs.get(name);
        if (found) found.push(node);
        else refs.set(name, [node]);
      }
    }
    return refs;
  };
  const out: EmbeddedUse[] = [];
  const calls = [...root.findAll({ rule: { kind: "call_expression" } }), ...root.findAll({ rule: { kind: "new_expression" } })];
  for (const call of calls) {
    const hit = resolveCallee(call, bindings, locals, libraries);
    if (!hit) continue;
    const line = where.lineOffset + call.range().start.line;
    const use = classify(call, hit, where.file, line, references);
    if (use) out.push(use);
  }
  return out;
}

/** Label syntactic evidence explicitly rather than crediting `symbols().definition`. */
export function annotateSyntactic(findings: readonly { evidence?: { ref?: string; line?: number; description?: string }[] }[], uses: readonly { file: string; line: number }[], description = "syntactic match of a script block (not in the semantic index):") {
  const at = new Set(uses.map((use) => `${use.file}:${use.line}`));
  for (const record of findings) {
    const evidence = record.evidence?.[0];
    if (!evidence || !at.has(`${evidence.ref}:${evidence.line}`) || !evidence.description) continue;
    evidence.description = evidence.description.replace("resolved by symbols().definition:", description);
  }
}

const byPlace = (a: { file: string; line: number }, b: { file: string; line: number }) => (a.file === b.file ? a.line - b.line : a.file < b.file ? -1 : 1);

/** Append script-block uses and command findings onto an assembled inventory, in file order. */
export function mergeObservations(output: { observations: { uses: any[]; commands?: any[] } }, extra: { uses: readonly any[]; commands: readonly any[] }) {
  output.observations.uses = [...output.observations.uses, ...extra.uses].sort(byPlace);
  output.observations.commands = [...(output.observations.commands ?? []), ...extra.commands].sort(byPlace);
}
