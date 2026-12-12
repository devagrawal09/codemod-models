/**
 * codemod run . : lists every request and request-promise call (file, line, call, method, URL, callback, what the
 * code does with the returned request) and what in it blocks a move to fetch, plus the bindings no call goes
 * through. Built only on @codemod-models/request-2. Edits nothing.
 */
import { parse } from "codemod/ast-grep";
import { forEachFile, step } from "codemod/workflow";
import { findBindings, findCalls, type RequestCall } from "@codemod-models/request-2";

const EXCLUDE = ["**/node_modules/**", "**/dist/**", "**/build/**", "**/vendor/**", "**/*.d.ts", "**/*.d.mts", "**/*.d.cts"];

/** Options that fetch has no direct counterpart for, or that change transport, auth or the result. */
const BLOCKING_OPTIONS = new Set([
  "qs", "useQuerystring", "form", "formData", "multipart", "auth", "oauth", "hawk", "aws", "httpSignature", "jar", "agent", "agentClass",
  "agentOptions", "forever", "pool", "proxy", "tunnel", "strictSSL", "rejectUnauthorized", "ca", "cert", "key", "passphrase", "timeout",
  "gzip", "encoding", "followRedirect", "followAllRedirects", "maxRedirects", "localAddress", "time", "har", "baseUrl", "jsonReviver",
  "jsonReplacer", "resolveWithFullResponse", "simple", "transform", "transform2xxOnly",
]);

export interface InventoryCall {
  file: string;
  line: number;
  module: string;
  /** The call as written up to its arguments: `request`, `rp.post`, `request.defaults`. */
  call: string;
  method: string | null;
  /** The URL's text, or null when it isn't in the call. */
  url: string | null;
  callback: boolean;
  use: RequestCall["use"];
  streamMembers: string[];
  /** What stands between the call and fetch: `stream`, `callback`, `dynamic-url`, `opaque-options`, `option:<name>`, `unknown-option:<name>`, `defaults`, `jar`, `cookie`. */
  blockers: string[];
}

export interface InventoryBinding {
  file: string;
  line: number;
  module: string;
  form: string;
}

/** What blocks one call from a plain fetch. */
export function blockersOf(call: RequestCall): string[] {
  const blockers: string[] = [];
  if (call.kind !== "request") blockers.push(call.kind === "other" ? `member:${call.member}` : call.kind);
  if (call.use === "stream") blockers.push("stream");
  if (call.callback) blockers.push("callback");
  if (call.kind === "request" && !["string", "template_string"].includes(call.url?.kind() ?? "")) blockers.push("dynamic-url");
  if (call.optionsArg && !call.options?.props) blockers.push("opaque-options");
  for (const key of call.options?.props?.keys() ?? []) if (BLOCKING_OPTIONS.has(key)) blockers.push(`option:${key}`);
  for (const key of call.options?.unknown ?? []) blockers.push(`unknown-option:${key}`);
  if (call.kind === "request" && call.method === null) blockers.push("dynamic-method");
  return blockers;
}

export default async function main() {
  const scanned = await step(
    "List request calls",
    forEachFile({ include: ["**/*.{js,jsx,mjs,cjs,ts,mts,cts,tsx}"], exclude: EXCLUDE }, (file) => {
      if (!/request/.test(file.text ?? "")) return undefined;
      const root = parse(file, { language: /\.(ts|mts|cts)$/.test(file.path) ? "typescript" : "tsx" }).root();
      const bindings = findBindings(root);
      if (!bindings.length) return undefined;
      const calls: InventoryCall[] = findCalls(root, bindings).map((call) => ({
        file: file.path,
        line: call.node.range().start.line + 1,
        module: call.binding.module,
        call: call.node.field("function")?.text() ?? "",
        method: call.method,
        url: call.url?.text() ?? null,
        callback: !!call.callback,
        use: call.use,
        streamMembers: call.streamMembers,
        blockers: blockersOf(call),
      }));
      const opaque: InventoryBinding[] = bindings
        .filter((b) => !b.name || ["import-namespace", "require-inline", "reexport", "dynamic-import", "import-named"].includes(b.form))
        .filter((b) => b.form !== "import-type")
        .map((b) => ({ file: file.path, line: b.node.range().start.line + 1, module: b.module, form: b.form }));
      return { calls, opaque };
    }),
  );
  const outputs = scanned.outputs.filter((o): o is { calls: InventoryCall[]; opaque: InventoryBinding[] } => !!o);
  const calls = outputs.flatMap((o) => o.calls).sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line);
  const bindings = outputs.flatMap((o) => o.opaque).sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line);
  const blockers: Record<string, number> = {};
  for (const call of calls) for (const b of call.blockers) blockers[b] = (blockers[b] ?? 0) + 1;
  return {
    calls,
    bindings,
    counts: { calls: calls.length, ready: calls.filter((c) => !c.blockers.length).length, blocked: calls.filter((c) => c.blockers.length).length, blockers },
  };
}
