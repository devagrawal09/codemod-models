// The root instance and the global API: `new Vue({...}).$mount(el)` becomes
// `createApp(App)` with what the file registered on `Vue` moved onto the app.

import type { Edit, SgNode } from "codemod/ast-grep";
import { optionObjects } from "./script.ts";
import { code, ensureImport, freshName, remove, replace } from "codemod/ast-edit";

import { importFromVue, removeStatement, isIdentifierName, type Rule, type RuleContext } from "./shared.ts";

/** Plugins whose Vue 2 install the app's `use` replaces: `Vue.use(Router)` in the router's own file. */
const PLUGINS_INSTALLED_BY_THE_APP = ["vue-router", "vuex", "vue-i18n", "pinia"];

function statementOf(node: SgNode): SgNode | null {
  for (const a of [node, ...node.ancestors()]) {
    if (a.is("expression_statement") || a.is("lexical_declaration") || a.is("variable_declaration") || a.is("export_statement")) {
      return a.parent()?.is("program") ? a : null;
    }
    if (a.is("statement_block") || a.is("program")) return null;
  }
  return null;
}

export const createAppRule: Rule = {
  name: "createApp",
  files: "all",
  run(root, ctx) {
    const { m } = ctx;
    const edits: Edit[] = [];
    const instances = m.findRootInstances(root);
    for (const bus of instances.filter((r) => r.isEventBus)) {
      ctx.manual(bus.node, "new Vue() as an event bus", "Vue 3 instances have no $on, $off or $once; use an emitter such as mitt");
    }
    const mounted = instances.filter((r) => !r.isEventBus);
    if (mounted.length !== 1) {
      for (const r of mounted) ctx.manual(r.node, "new Vue()", "several root instances in one file; create an app for each with createApp()");
      return edits;
    }
    const r = mounted[0];
    const holder = statementOf(r.mountCall ?? r.node);
    if (!holder) {
      ctx.manual(r.node, "new Vue()", "the root instance is inside a function or an expression; turn it into createApp(...).mount(...) by hand");
      return edits;
    }
    const lift = (edit: Edit | null) => (edit ? m.lift(r.node, [edit]) : []);
    const { name: createApp, edit: importEdit } = importFromVue(r.node, "createApp");
    edits.push(...lift(importEdit));
    const app = freshName(r.node, "app");
    const lines: string[] = [];
    // The root component: `render: h => h(App)` gives App; otherwise the options left after the app's own.
    const entries = r.component.node.is("object") ? m.findOptions(r.component) : [];
    const appOptions = new Set(["el", ...r.pluginOptions.map((p) => p.name)]);
    const rest = entries.filter((o) => !appOptions.has(o.name) && !(r.appNode && o.name === "render"));
    let rootText: string;
    if (r.appNode && rest.length === 0) rootText = r.appNode.text();
    else {
      rootText = `{\n${rest.map((o) => `  ${o.node.text()},`).join("\n")}\n}`;
      if (rest.some((o) => o.name === "template") || (!r.appNode && !rest.some((o) => o.name === "render"))) {
        ctx.manual(r.node, "new Vue({ template })", "the root renders an in-DOM or string template, which needs Vue 3's full build (vue/dist/vue.esm-bundler.js)");
      }
    }
    lines.push(`const ${app} = ${createApp}(${rootText});`);

    // What this file registers on Vue, in order, moved onto the app.
    const filters: string[] = [];
    for (const use of m.findGlobalApiUses(root)) {
      const statement = use.statementNode;
      const [head, ...tail] = use.path.split(".");
      const args = use.argNodes.map((a) => a.text()).join(", ");
      let line: string | null | undefined;
      if (use.node.is("call_expression") && ["use", "component", "directive", "mixin"].includes(use.path)) line = `${app}.${use.path}(${args});`;
      else if (use.path === "filter" && use.node.is("call_expression")) {
        const [nameArg, fn] = use.argNodes;
        const name = nameArg?.is("string") ? nameArg.text().slice(1, -1) : null;
        if (name && fn) {
          filters.push(`${isIdentifierName(name) ? name : JSON.stringify(name)}: ${fn.text()}`);
          line = null;
        }
      } else if (head === "prototype" && use.valueNode && tail.length === 1) line = `${app}.config.globalProperties.${tail[0]} = ${use.valueNode.text()};`;
      else if (head === "config" && use.valueNode && tail.length === 1) {
        const key = tail[0];
        if (key === "productionTip" || key === "devtools") line = null;
        else if (key === "ignoredElements") {
          line = `${app}.config.compilerOptions.isCustomElement = (tag) => ${use.valueNode.text()}.some((name) => (typeof name === "string" ? name === tag : name.test(tag)));`;
        } else if (key === "keyCodes") {
          ctx.manual(use.node, "Vue.config.keyCodes", "Vue 3 has no custom key codes; use the key's name as the modifier (@keyup.page-down)");
          continue;
        } else line = `${app}.config.${key} = ${use.valueNode.text()};`;
      }
      if (line === undefined || !statement) continue;
      if (line !== null) lines.push(line);
      edits.push(...m.lift(statement, [removeStatement(statement)]));
    }
    if (filters.length) lines.push(`${app}.config.globalProperties.$filters = {\n${filters.map((f) => `  ${f},`).join("\n")}\n};`);
    for (const plugin of r.pluginOptions) {
      const value = plugin.valueNode;
      lines.push(`${app}.use(${value && value.text() !== plugin.name ? value.text() : plugin.name});`);
    }
    const mountArg = r.mountNode?.text();
    const declarator = holder.is("lexical_declaration") || holder.is("variable_declaration") ? holder.find({ rule: { kind: "variable_declarator" } }) : null;
    const instanceName = declarator?.field("name")?.text();
    if (mountArg) lines.push(instanceName ? `const ${instanceName} = ${app}.mount(${mountArg});` : `${app}.mount(${mountArg});`);
    else ctx.manual(r.node, "new Vue()", "the root instance mounts nowhere; call app.mount(el) where it should");
    if (holder.is("export_statement")) ctx.manual(holder, "export default new Vue()", "the file exported the root instance; export the app or the mounted instance instead");
    edits.push(...m.lift(holder, [holder.replace(lines.join("\n"))]));
    return edits;
  },
};

/** Global API calls that have Vue 3 exports: `Vue.nextTick`, `Vue.set`, `Vue.extend`... */
export const globalApiRule: Rule = {
  name: "global API",
  files: "all",
  run(root, ctx) {
    const { m } = ctx;
    const edits: Edit[] = [];
    const named = (node: SgNode, name: string) => {
      const { name: local, edit } = importFromVue(node, name);
      if (edit) edits.push(...m.lift(node, [edit]));
      return local;
    };
    for (const use of m.findGlobalApiUses(root)) {
      const callee = use.node.is("call_expression") ? use.node.field("function")! : use.node;
      switch (use.path) {
        case "nextTick":
          edits.push(...m.lift(callee, [callee.replace(named(callee, "nextTick"))]));
          break;
        case "observable":
          edits.push(...m.lift(callee, [callee.replace(named(callee, "reactive"))]));
          break;
        case "extend":
          edits.push(...m.lift(callee, [callee.replace(named(callee, "defineComponent"))]));
          break;
        case "version":
          edits.push(...m.lift(callee, [callee.replace(named(callee, "version"))]));
          break;
        case "set":
        case "delete": {
          const edit = setOrDelete(use.node, use.path, use.argNodes, ctx);
          if (edit) edits.push(...m.lift(use.node, [edit]));
          break;
        }
        case "use": {
          const plugin = use.argNodes[0];
          const source = plugin?.is("identifier") ? m.importSourceOf(plugin, plugin.text()) : null;
          if (source && PLUGINS_INSTALLED_BY_THE_APP.includes(source) && use.statementNode) {
            // The app installs it: `app.use(router)` from the root instance's options.
            edits.push(...m.lift(use.statementNode, [removeStatement(use.statementNode)]));
            break;
          }
          ctx.manual(use.node, `Vue.${use.path}`, "Vue 3 registers on an app; move this to the file that calls createApp (app.use)");
          break;
        }
        case "compile":
          ctx.manual(use.node, "Vue.compile", "compile templates with vue/compiler-dom or use the full build");
          break;
        default:
          ctx.manual(use.node, `Vue.${use.path}`, "Vue 3 has no global Vue; move this onto the app (app.component, app.directive, app.mixin, app.config, app.config.globalProperties)");
      }
    }
    return edits;
  },
};

/** `this.$set(o, k, v)` and `this.$delete(o, k)`: Vue 3 tracks plain assignment and delete. */
export const instanceSetRule: Rule = {
  name: "$set and $delete",
  files: "all",
  run(root, ctx) {
    const { m } = ctx;
    const edits: Edit[] = [];
    for (const component of optionObjects(root, m)) {
      for (const use of m.findInstanceUses(component)) {
        if (use.name !== "$set" && use.name !== "$delete") continue;
        const call = use.node.parent();
        if (!call?.is("call_expression")) continue;
        const args = call.field("arguments")!.children().filter((c) => c.isNamed() && !c.is("comment"));
        const edit = setOrDelete(call, use.name.slice(1) as "set" | "delete", args, ctx);
        if (edit) edits.push(...m.lift(call, [edit]));
      }
    }
    return edits;
  },
};

function setOrDelete(call: SgNode, kind: "set" | "delete", args: SgNode[], ctx: RuleContext): Edit | null {
  const [target, key, value] = args;
  if (!target || !key || (kind === "set" && !value) || !call.parent()?.is("expression_statement")) {
    ctx.manual(call, kind === "set" ? "Vue.set" : "Vue.delete", "Vue 3 tracks plain assignment and delete; rewrite this call as one");
    return null;
  }
  const keyText = key.is("string") && isIdentifierName(key.text().slice(1, -1)) ? `.${key.text().slice(1, -1)}` : `[${key.text()}]`;
  const access = `${target.text()}${keyText}`;
  return replace(call, code(kind === "set" ? `${access} = ${value.text()}` : `delete ${access}`));
}
