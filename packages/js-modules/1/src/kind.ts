import { files } from "codemod/files";
import { fileOf, programOf, type Node } from "./ast.ts";
import { findCommonJsReferences, findFileMetaUses } from "./commonjs.ts";
import { hasEsmSyntax } from "./esm.ts";
import { dirOf } from "./specifiers.ts";

export type ModuleKind = "esm" | "commonjs";

export interface PackageScope {
  /** The nearest package.json, relative to the target; null when there is none up to the target's root. */
  packageJson: string | null;
  /** Its `"type"`, when it is `module` or `commonjs`. */
  type: "module" | "commonjs" | null;
}

/** The nearest package.json above `path` and its `"type"`. */
export function packageScopeOf(path: string): PackageScope {
  let dir = dirOf(path.replace(/\\/g, "/").replace(/^\.\//, ""));
  for (;;) {
    const manifest = dir ? `${dir}/package.json` : "package.json";
    let text: string | undefined;
    try {
      text = files.read(manifest);
    } catch {
      text = undefined;
    }
    if (text !== undefined) {
      let type: unknown;
      try {
        type = (JSON.parse(text) as { type?: unknown }).type;
      } catch {
        type = undefined;
      }
      return { packageJson: manifest, type: type === "module" || type === "commonjs" ? type : null };
    }
    if (!dir) return { packageJson: null, type: null };
    dir = dirOf(dir);
  }
}

export interface ModuleSyntax {
  /** `import`/`export` or `import.meta`. */
  esm: boolean;
  /** Unshadowed `require`, `module`, `exports`, `__dirname` or `__filename`. */
  commonjs: boolean;
}

/** Which module syntaxes the file uses. */
export function syntaxOf(root: Node): ModuleSyntax {
  const program = programOf(root);
  return {
    esm: hasEsmSyntax(program),
    commonjs: findCommonJsReferences(program).some((r) => !r.shadowed) ||
      findFileMetaUses(program).some((u) => (u.name === "__dirname" || u.name === "__filename") && !u.shadowed && u.access !== "declare"),
  };
}

export interface ModuleKindFact extends PackageScope {
  path: string;
  /** How Node loads it. */
  kind: ModuleKind;
  /**
   * Why: `extension` (`.mjs`, `.cjs`, `.mts`, `.cts`), `package-type` (the nearest package.json's `"type"`),
   * `syntax-detection` (no `"type"`, ESM syntax only: Node 22.7+ loads it as ESM) or `default` (CommonJS).
   */
  source: "extension" | "package-type" | "syntax-detection" | "default";
  syntax: ModuleSyntax;
}

/** How Node loads a file, and which module syntaxes it holds. `root` is the file's parsed root. */
export function moduleKindOf(root: Node, path: string = fileOf(root)): ModuleKindFact {
  const scope = packageScopeOf(path);
  const syntax = syntaxOf(root);
  const base = { path, ...scope, syntax };
  if (/\.m[jt]s$/.test(path)) return { ...base, kind: "esm", source: "extension" };
  if (/\.c[jt]s$/.test(path)) return { ...base, kind: "commonjs", source: "extension" };
  if (scope.type) return { ...base, kind: scope.type === "module" ? "esm" : "commonjs", source: "package-type" };
  if (syntax.esm && !syntax.commonjs) return { ...base, kind: "esm", source: "syntax-detection" };
  return { ...base, kind: "commonjs", source: "default" };
}
