/**
 * @codemod-models/js-modules-1: JavaScript's two module systems (CommonJS and ES modules) as Node loads
 * them, for jssg codemods. Facts about a file's module kind, its loads and exports, `__dirname` and
 * `import.meta`, how relative specifiers resolve and what blocks a move to ESM; edits for the move; and the
 * target's Node version.
 */
export { bindable, RESERVED, stringValue } from "./ast.ts";
export { declarationsOf, isShadowed, patternNames } from "./scope.ts";
export {
  BUILTINS, dirOf, esmSpecifier, hasExtension, joinPath, relativeSpecifier, REQUIRE_EXTENSIONS, resolveImport, resolveRequire, specifierKind,
  type Resolved, type ResolvedVia, type SpecifierKind,
} from "./specifiers.ts";
export {
  findCommonJsReferences, findExportAssignments, findFileMetaUses, findRequireMembers, findRequires,
  type CommonJsReference, type CommonJsRole, type ExportAssignment, type ExportForm, type FileMetaName, type FileMetaUse, type RequireCall,
  type RequireForm, type RequireMember,
} from "./commonjs.ts";
export { findEsmExports, findImports, hasEsmSyntax, type EsmExport, type ImportFact, type ImportForm } from "./esm.ts";
export { moduleKindOf, packageScopeOf, syntaxOf, type ModuleKind, type ModuleKindFact, type ModuleSyntax, type PackageScope } from "./kind.ts";
export { findCycles, findHazards, isStrict, localDependencies, type Hazard, type HazardKind } from "./hazards.ts";
export {
  addExtension, exportText, exportToEsm, fileMetaShim, importMetaFor, importText, nameAllocator, removeLoad, requireToImport, withSpecifier,
  type ExportOptions, type FileMetaShimOptions, type ImportOptions, type NameAllocator,
} from "./edits.ts";
export { admitsNodeBelow, admitsOldNode, LTS_CODENAMES, nodeTargetBelow, oldNodeTarget, type Evidence } from "./node-target.ts";
