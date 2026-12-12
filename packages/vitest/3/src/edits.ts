// Edits that write Vitest: imports, `vi.mock` calls, fake-timer options and config files.

import type { SgNode } from "codemod/ast-grep";
import { insertBefore, replace } from "codemod/ast-edit";
import { createFile } from "codemod/files";
import type { CommitChange } from "codemod/workflow";
import { named, stringValue, topLevel, unwrap } from "./ast.ts";
import { findImportsIn, importStatements, MODULE } from "./bindings.ts";
import type { VitestConfig } from "./config.ts";

export interface EnsureImportsOptions {
  /** Where new names go in an existing `vitest` import: before its names (the default) or after them. */
  position?: "first" | "last";
  /**
   * The import statement to add the names to, whatever its source: a
   * migration retargeting another runner's import to `vitest` in the same
   * commit passes it.
   */
  into?: SgNode;
}

/** A name to import: `"vi"`, or `{ name: "beforeAll", as: "before" }` for `beforeAll as before`. */
export type ImportName = string | { name: string; as: string };

const nameOf = (n: ImportName): string => (typeof n === "string" ? n : n.name);
const localOf = (n: ImportName): string => (typeof n === "string" ? n : n.as);
const specText = (n: ImportName): string => (nameOf(n) === localOf(n) ? nameOf(n) : `${nameOf(n)} as ${localOf(n)}`);

/** `import { a, b as c } from "vitest";`: a new import statement's text. */
export function importText(names: ImportName[]): string {
  return `import { ${names.map(specText).join(", ")} } from "${MODULE}";`;
}

/**
 * Import `names` from `vitest` in `node`'s file: into its existing named
 * `vitest` import, else as a new statement before the file's first
 * statement (after a hashbang and directives). Names already imported
 * under the same local name are left alone.
 */
export function ensureImportsIn(node: SgNode, names: ImportName[], options: EnsureImportsOptions = {}): CommitChange[] {
  const have = new Set(findImportsIn(node).filter((i) => !i.typeOnly).map((i) => `${i.name} as ${i.local}`));
  if (options.into)
    for (const spec of options.into.findAll({ rule: { kind: "import_specifier" } }))
      have.add(`${spec.field("name")?.text() ?? ""} as ${(spec.field("alias") ?? spec.field("name"))?.text() ?? ""}`);
  const keys = names.map((n) => `${nameOf(n)} as ${localOf(n)}`);
  const missing = names.filter((n, i) => !have.has(keys[i]) && keys.indexOf(keys[i]) === i);
  if (!missing.length) return [];
  const list = missing.map(specText).join(", ");
  const statement = options.into ?? importStatements(node).find((s) => !s.children().some((c) => c.kind() === "type") && s.find({ rule: { kind: "named_imports" } }));
  if (statement) {
    const group = statement.find({ rule: { kind: "named_imports" } })!;
    const specs = named(group);
    if (specs.length) {
      const at = options.position === "last" ? specs.at(-1)! : specs[0];
      if (options.position === "last") return [replace(at, `${at.text()}, ${list}`)];
      // insertBefore doesn't take a one-specifier group as a list.
      return [replace(at, `${list}, ${at.text()}`)];
    }
    return [replace(group, `{ ${list} }`)];
  }
  const text = importText(missing);
  const first = topLevel(node).find((s) => s.kind() !== "hash_bang_line" && !(s.kind() === "expression_statement" && stringValue(named(s)[0]) !== null));
  if (first) return [insertBefore(first, text)];
  const root = node.getRoot().root();
  return [replace(root, root.text() + (root.text() && !root.text().endsWith("\n") ? "\n" : "") + text + "\n")];
}

/** The text of a `vi.mock` call: `vi.mock("./db", () => ({ ... }))`. */
export function mockCallText(module: string, factory?: string, options: { method?: "mock" | "doMock"; vi?: string } = {}): string {
  return `${options.vi ?? "vi"}.${options.method ?? "mock"}(${JSON.stringify(module)}${factory ? `, ${factory}` : ""})`;
}

/** Vitest's fake-timer option names, for checking a migrated options object. */
export const FAKE_TIMER_OPTIONS = new Set(["now", "toFake", "loopLimit", "shouldAdvanceTime", "advanceTimeDelta", "shouldClearNativeTimers"]);

/** `{ shouldAdvanceTime: true, loopLimit: 500 }`: an options object for `vi.useFakeTimers`, values as source text. */
export function fakeTimersOptionsText(options: Record<string, string>): string {
  for (const key of Object.keys(options)) if (!FAKE_TIMER_OPTIONS.has(key)) throw new Error(`vitest: unknown fake-timer option ${key}`);
  return `{ ${Object.entries(options).map(([k, v]) => `${k}: ${v}`).join(", ")} }`;
}

export interface ConfigFileOptions {
  /** Lines put first (comments carried from another file). */
  header?: string[];
}

/** A vitest.config file's text: `defineConfig({ test })`, the options as JSON. */
export function configFileText(test: Record<string, unknown>, options: ConfigFileOptions = {}): string {
  return [...(options.header ?? []), 'import { defineConfig } from "vitest/config";', "", `export default defineConfig(${JSON.stringify({ test }, null, 2)});`, ""].join("\n");
}

/** Create `dir`/`name` (vitest.config.mjs by default) with `test`. */
export function createConfig(dir: string, test: Record<string, unknown>, options: ConfigFileOptions & { name?: string } = {}): CommitChange[] {
  const path = `${dir === "." || dir === "" ? "" : `${dir}/`}${options.name ?? "vitest.config.mjs"}`;
  return [createFile(path, configFileText(test, options))];
}

/**
 * Set `test.<key>` in a config to `valueText` (source text): replace the
 * option, add it to `test`, or add `test` to the config object.
 */
export function setTestOptionIn(config: VitestConfig, key: string, valueText: string): CommitChange[] {
  const option = config.options?.find((o) => o.key === key);
  if (option) return [replace(option.value, valueText)];
  const property = /^[A-Za-z_$][\w$]*$/.test(key) ? key : JSON.stringify(key);
  const test = unwrap(config.testNode);
  if (test?.kind() === "object") {
    const entries = named(test);
    if (entries.length) return [replace(entries.at(-1)!, `${entries.at(-1)!.text()}, ${property}: ${valueText}`)];
    return [replace(test, `{ ${property}: ${valueText} }`)];
  }
  if (config.testNode) throw new Error(`vitest: ${config.file}: \`test\` isn't an object literal`);
  const object = config.configNode;
  if (!object) throw new Error(`vitest: ${config.file}: no exported config object to add \`test\` to`);
  const entries = named(object);
  const text = `test: { ${property}: ${valueText} }`;
  if (entries.length) return [replace(entries.at(-1)!, `${entries.at(-1)!.text()}, ${text}`)];
  return [replace(object, `{ ${text} }`)];
}
