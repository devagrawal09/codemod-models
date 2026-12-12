import type { Edit, SgNode } from "codemod/ast-grep";
import { nameAllocator } from "@codemod-models/js-modules-1";
import { legacyUrlFacts, type LegacyUrlCall, type LegacyUrlRead, type LegacyUrlUse } from "@codemod-models/node-24";
import {
  replaceWithUrlBinding, urlBindingText, urlFieldText, urlPathAndSearchText, urlQueryText, urlSearchParamText, urlText,
} from "@codemod-models/web-platform-1";

export const TODO = "TODO(node-url-parse):";
const NORMALIZATION = "Verify absolute URL or base and normalization before using new URL().";
const CONSUMERS = "Check legacy object/query consumers and field semantics before migrating.";
const OPTIONS = "Review legacy query/host parsing options.";
const COMPLEX = "Review optional, typed, or commented legacy call.";
const UNSTABLE = "Review this dynamic or mutable legacy parser reference.";
const ESCAPE = "Review this escaped legacy parser reference.";

interface InputShape {
  relative: boolean;
  explicitDefaultPort: boolean;
  search: string;
  hash: string;
}

/** Admit only shapes where normalization of the relevant fields is predictable. */
function inputShape(value: string): InputShape | null {
  const absolute = /^(http|https):\/\/([a-zA-Z0-9.-]+)(?::([1-9][0-9]{0,4}))?/.exec(value);
  let rest = value, explicitDefaultPort = false;
  if (absolute) {
    const [prefix, scheme, host, port] = absolute;
    const labels = host!.split(".");
    const domain = /^[A-Za-z]/.test(labels.at(-1)!) && labels.every(label =>
      !/^xn--/i.test(label) && /^[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?$/.test(label));
    const ipv4 = labels.length === 4 && labels.every(label => /^(?:0|[1-9][0-9]{0,2})$/.test(label) && Number(label) <= 255);
    if ((!domain && !ipv4) || host!.length > 253 || labels.some(label => label.length > 63) ||
        (port && Number(port) > 65535)) return null;
    explicitDefaultPort = (scheme === "http" && port === "80") || (scheme === "https" && port === "443");
    rest = value.slice(prefix.length);
  }
  if ((!absolute && !rest.startsWith("/")) || rest.startsWith("//")) return null;
  const pieces = /^((?:\/[A-Za-z0-9_.~/-]*)?)(\?[A-Za-z0-9_.~=&+?-]*)?(#[A-Za-z0-9_.~/-]*)?$/.exec(rest);
  if (!pieces || pieces[0] !== rest || pieces[1]!.split("/").some(s => s === "." || s === "..")) return null;
  return { relative: !absolute, explicitDefaultPort, search: pieces[2] ?? "", hash: pieces[3] ?? "" };
}

function project(
  receiver: string, { field, queryKey }: Pick<LegacyUrlRead, "field" | "queryKey">, input: InputShape,
  parsedQuery: boolean, fresh: (base: string) => string,
): string | null {
  switch (field) {
    case "pathname": return urlFieldText(receiver, field);
    case "search": case "hash": {
      const suffix = input[field];
      return urlFieldText(receiver, field, suffix.length > 1 ? undefined : suffix ? JSON.stringify(suffix) : "null");
    }
    case "path": return urlPathAndSearchText(receiver, fresh("codemodPathURL"), input.search === "?" ? '"?"' : undefined);
    case "query": {
      if (!parsedQuery) return urlQueryText(receiver, input.search ? undefined : "null");
      if (queryKey === undefined || !/^[A-Za-z0-9_~-]+$/.test(queryKey)) return null;
      const pairs = input.search.slice(1).split("&");
      if (pairs.length > 1000 || pairs.filter(part => part.split("=")[0] === queryKey).length > 1) return null;
      return urlSearchParamText(receiver, queryKey, "void 0");
    }
    case "hostname": case "protocol": return input.relative ? null : urlFieldText(receiver, field);
    case "host": case "href": return input.relative || input.explicitDefaultPort ? null : urlFieldText(receiver, field);
    case "port": return input.relative || input.explicitDefaultPort ? null : urlFieldText(receiver, field, "null");
    default: return null;
  }
}

function plan(call: LegacyUrlCall, constructorRef: string, fresh: (base: string) => string): Edit[] | string {
  if (!call.plain) return COMPLEX;
  if (!call.args.length || call.args.length > 3 || call.parseQueryString === null || call.slashesDenoteHost !== false) return OPTIONS;
  const shape = call.input === null ? null : inputShape(call.input);
  if (!shape) return NORMALIZATION;
  const made = urlText({ input: call.args[0]!.text(), base: shape.relative ? '"http://codemod.invalid"' : undefined, constructorRef });
  const consumer = call.consumer;
  if (consumer.kind === "inline") {
    const [read] = consumer.reads;
    const text = project(made, read, shape, call.parseQueryString, fresh);
    if (text !== null) return [read.node.replace(text)];
  } else if (consumer.kind === "destructured") {
    // Only exactly equivalent fields can stay in an object pattern.
    if (consumer.fields.every(field => project("value", { field }, shape, call.parseQueryString!, fresh) === `value.${field}`)) {
      return [call.node.replace(made)];
    }
  } else if (consumer.kind === "local") {
    const edits: Edit[] = [];
    for (const read of consumer.reads) {
      const text = project(consumer.local.text(), read, shape, call.parseQueryString, fresh);
      if (text === null) return CONSUMERS;
      if (read.node.text() !== text) edits.push(read.node.replace(text));
    }
    return [call.node.replace(made), ...edits];
  }
  return CONSUMERS;
}

interface Note { site: SgNode; why: string }

function prefix(node: SgNode, text: string): Edit {
  // Keep the file identity of a node edit; ast-edit's insertBefore puts
  // text on a new line or creates a list item, not an exact text prefix.
  const edit = node.replace(text);
  edit.endPos = edit.startPos;
  return edit;
}

function noteEdits(root: SgNode, notes: Note[], replacements: Edit[]): Edit[] {
  if (!notes.length) return [];
  const comments = root.findAll({ rule: { kind: "comment" } }).filter(n => n.text().includes(TODO));
  const offsets = new Map<number, number>();
  let source = "";
  if (comments.length) {
    // Edit offsets count UTF-8 bytes, while source.slice counts UTF-16 units.
    const wanted = new Set([...comments.map(c => c.range().end.index), ...notes.map(n => n.site.range().start.index)]);
    source = root.text();
    let bytes = root.range().start.index, chars = 0;
    for (const ch of source) {
      if (wanted.has(bytes)) offsets.set(bytes, chars);
      const cp = ch.codePointAt(0)!;
      bytes += cp < 0x80 ? 1 : cp < 0x800 ? 2 : cp < 0x10000 ? 3 : 4;
      chars += ch.length;
    }
  }
  const starts = new Set<number>(), changes: Edit[] = [];
  for (const { site, why } of notes) {
    const { index: start, line } = site.range().start;
    if (starts.has(start) || replacements.some(e => e.startPos <= start && e.endPos > start)) continue;
    const at = offsets.get(start);
    if (at !== undefined && comments.some(c => {
      const end = c.range().end, from = offsets.get(end.index);
      return end.line === line && end.index <= start && from !== undefined && source.slice(from, at).trim() === "";
    })) continue;
    starts.add(start);
    changes.push(prefix(site, `/* ${TODO} ${why} */ `));
  }
  return changes;
}

/** Plan one file's changes. Nothing is committed until the caller calls `commitChanges`. */
export function migrateFile(root: SgNode): { changes: Edit[]; migrated: number; leftForReview: number } {
  const facts = legacyUrlFacts(root);
  if (!facts.bindings.length && !facts.direct.length) return { changes: [], migrated: 0, leftForReview: 0 };
  const names = nameAllocator(root);
  // An imported URL class also declares a type; don't collide with TS type names.
  const typeNames = new Set<string>(), pending = [root];
  while (pending.length) {
    const node = pending.pop()!;
    if (node.kind() === "type_identifier") typeNames.add(node.text());
    pending.push(...node.children().filter(c => c.isNamed()));
  }
  function fresh(base: string) {
    let name: string;
    do name = names.fresh(base); while (typeNames.has(name));
    return name;
  }
  const changes: Edit[] = [], notes: Note[] = [];
  const insertions = new Map<number, { node: SgNode; text: string }>();
  let migrated = 0, leftForReview = 0;
  function handle(use: LegacyUrlUse, ctor: string): boolean {
    if (use.kind === "call") {
      const action = plan(use.call, ctor, fresh);
      if (typeof action !== "string") {
        changes.push(...action);
        migrated++;
        return true;
      }
      notes.push({ site: use.node, why: action });
    } else if (use.canAnnotate) {
      notes.push({ site: use.node, why: use.kind === "escape" ? ESCAPE : use.kind === "unstable" ? UNSTABLE : COMPLEX });
    }
    leftForReview++;
    return false;
  }
  for (const binding of facts.bindings) {
    if (!binding.uses.length) continue;
    if (binding.form === "namespace") {
      for (const use of binding.uses) handle(use, `${binding.local.text()}.URL`);
      continue;
    }
    const alias = fresh("CodemodURL");
    let moved = 0;
    for (const use of binding.uses) if (handle(use, alias)) moved++;
    if (!moved) continue;
    const source = binding.source.text();
    if (moved === binding.uses.length && binding.replaceable) {
      changes.push(replaceWithUrlBinding(binding.declaration, binding.form, alias, source));
    } else {
      const start = binding.statement.range().start.index;
      const form = binding.form === "import" ? "import" : "destructure";
      insertions.set(start, { node: binding.statement, text: (insertions.get(start)?.text ?? "") + urlBindingText(form, alias, source) + "\n" });
    }
  }
  for (const { receiver, use } of facts.direct) handle(use, `(${receiver.text()}.URL)`);
  for (const { node, text } of insertions.values()) changes.push(prefix(node, text));
  return { changes: [...changes, ...noteEdits(root, notes, changes)], migrated, leftForReview };
}
