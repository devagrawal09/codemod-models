import type { SgNode } from "codemod/ast-grep";
import { symbols } from "codemod/semantic";
import { vaultSshCa as ca } from "@codemod-models/vault-ssh-1";
import type { ExtractedCall, PyUse } from "./python.ts";

const named = (node: SgNode | null | undefined) => node?.children().filter((part) => part.isNamed() && part.kind() !== "comment") ?? [];
const string = (node: SgNode | null | undefined) => node?.kind() === "string" ? /^(['"])([^\\'"\r\n]*)\1$/.exec(node.text())?.[2] : undefined;
const nameOf = (node: SgNode | null | undefined) => node?.kind() === "identifier" ? node.text() : undefined;

function route(url: SgNode | null | undefined): boolean {
  const literal = string(url);
  if (literal !== undefined) {
    if (literal.startsWith("/")) return ca.isRestPath(literal);
    try {
      const parsed = new URL(literal);
      // Check the written path, not a URL normalizer's result.
      const path = /^https?:\/\/[^/?#\\]+(\/[^?#\\]*)$/.exec(literal)?.[1];
      return !!path && (parsed.protocol === "http:" || parsed.protocol === "https:") && ca.isRestPath(path);
    } catch {
      return false;
    }
  }
  if (url?.kind() !== "string") return false;
  // The URL may assemble its base and mount, but the version and operation
  // path have to be literal. No substring search across substitutions.
  const match = /^f(['"])([^\\'"\r\n]*)\1$/i.exec(url.text());
  if (!match) return false;
  const path = match[2]!
    .replace(/^(?:\{[A-Za-z_]\w*(?:\.[A-Za-z_]\w*)*\}|https?:\/\/[^/?#{}]+)(?=\/)/, "")
    .replace(/^\/v1\/\{[A-Za-z_]\w*(?:\.[A-Za-z_]\w*)*\}(?=\/config\/ca$)/, "/v1/<mount>");
  return path.startsWith("/") && ca.isRestPath(path);
}

/** Proof of the actual JSON body; unknown keys, duplicates and unpacking can overwrite evidence. */
function dictionary(node: SgNode | null | undefined): Map<string, SgNode> | null {
  if (node?.kind() !== "dictionary") return null;
  const fields = new Map<string, SgNode>();
  for (const part of named(node)) {
    if (part.kind() !== "pair") return null;
    const key = string(part.field("key"));
    const value = part.field("value");
    if (key === undefined || !value || fields.has(key)) return null;
    fields.set(key, value);
  }
  return fields;
}

function argumentsOf(call: SgNode) {
  const keywords = new Map<string, SgNode>();
  const positional: SgNode[] = [];
  for (const part of named(call.field("arguments"))) {
    if (part.kind() === "keyword_argument") {
      const key = nameOf(part.field("name"));
      const value = part.field("value");
      if (!key || !value || keywords.has(key)) return null;
      keywords.set(key, value);
    } else if (part.kind() === "dictionary_splat" || part.kind() === "list_splat") {
      return null;
    } else {
      positional.push(part);
    }
  }
  return { keywords, positional };
}

function sdkOrigin(call: SgNode): SgNode | null {
  let at = call.field("function");
  for (const member of ["submit_ca_information", "ssh", "secrets"]) {
    if (at?.kind() !== "attribute" || nameOf(at.field("attribute")) !== member) return null;
    at = at.field("object");
  }
  if (at?.kind() !== "identifier") return at;
  const definitions = symbols("python").definition.get(at) ?? [];
  const binding = definitions.length === 1 ? definitions[0]!.node : null;
  const assignment = binding?.kind() === "assignment" ? binding : binding?.parent();
  if (assignment?.kind() !== "assignment" || nameOf(assignment.field("left")) !== at.text() ||
      assignment.range().start.index >= at.range().start.index) return null;
  return assignment.field("right");
}

function importedFrom(call: SgNode, line: number | null): boolean {
  let part = call.field("function");
  while (part?.kind() === "attribute") part = part.field("object");
  if (part?.kind() !== "identifier" || line === null) return false;
  try {
    const definitions = symbols("python").definition.get(part) ?? [];
    return definitions.length === 1 && definitions[0]!.node.ancestors().some((ancestor) =>
      ["import_statement", "import_from_statement"].includes(String(ancestor.kind())) &&
      ancestor.getRoot().relativeFilename() === call.getRoot().relativeFilename() && ancestor.range().start.line + 1 === line);
  } catch {
    return false;
  }
}

export function vaultSshUses(file: string, calls: Map<ExtractedCall, SgNode>): PyUse[] {
  if (![...calls.keys()].some((call) => call.fullPath === "requests.post" || call.callee.endsWith(".submit_ca_information"))) return [];
  const paths = new Map([...calls].map(([call, node]) => [node.key(), call]));
  const results: PyUse[] = [];
  for (const [call, node] of calls) {
    const rest = call.fullPath === "requests.post";
    if (!rest && !call.callee.endsWith(".submit_ca_information")) continue;
    const args = argumentsOf(node);
    if (!args) continue;
    const api = rest ? ca.rest : ca.sdk;
    let fields: Map<string, SgNode>;
    let imported = call.importLine;
    if (rest) {
      if (!importedFrom(node, imported)) continue;
      if (!route(args.keywords.get("url") ?? args.positional[0])) continue;
      const body = dictionary(args.keywords.get("json"));
      if (!body || args.keywords.has("files") || args.keywords.has("data") || args.positional.length > 1 ||
          (args.positional.length && args.keywords.has("url"))) continue;
      fields = body;
    } else {
      let origin: SgNode | null;
      try {
        origin = sdkOrigin(node);
      } catch {
        continue;
      }
      const client = origin && paths.get(origin.key());
      if (origin?.kind() !== "call" || client?.fullPath !== "hvac.Client" || !importedFrom(origin, client.importLine)) continue;
      imported = client.importLine;
      fields = new Map(args.keywords);
      const names = ["private_key", "public_key", "generate_signing_key", "key_type", "key_bits", "mount_point"];
      if (args.positional.length > names.length || args.positional.some((_, index) => fields.has(names[index]!))) continue;
      args.positional.forEach((part, index) => fields.set(names[index]!, part));
    }
    const flag = fields.get("generate_signing_key");
    const generate = flag?.kind() === "true" ? true : flag ? false : undefined;
    const canSupply = (key: string) => fields.has(key) && string(fields.get(key)) !== "";
    if (!ca.matches({ api, generate, suppliedKeyPair: canSupply("private_key") && canSupply("public_key"),
      managedKey: canSupply("managed_key_name") || canSupply("managed_key_id") })) continue;
    const type = fields.get("key_type");
    const keyType = type ? string(type) : "ssh-rsa";
    const asset = keyType === undefined ? undefined : ca.keyType(keyType);
    const module = rest ? "vault-ssh" : "hvac";
    results.push({
      file, line: call.line, api: `${module}.${api}`, callee: rest ? "post" : "submit_ca_information",
      operation: ca.operation, function: ca.function, protocol: ca.protocol,
      family: asset?.family ?? "unknown", algorithm: asset?.algorithm ?? null, parameters: asset?.parameters ?? null, key_bits: asset?.key_bits ?? null,
      resolution: { status: "module", module, imported: api, via: rest ? "endpoint-and-json" : "modeled-client",
        definedAt: { file, line: imported ?? call.line } },
      algorithmSource: { how: !asset ? "unknown" : type ? "argument" : "library-default", ...(!type ? { libraryDefault: "key_type defaults to ssh-rsa" } : {}) },
      proposed: typeof asset?.key_bits === "number" ? "confirmable" : "needs_validation",
      blockers: !asset ? ["the SSH CA key type is not a known literal"] :
        asset.key_bits === null ? ["the SSH CA key size is not established here"] : [],
      reach: { status: call.inFunction ? "unknown" : "top-level", from: call.inFunction ?? "<module>", functions: [], entries: [] },
    });
  }
  return results;
}
