// Vue 3's Composition API (`ref`, `computed`, `onMounted`...), `setup()`
// and `<script setup>`'s macros.

import type { SgNode } from "codemod/ast-grep";

import { apiOf, findCallsTo, namedChildren, unquote } from "./bindings.ts";
import { optionOf, type Component } from "./components.ts";
import { scriptRoots, sfcOf, isSfcRoot } from "./sfc.ts";

/** Vue 3's Composition API and render exports. */
export const COMPOSITION_API = [
  "ref", "shallowRef", "isRef", "toRef", "toRefs", "toValue", "unref", "proxyRefs", "customRef", "triggerRef",
  "reactive", "isReactive", "isReadonly", "isProxy", "shallowReactive", "markRaw", "toRaw", "readonly", "shallowReadonly",
  "computed", "watch", "watchEffect", "watchPostEffect", "watchSyncEffect", "effectScope", "getCurrentScope", "onScopeDispose", "onWatcherCleanup",
  "onBeforeMount", "onMounted", "onBeforeUpdate", "onUpdated", "onBeforeUnmount", "onUnmounted", "onErrorCaptured",
  "onActivated", "onDeactivated", "onServerPrefetch", "onRenderTracked", "onRenderTriggered",
  "provide", "inject", "hasInjectionContext", "getCurrentInstance", "useSlots", "useAttrs", "useModel", "useTemplateRef", "useId",
  "useCssModule", "useCssVars", "nextTick", "h", "resolveComponent", "resolveDirective", "withDirectives", "createVNode",
  "defineComponent", "defineAsyncComponent", "defineCustomElement", "createApp", "createSSRApp", "version",
] as const;

/** `<script setup>`'s compiler macros. */
export const SETUP_MACROS = ["defineProps", "defineEmits", "defineExpose", "defineOptions", "defineSlots", "defineModel", "withDefaults"] as const;

export interface CompositionCall {
  node: SgNode;
  /** The export called: `ref`, `onMounted`. */
  api: string;
  argNodes: SgNode[];
}

/** Calls to Vue's Composition API exports (named imports from `vue`). `name` narrows to one. */
export function findCompositionCalls(root: SgNode, name?: string): CompositionCall[] {
  const names = name ? [name] : (COMPOSITION_API as readonly string[]);
  return scriptRoots(root).flatMap((program) =>
    findCallsTo(program, names).map((call) => ({ node: call, api: apiOf(call.field("function"))!, argNodes: namedChildren(call.field("arguments")) })),
  );
}

export interface SetupMacro {
  node: SgNode;
  name: (typeof SETUP_MACROS)[number];
  /** `defineProps<T>()`'s type argument, or null. */
  typeNode: SgNode | null;
  argNodes: SgNode[];
  /** `const props = defineProps(...)`: the declared name, or null. */
  bindingNode: SgNode | null;
}

/** Macro calls in `<script setup>` (globals there, not imports). */
export function findSetupMacros(root: SgNode): SetupMacro[] {
  if (!isSfcRoot(root.getRoot().root())) return [];
  const setup = sfcOf(root).scriptSetup?.node;
  if (!setup) return [];
  return setup
    .findAll({ rule: { kind: "call_expression" } })
    .filter((call) => (SETUP_MACROS as readonly string[]).includes(call.field("function")?.text() ?? ""))
    .map((call) => {
      const declarator = call.ancestors().find((a) => a.is("variable_declarator"));
      return {
        node: call,
        name: call.field("function")!.text() as SetupMacro["name"],
        typeNode: call.field("type_arguments") ?? null,
        argNodes: namedChildren(call.field("arguments")),
        bindingNode: declarator?.field("value")?.id() === call.id() ? declarator.field("name") : null,
      };
    });
}

/** A component's `setup()` function, or null. */
export function setupOf(component: Component): SgNode | null {
  const option = optionOf(component, "setup");
  return option?.valueNode ?? null;
}

/** Bindings `<script setup>` exposes to the template: its top-level variables, functions, classes and imports. */
export function findSetupBindings(root: SgNode): { name: string; node: SgNode }[] {
  if (!isSfcRoot(root.getRoot().root())) return [];
  const setup = sfcOf(root).scriptSetup?.node;
  if (!setup) return [];
  const out: { name: string; node: SgNode }[] = [];
  const addPattern = (pattern: SgNode | null) => {
    if (!pattern) return;
    if (pattern.is("identifier") || pattern.is("shorthand_property_identifier_pattern")) out.push({ name: pattern.text(), node: pattern });
    else for (const child of namedChildren(pattern)) addPattern(child.is("pair_pattern") ? child.field("value") : child);
  };
  for (const statement of setup.children()) {
    if (statement.is("import_statement")) {
      if (statement.text().startsWith("import type")) continue;
      for (const id of statement.children().find((c) => c.is("import_clause"))?.findAll({ rule: { kind: "identifier" } }) ?? []) {
        const spec = id.parent();
        if (spec?.is("import_specifier") && spec.field("name")?.id() === id.id() && spec.field("alias")) continue;
        out.push({ name: id.text(), node: id });
      }
    } else if (statement.is("lexical_declaration") || statement.is("variable_declaration")) {
      for (const d of namedChildren(statement)) if (d.is("variable_declarator")) addPattern(d.field("name"));
    } else if (statement.is("function_declaration") || statement.is("class_declaration")) {
      const name = statement.field("name");
      if (name) out.push({ name: name.text(), node: name });
    }
  }
  return out;
}

export { unquote };
