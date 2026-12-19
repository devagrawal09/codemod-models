import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import ts from "typescript";
import { MARKDOWN_RSC_INTEROP } from "../migration/markdown-rsc.ts";

const renderer = `
import { AsyncLocalStorage } from "node:async_hooks";
const store = new AsyncLocalStorage();
export function asMarkdown() {
  const frame = store.getStore();
  if (!frame) return false;
  frame.optedIn = true;
  return true;
}
const NOT_OPTED_IN = Symbol();
async function optIn(component, props, target) {
  const frame = {
    optedIn: false,
    target
  };
  try {
    const result = await store.run(frame, () => component(props));
    return frame.optedIn ? result : NOT_OPTED_IN;
  } catch (e) { throw e; }
}
export function renderRoute(element) {
  return optIn(element.type, element.props, "markdown").then(value => value === NOT_OPTED_IN ? null : value);
}
`;
const wrapper = `
import __vite_rsc_react__ from "react";
async function Answer(props) {
  await Promise.resolve();
  return asMarkdown() ? props.text : "normal element payload";
}
Answer = __vite_rsc_wrap_css__(Answer, "Answer");
function __vite_rsc_wrap_css__(value, name) {
  if (typeof value !== 'function') return value;

  function __wrapper(props) {
    return __vite_rsc_react__.createElement(
      __vite_rsc_react__.Fragment,
      null,
      import.meta.viteRsc.loadCss(),
      __vite_rsc_react__.createElement(value, props),
    );
  }
  Object.defineProperty(__wrapper, "name", { value: name });
  return __wrapper;
}
export { Answer };
`;
type Transform = { code: string; map: unknown } | null;
type Context = { warn(message: string): void };
type Tool = {
  name: string;
  transform: { handler(this: Context, code: string, id: string): Promise<Transform> | Transform };
  resolveId?(id: string): string | null;
  load?(id: string): string | null;
};

test("trusted RSC CSS wrappers stay intact and only the installed opt-in renderer is adapted", async t => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "markdown-rsc-interop-")));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const folder = join(dir, "node_modules/fumadocs-core");
  mkdirSync(folder, { recursive: true });
  const rendererPath = join(folder, "server.mjs");
  writeFileSync(join(folder, "package.json"), JSON.stringify({
    name: "fumadocs-core", exports: { "./server": "./server.mjs" },
  }));
  writeFileSync(rendererPath, renderer);
  const source = 'import * as packageFs from "node:fs"; import { fileURLToPath } from "node:url";\n'
    + MARKDOWN_RSC_INTEROP + "\nexport { markdownRscInterop };";
  const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ESNext } });
  const file = join(dir, "plugin.mjs");
  writeFileSync(file, compiled.outputText);
  const { markdownRscInterop } = await import(pathToFileURL(file).href) as {
    markdownRscInterop(plugins: Tool[]): [Tool, Tool, Tool];
  };
  const untouched: Tool = { name: "ordinary", transform: { handler: () => ({ code: wrapper, map: null }) } };
  const trackedInput: Tool = {
    ...untouched, name: "rsc:rsc-css-export-transform",
    transform: { handler: code => ({ code, map: null }) },
  };
  const [same, tracked, bridge] = markdownRscInterop([untouched, trackedInput]);
  assert.equal(same, untouched);
  const warnings: string[] = [], ctx = { warn: (message: string) => warnings.push(message) };
  const trackedText = (await tracked.transform.handler.call(ctx, wrapper, "/source/answer.tsx"))?.code;
  assert.ok(trackedText);
  assert.match(trackedText, /import\.meta\.viteRsc\.loadCss\(\)/);
  assert.match(trackedText, /__vite_rsc_react__\.createElement\(value, props\)/);
  assert.match(trackedText, /__nextToStartRememberMarkdownCss\(__wrapper, value\)/);
  const unknown = wrapper.replace("loadCss()", 'loadCss("./other")');
  assert.equal((await tracked.transform.handler.call(ctx, unknown, "/source/answer.tsx"))?.code, unknown);
  assert.equal(warnings.length, 1);

  assert.equal(await bridge.transform.handler.call(ctx, renderer, join(dir, "user-copy.mjs")), null);
  const adapted = await bridge.transform.handler.call(ctx, renderer, rendererPath);
  assert.match(adapted?.code ?? "", /__nextToStartOriginalMarkdownCss\(component\)\(props\)/);
  assert.match(adapted?.code ?? "", /return frame\.optedIn \? result : NOT_OPTED_IN/);
  assert.equal(await bridge.transform.handler.call(ctx, renderer.replace("store.run", "runtime.run"), rendererPath), null);
  assert.equal(warnings.length, 2);

  const id = bridge.resolveId?.("virtual:next-to-start/rsc-markdown-css");
  const code = id && bridge.load?.(id);
  assert.ok(code);
  writeFileSync(join(dir, "adapter-map.mjs"), code);
  writeFileSync(join(dir, "adapted-renderer.mjs"), adapted!.code.replace("virtual:next-to-start/rsc-markdown-css", "./adapter-map.mjs"));
  const fixtureModule = (entry: string, renderName: string) => entry
    .replace('import __vite_rsc_react__ from "react";', `import { asMarkdown } from "./${renderName}";
const __vite_rsc_react__ = { createElement: (type, props, ...children) => ({type, props, children}), Fragment: "fragment" };
const cssAsset = () => __vite_rsc_react__.createElement("link", { rel: "stylesheet" });`)
    .replace("import.meta.viteRsc.loadCss()", "cssAsset()")
    .replace("virtual:next-to-start/rsc-markdown-css", "./adapter-map.mjs");
  writeFileSync(join(dir, "base-component.mjs"), fixtureModule(wrapper, "node_modules/fumadocs-core/server.mjs"));
  writeFileSync(join(dir, "adapted-component.mjs"), fixtureModule(trackedText, "adapted-renderer.mjs"));
  const load = (name: string) => import(pathToFileURL(join(dir, name)).href);
  const base = await load("base-component.mjs"), fixed = await load("adapted-component.mjs");
  const args = { text: "async proof" };
  assert.equal(await (await load("node_modules/fumadocs-core/server.mjs")).renderRoute({ type: base.Answer, props: args }), null);
  assert.equal(await (await load("adapted-renderer.mjs")).renderRoute({ type: fixed.Answer, props: args }), "async proof");
  // Ordinary React rendering still receives a fragment and the same stylesheet,
  // then invokes the original function via its own React element.
  for (const fixture of [base, fixed]) {
    const result = fixture.Answer(args);
    assert.equal(result.type, "fragment");
    assert.deepEqual(result.children[0], { type: "link", props: { rel: "stylesheet" }, children: [] });
    assert.equal(await result.children[1].type(result.children[1].props), "normal element payload");
  }
});
