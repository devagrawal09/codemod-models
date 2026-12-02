import type { SgNode } from "codemod/ast-grep";

import { apiOf, at, findCallsTo, importsOf } from "./bindings.ts";
import * as components from "./components.ts";
import * as composition from "./composition.ts";
import * as global from "./global.ts";
import { sfcOf, isSfcRoot, blockOf } from "./sfc.ts";
import * as template from "./template.ts";
import { checkMajor } from "./version.ts";
import * as write from "./write.ts";

export type { Component, ComponentKind, ComponentOption, DirectiveDefinition, EmitCall, Injection, InstanceUse, LifecycleHook, LocalComponent, Member, Prop, RenderFunction, Watcher } from "./components.ts";
export { DIRECTIVE_HOOKS, LIFECYCLE_HOOKS } from "./components.ts";
export type { CompositionCall, SetupMacro } from "./composition.ts";
export { COMPOSITION_API, SETUP_MACROS } from "./composition.ts";
export type { GlobalApiUse, GlobalRegistration, RootInstance } from "./global.ts";
export { GLOBAL_API } from "./global.ts";
export type { Block, ScriptBlock, Sfc, Splice, StyleBlock, TemplateAttr, TemplateBlock } from "./sfc.ts";
export type { Directive, Element, FilterUse, Interpolation, Listener, SlotUse, TwoWayBinding } from "./template.ts";

export interface VueOptions {
  /** Check that each file's package.json declares Vue 2 before reading it. Default true. */
  checkVersion?: boolean;
}

const OPTIONS = new Set(["checkVersion"]);

/**
 * The Vue 2 model. Call it inside a step and take what you need:
 *
 * ```ts
 * const { findComponents, findLifecycleHooks, renameOption } = vue();
 * for (const c of findComponents(root)) for (const hook of findLifecycleHooks(c)) ...
 * ```
 *
 * Reads .vue files (parse them as `html`: their scripts and template
 * expressions are parsed by the model) and .js/.ts files. Recognizes Vue
 * through its imports from `vue`.
 *
 * Each helper throws, naming the file and its declared range, when the file's
 * package.json doesn't declare Vue 2, unless `checkVersion` is false.
 */
export function vue(options: VueOptions = {}) {
  for (const key of Object.keys(options)) {
    if (!OPTIONS.has(key)) throw new Error(`vue(): unknown option \`${key}\``);
  }
  const check = options.checkVersion !== false;
  const nodeOf = (first: unknown): SgNode | null => {
    if (!first || typeof first !== "object") return null;
    if ("getRoot" in first) return first as SgNode;
    const record = first as { node?: SgNode | null; sfcNode?: SgNode; element?: { sfcNode: SgNode }; directive?: { sfcNode: SgNode } };
    return record.sfcNode ?? record.element?.sfcNode ?? record.directive?.sfcNode ?? record.node ?? null;
  };
  /** `fn`, checking the file of its first argument (a node, or a record) first. */
  const checked =
    <A extends unknown[], R>(fn: (...args: A) => R) =>
    (...args: A): R => {
      const node = nodeOf(args[0]);
      if (check && node) checkMajor(node);
      return fn(...args);
    };

  return {
    // ---- the file
    /** A .vue file's blocks: `template`, `script`, `scriptSetup`, `styles`, `customBlocks`. Pass a .vue file's root (parsed as html). */
    sfcOf: checked(sfcOf),
    /** Whether `root` is a .vue file's root. */
    isSfc: (root: SgNode) => isSfcRoot(root.getRoot().root()),
    /** The block a node of a .vue file's script or template expression is in, or null. */
    blockOf,
    /** `src/App.vue:12`: where a node is, in its file. */
    at,

    // ---- names
    /** The Vue export an expression refers to (`Vue`, `Vue.config.productionTip`, `ref`), through the script's imports, or null. */
    apiOf: checked(apiOf),
    /** Calls to Vue exports by path (`["Vue.extend", "defineComponent"]`). */
    findCallsTo: checked(findCallsTo),
    /** The script's imports from `vue`: local name to export path. */
    importsOf: checked((node: SgNode) => new Map(importsOf(node).byLocal)),

    // ---- components
    /** Components defined in the file: a .vue file's default export, `Vue.extend`, `Vue.component`, `new Vue`, `defineComponent`, inline in `components`. */
    findComponents: checked(components.findComponents),
    /** The component a node is in, or null. */
    componentOf: checked(components.componentOf),
    /** A component's options in order. */
    findOptions: checked(components.findOptions),
    /** One option by name, or null. */
    optionOf: checked(components.optionOf),
    /** Props, from the array or object form, with type, required, default and validator. */
    findProps: checked(components.findProps),
    /** Keys `data` returns. */
    findData: checked(components.findData),
    /** Members of an object option (`computed`, `methods`, `filters`, `directives`, `components`). */
    findMembers: checked(components.findMembers),
    findComputed: checked(components.findComputed),
    findMethods: checked(components.findMethods),
    /** The `watch` option and `this.$watch(...)` calls, with deep and immediate. */
    findWatchers: checked(components.findWatchers),
    /** Lifecycle hook options (`created`, `beforeDestroy`...). */
    findLifecycleHooks: checked(components.findLifecycleHooks),
    /** `components` registrations, with source module and whether they load asynchronously. */
    findLocalComponents: checked(components.findLocalComponents),
    /** `this.$emit(...)` calls with their event names. */
    findEmitCalls: checked(components.findEmitCalls),
    /** `this.$x` uses (`$listeners`, `$scopedSlots`, `$on`, `$set`...), through `const vm = this` too. */
    findInstanceUses: checked(components.findInstanceUses),
    /** The `model` option, with Vue 2's defaults (`value`, `input`). */
    modelOf: checked(components.modelOf),
    /** Whether a component is `functional: true`. */
    isFunctional: checked(components.isFunctional),
    /** The `render` function, its `h` parameter and calls to it. */
    renderOf: checked(components.renderOf),
    /** The `inject` option, array or object form. */
    findInjections: checked(components.findInjections),
    /** `mixins` and `extends` values. */
    findMixins: checked(components.findMixins),
    /** Custom directive definitions, global and local, with their hooks. */
    findDirectiveDefinitions: checked(components.findDirectiveDefinitions),
    /** The module a name is imported from in its script, or null. */
    importSourceOf: checked(components.importSourceOf),

    // ---- global API
    /** Uses of `Vue.*`: calls, `Vue.config.x = ...`, `Vue.prototype.$x = ...`. */
    findGlobalApiUses: checked(global.findGlobalApiUses),
    /** `Vue.component/directive/filter/mixin/use` calls. */
    findGlobalRegistrations: checked(global.findGlobalRegistrations),
    /** `new Vue(...)` with mount target, root component and plugin options (`router`, `store`). */
    findRootInstances: checked(global.findRootInstances),

    // ---- Composition API (2.7)
    /** Calls to Composition API exports (`ref`, `onMounted`...). */
    findCompositionCalls: checked(composition.findCompositionCalls),
    /** `<script setup>` macro calls (`defineProps`, `defineEmits`...). */
    findSetupMacros: checked(composition.findSetupMacros),
    /** Names `<script setup>` exposes to the template. */
    findSetupBindings: checked(composition.findSetupBindings),
    /** A component's `setup()` option value, or null. */
    setupOf: checked(composition.setupOf),

    // ---- template
    /** Template elements (depth first); a tag narrows. */
    findElements: checked(template.findElements),
    /** Directives with parsed values; a name narrows (`model`, `on`, `bind`, `for`, `slot`, custom). */
    findDirectives: checked(template.findDirectives),
    /** `{{ }}` interpolations with parsed expressions. */
    findInterpolations: checked(template.findInterpolations),
    /** Filters (`| name(args)`) in interpolations and `v-bind`. */
    findFilterUses: checked(template.findFilterUses),
    /** Tags used as components. */
    findComponentUses: checked(template.findComponentUses),
    /** Slots passed to components: `v-slot`/`#`, and `slot`/`slot-scope` attributes. */
    findSlotUses: checked(template.findSlotUses),
    /** `v-model` and `:prop.sync`. */
    findTwoWayBindings: checked(template.findTwoWayBindings),
    /** `v-on` listeners; an event narrows. */
    findListeners: checked(template.findListeners),
    /** A plain attribute of an element, by name. */
    attributeOf: template.attributeOf,
    /** An element's directives. */
    directivesOf: template.directivesOf,
    /** An element's attributes as a map. */
    attributesOf: template.attributesOf,
    /** The element holding another, or null. */
    parentOf: template.parentOf,
    /** Whether a tag is an HTML or SVG element. */
    isNativeTag: template.isNativeTag,

    // ---- edits (each returns edits on the file, for commitChanges)
    /** Lift `codemod/ast-edit` edits made on a .vue block's nodes to the file. */
    lift: write.lift,
    /** Several helpers' edits to one file, cut to what they change, as edits that commit together. */
    combineEdits: write.combineEdits,
    renameOption: write.renameOption,
    removeOption: write.removeOption,
    setOptionValue: write.setOptionValue,
    replaceOption: write.replaceOption,
    addOption: write.addOption,
    /** Replace a directive's or interpolation's expression text. */
    replaceValue: template.replaceValue,
    /** Rename an attribute or directive as written. */
    renameAttribute: template.renameAttribute,
    removeAttribute: template.removeAttribute,
    addAttribute: template.addAttribute,
    /** Raw template splices (`{ start, end, text }` in file indexes) as file edits. */
    templateEdits: template.templateEdits,
  };
}

export default vue;
