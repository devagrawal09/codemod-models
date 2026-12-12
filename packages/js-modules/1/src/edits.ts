import type { Edit } from "codemod/ast-grep";
import { fileOf, hasComment, isTopLevel, named, programOf, walk, type Node } from "./ast.ts";
import type { ExportAssignment, FileMetaUse, RequireCall } from "./commonjs.ts";
import type { ImportFact } from "./esm.ts";
import { esmSpecifier } from "./specifiers.ts";

export interface NameAllocator {
  /** `base`, or `base2`, `base3`... whichever the file doesn't use and this allocator hasn't handed out. */
  fresh(base: string): string;
  /** Whether the file uses `name` as an identifier. */
  uses(name: string): boolean;
}

/** Fresh local names for one file's edits, so that several helpers' new bindings don't collide. */
export function nameAllocator(root: Node): NameAllocator {
  const used = new Set(
    walk(programOf(root))
      .filter((n) => ["identifier", "shorthand_property_identifier", "shorthand_property_identifier_pattern"].includes(n.kind()))
      .map((n) => n.text()),
  );
  const allocated = new Set(used);
  return {
    fresh(base) {
      let name = base;
      for (let suffix = 2; allocated.has(name); ++suffix) name = `${base}${suffix}`;
      allocated.add(name);
      return name;
    },
    uses: (name) => used.has(name),
  };
}

export interface ImportOptions {
  /**
   * For a destructured require: `default` (the default) imports the module object and destructures it, as
   * `require` did (`import m from "x"; const { a } = m;`), which works for every CommonJS module; `named`
   * imports the names (`import { a } from "x"`), which needs the module to be ESM or its names to be statically
   * detectable.
   */
  style?: "default" | "named";
  /** The local name for the module object of a `default`-style destructured import (see `nameAllocator`). */
  moduleName?: string;
  /** The specifier to write instead of the one in the call, quoted like it (see `esmSpecifier`). */
  specifier?: string;
  /** Add `with { type: "json" }` to a JSON import. Default true for `.json` specifiers. */
  jsonAttribute?: boolean;
}

function quoted(source: Node, specifier?: string): string {
  if (specifier === undefined) return source.text();
  const quote = source.text()[0] === "'" ? "'" : '"';
  return quote + specifier + quote;
}

/**
 * The `import` that replaces a top-level require's statement, or null when its form has none (`member`,
 * `expression`, non-static or non-plain destructuring). `require("x");` becomes `import "x";`,
 * `const x = require("x")` becomes `import x from "x";`.
 */
export function importText(call: RequireCall, options: ImportOptions = {}): string | null {
  if (!call.static || !call.argument) return null;
  const source = quoted(call.argument, options.specifier);
  const attribute = (options.jsonAttribute ?? true) && call.json ? ' with { type: "json" }' : "";
  switch (call.form) {
    case "side-effect":
      return `import ${source}${attribute};`;
    case "binding":
      return `import ${call.binding!.text()} from ${source}${attribute};`;
    case "destructured": {
      if (!call.names) return null;
      if (options.style === "named") {
        const list = call.names.map((n) => (n.imported === n.local ? n.local : `${n.imported} as ${n.local}`)).join(", ");
        return `import { ${list} } from ${source}${attribute};`;
      }
      const name = options.moduleName ?? "__cjsModule";
      return `import ${name} from ${source}${attribute};\nconst ${call.binding!.text()} = ${name};`;
    }
    default:
      return null;
  }
}

/** `importText` as an edit of the require's statement. */
export function requireToImport(call: RequireCall, options: ImportOptions = {}): Edit | null {
  const text = importText(call, options);
  return text === null ? null : call.statement.replace(text);
}

/**
 * Drop a standalone default-only import or single untyped `const x = require("m")` at file scope.
 * The caller proves the binding is unused after its edits and that dropping the load is safe.
 * Leave a boundary with `"empty-statement"` or preserve ESM syntax with `"module-marker"` if needed.
 */
export function removeLoad(
  load: ImportFact | RequireCall,
  keep?: "empty-statement" | "module-marker",
): Edit | null {
  if ("statement" in load) {
    const { statement, node } = load;
    if (!load.topLevel || !load.static || load.shadowed || load.optional || load.form !== "binding" ||
        load.declarationKind !== "const" || named(statement).length !== 1 || node.parent()?.field("type") ||
        node.children().some((n) => n.kind() === "type_arguments") || hasComment(statement) ||
        keep === "module-marker") return null;
    return statement.replace(keep ? ";" : "");
  }
  const { node } = load;
  if (!isTopLevel(node) || load.form !== "static" || !load.default || load.namespace ||
      load.named.length || load.typeOnly || load.attributes || hasComment(node)) return null;
  const clause = named(node).find((child) => child.kind() === "import_clause");
  if (!clause || named(node).length !== 2 || named(clause).length !== 1) return null;
  return node.replace(keep === "module-marker" ? "export {};" : keep ? ";" : "");
}

export interface ExportOptions {
  /**
   * For a named export: the local to declare and export under the name (`const local = value; export { local as
   * name };`), for when the file already uses the name. Without it: `export const name = value;`.
   */
  local?: string;
}

/**
 * The `export` that replaces a top-level CommonJS export's statement, or null when it has none (computed,
 * `Object.defineProperty`, compound assignment, not bindable). `module.exports = v` becomes `export default v;`
 * (parenthesized for function and class expressions, which would otherwise become declarations).
 */
export function exportText(assignment: ExportAssignment, options: ExportOptions = {}): string | null {
  if (!assignment.value || assignment.operator !== "=" || !assignment.bindable || assignment.name === null) return null;
  const value = assignment.value.text();
  if (assignment.name === "default") {
    const parens = ["function_expression", "function", "generator_function", "class", "sequence_expression"].includes(assignment.value.kind());
    return `export default ${parens ? `(${value})` : value};`;
  }
  if (options.local) return `const ${options.local} = ${value};\nexport { ${options.local} as ${assignment.name} };`;
  return `export const ${assignment.name} = ${value};`;
}

/** `exportText` as an edit of the assignment's statement. */
export function exportToEsm(assignment: ExportAssignment, options: ExportOptions = {}): Edit | null {
  const text = exportText(assignment, options);
  return text === null ? null : assignment.statement.replace(text);
}

export interface FileMetaShimOptions {
  /** Declare `__dirname`. */
  dirname?: boolean;
  /** Declare `__filename`. */
  filename?: boolean;
  /** Local names for the `node:path` `dirname` and `node:url` `fileURLToPath` imports (see `nameAllocator`). */
  names?: { dirname?: string; fileURLToPath?: string };
}

/**
 * Lines that declare `__dirname` and `__filename` in an ESM file from `import.meta.url`, for targets older than
 * Node 20.11 (which has `import.meta.dirname` and `import.meta.filename`, see `importMetaFor`). Ends with a newline.
 */
export function fileMetaShim(options: FileMetaShimOptions): string {
  const url = options.names?.fileURLToPath ?? "fileURLToPath";
  const path = options.names?.dirname ?? "dirname";
  let text = "";
  if (options.dirname) text += `import { dirname as ${path} } from "node:path";\n`;
  if (options.dirname || options.filename) text += `import { fileURLToPath as ${url} } from "node:url";\n`;
  if (options.filename) text += `const __filename = ${url}(import.meta.url);\n`;
  if (options.dirname) text += `const __dirname = ${path}(${url}(import.meta.url));\n`;
  return text;
}

/** `import.meta.dirname` for a `__dirname` read, `import.meta.filename` for `__filename` (Node 20.11+). Null for other uses. */
export function importMetaFor(use: FileMetaUse): Edit | null {
  if (use.shadowed || use.access !== "read") return null;
  const replacement = use.name === "__dirname" ? "import.meta.dirname" : use.name === "__filename" ? "import.meta.filename" : null;
  if (!replacement) return null;
  return use.node.kind() === "shorthand_property_identifier" ? use.node.replace(`${use.name}: ${replacement}`) : use.node.replace(replacement);
}

/** An edit of a specifier's string node to `specifier`, keeping its quotes. */
export function withSpecifier(source: Node, specifier: string): Edit {
  return source.replace(quoted(source, specifier));
}

/**
 * The edit that makes a relative specifier load in ESM what `require` loads today: the extension, or the
 * directory's `main` or `index` file (`./lib` to `./lib/index.js`). Null when it already names the file, isn't
 * relative or doesn't resolve. `from` defaults to the node's file.
 */
export function addExtension(source: Node, from: string = fileOf(source)): Edit | null {
  const text = source.text();
  if (source.kind() !== "string" || text.includes("\\")) return null;
  const specifier = text.slice(1, -1);
  const next = esmSpecifier(from, specifier);
  return next === null || next === specifier ? null : withSpecifier(source, next);
}
