import { files } from "codemod/files";
import type { SgNode } from "codemod/ast-grep";
import { stringPluginPreservesPageExtensions } from "./index.ts";
import { PLUGIN_MODULE as plugin } from "./plugin.ts";

const named = (node: SgNode) => node.children().filter(child => child.isNamed() && child.kind() !== "comment");
const hasTypeModifier = (node: SgNode) => node.children().some(child => child.kind() === "type");

/** The plugin merges these options into an ordinary object. Never infer its identity from this list. */
const PLUGIN_SETS: ReadonlySet<string> = new Set(["turbopack", "experimental", "webpack", "env"]);

interface ConfigSyntax {
  identifierName(node: SgNode | null | undefined): string | null;
  stringValue(node: SgNode | null | undefined): string | null;
  localDeclaration(root: SgNode, name: string): { valueNode: SgNode; nameNode: SgNode } | null;
  configReferenceNodes(root: SgNode): SgNode[];
  usesPackageResolution(dir: string, request: string): boolean;
}

export interface IntlPluginProof {
  maySet: ReadonlySet<string>;
  /** Only measured for this exact release, independently of extension preservation. */
  preservesExperimentalLightningCss: boolean;
  imported: SgNode;
  binding: SgNode;
  factoryCall: SgNode;
  wrapperCall: SgNode;
}

/** Only the direct default import, one literal factory argument, and its sole exported call. */
export function intlPluginProof(root: SgNode, dir: string, wrappers: string[], syntax: ConfigSyntax): IntlPluginProof | null {
  if (wrappers.length !== 1 || !syntax.usesPackageResolution(dir, plugin)) return null;
  const { identifierName, stringValue, localDeclaration, configReferenceNodes } = syntax;
  try {
    if (!stringPluginPreservesPageExtensions(dir)) return null;
    const imports = named(root).filter(node => node.kind() === "import_statement" &&
      !hasTypeModifier(node) && stringValue(node.field("source")) === plugin);
    if (imports.length !== 1) return null;
    const imported = imports[0]!;
    const clause = named(imported).find(node => node.kind() === "import_clause");
    const binding = clause && named(clause).length === 1 ? named(clause)[0] : null;
    const factory = identifierName(binding);
    if (!binding || !factory) return null;
    const wrapper = wrappers[0]!;
    const declaration = localDeclaration(root, wrapper);
    const wrapperBinding = declaration?.nameNode;
    const factoryCall = declaration?.valueNode;
    if (!wrapperBinding || !factoryCall || wrapperBinding.parent()?.parent()?.child(0)?.kind() !== "const" ||
        factoryCall.kind() !== "call_expression" || identifierName(factoryCall.field("function")) !== factory) return null;
    const args = factoryCall.field("arguments");
    const values = args ? named(args) : [];
    if (values.length !== 1 || values[0]!.kind() !== "string" || stringValue(values[0]) === null) return null;
    const exportStatement = named(root).find(node => node.kind() === "export_statement" &&
      node.children().some(child => child.kind() === "default"));
    const wrapperCall = exportStatement?.field("value");
    if (!wrapperCall || wrapperCall.kind() !== "call_expression" ||
        identifierName(wrapperCall.field("function")) !== wrapper) return null;
    const wrapperArgs = wrapperCall.field("arguments");
    if (!wrapperArgs || named(wrapperArgs).length !== 1) return null;
    const refs = configReferenceNodes(root);
    if (refs.filter(node => identifierName(node) === factory).length !== 2 ||
        refs.filter(node => identifierName(node) === wrapper).length !== 2) return null;
    const prefix = dir === "." || !dir ? "" : `${dir}/`;
    const version = JSON.parse(files.read(`${prefix}node_modules/next-intl/package.json`)).version;
    return { maySet: PLUGIN_SETS, preservesExperimentalLightningCss: version === "4.14.9", imported, binding, factoryCall, wrapperCall };
  } catch { return null; }
}
