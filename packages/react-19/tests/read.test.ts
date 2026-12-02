import { test } from "node:test";
import assert from "node:assert/strict";

import { output, run } from "./harness.ts";

// ---- Components --------------------------------------------------------------

test("components are found in every shape: function, arrow, memo, forwardRef, class, anonymous default", async () => {
  const r = await run(`return findComponents(root).map((c) => [c.name, c.kind, c.wrappers]);`, {
    "ui.tsx": `import { memo, forwardRef, Component } from "react";
export function Card() { return <div />; }
const Badge = () => <span />;
const Row = memo(function Row() { return <tr />; });
const Input = forwardRef((props, ref) => <input ref={ref} />);
class Legacy extends Component { render() { return <p />; } }
export default function () { return <main />; }
`,
  });
  assert.deepEqual(output(r), [
    ["Card", "function", []],
    ["Badge", "function", []],
    ["Row", "function", ["memo"]],
    ["Input", "function", ["forwardRef"]],
    ["Legacy", "class", []],
    [null, "function", []],
  ]);
});

test("a capitalized function that renders nothing React-like is not a component", async () => {
  const r = await run(`return findComponents(root).map((c) => c.name);`, {
    "util.tsx": `export function Parser() { return 1; }\nexport const Card = () => <div />;\n`,
  });
  assert.deepEqual(output(r), ["Card"]);
});

test("React's wrappers are recognized through their import; a local memo() is not React's, so its result is not a component", async () => {
  const r = await run(`return findComponents(root).map((c) => [c.name, c.wrappers]);`, {
    "ui.tsx": `import * as R from "react";
import { memo as remember } from "react";
function memo(fn) { return fn; }
const A = R.memo(() => <a />);
const B = remember(() => <b />);
const C = memo(() => <i />);
`,
  });
  assert.deepEqual(output(r), [["A", ["memo"]], ["B", ["memo"]]]);
});

test("componentOf finds the component a node is inside", async () => {
  const r = await run(`return componentOf(root.find("setOpen(true)"))?.name;`, {
    "menu.tsx": `import { useState } from "react";
export function Menu() {
  const [open, setOpen] = useState(false);
  return <button onClick={() => setOpen(true)} />;
}
`,
  });
  assert.equal(output(r), "Menu");
});

// ---- Hooks -------------------------------------------------------------------

test("hook calls are React's own when imported from react, custom otherwise", async () => {
  const r = await run(`return findHookCalls(root).map((h) => [h.name, h.builtin]);`, {
    "page.tsx": `import { useState } from "react";
import { useUser } from "./auth";
export function Page() { useState(0); useUser(); return <div />; }
`,
  });
  assert.deepEqual(output(r), [["useState", true], ["useUser", false]]);
});

test("use() is a hook", async () => {
  const r = await run(`return findHookCalls(root).map((h) => [h.name, h.builtin]);`, {
    "a.tsx": `import { use } from "react";\nexport function A({ p }) { use(p); return <div />; }\n`,
  });
  assert.deepEqual(output(r), [["use", true]]);
});

test("custom hooks are functions named use*", async () => {
  const r = await run(`return findCustomHooks(root).map((h) => [h.name, h.exported]);`, {
    "hooks.ts": `export function useToggle() { return 1; }\nconst useCount = () => 0;\nfunction user() {}\n`,
  });
  assert.deepEqual(output(r), [["useToggle", true], ["useCount", false]]);
});

test("state names its value, setter and initial value", async () => {
  const r = await run(
    `return findState(root).map((s) => [s.kind, s.valueNode?.text(), s.setterNode?.text(), s.initialNode?.text(), s.reducerNode?.text() ?? null]);`,
    {
      "counter.tsx": `import { useState, useReducer } from "react";
export function Counter() {
  const [count, setCount] = useState(0);
  const [state, dispatch] = useReducer(reducer, { n: 1 });
  return <div />;
}
`,
    },
  );
  assert.deepEqual(output(r), [
    ["useState", "count", "setCount", "0", null],
    ["useReducer", "state", "dispatch", "{ n: 1 }", "reducer"],
  ]);
});

test("an effect names its dependencies and cleanup", async () => {
  const r = await run(`return findEffects(root).map((e) => [e.kind, e.deps, e.cleanupNode?.text() ?? null]);`, {
    "clock.tsx": `import { useEffect, useLayoutEffect } from "react";
export function Clock({ ms }) {
  useEffect(() => { const id = setInterval(tick, ms); return () => clearInterval(id); }, [ms]);
  useLayoutEffect(() => { measure(); });
  return <time />;
}
`,
  });
  assert.deepEqual(output(r), [
    ["useEffect", ["ms"], "() => clearInterval(id)"],
    ["useLayoutEffect", null, null],
  ]);
});

test("memos and refs are found with their parts", async () => {
  const r = await run(
    `return [...findMemos(root).map((m) => [m.kind, m.deps]), ...findRefs(root).map((x) => [x.kind, x.nameNode?.text()])];`,
    {
      "list.tsx": `import { useMemo, useCallback, useRef } from "react";
export function List({ items }) {
  const sorted = useMemo(() => items.sort(), [items]);
  const onPick = useCallback(() => {}, []);
  const box = useRef(null);
  return <ul ref={box} />;
}
`,
    },
  );
  assert.deepEqual(output(r), [["useMemo", ["items"]], ["useCallback", []], ["useRef", "box"]]);
});

// ---- Context -------------------------------------------------------------------

test("a context's uses are found across files, with the provider's value", async () => {
  const r = await run(
    `return findContextUses(root).map((u) => [u.kind, u.contextNode.text(), u.valueNode?.text() ?? null, contextOf(u.contextNode)?.name]);`,
    {
      "theme.ts": `import { createContext } from "react";\nexport const Theme = createContext("light");\n`,
      "app.tsx": `import { useContext } from "react";
import { Theme } from "./theme";
export function App() {
  const theme = useContext(Theme);
  return <Theme.Provider value="dark"><Theme.Consumer>{(t) => t}</Theme.Consumer></Theme.Provider>;
}
`,
    },
    { on: "app.tsx" },
  );
  assert.deepEqual(output(r, "app.tsx"), [
    ["useContext", "Theme", null, "Theme"],
    ["provider", "Theme", '"dark"', "Theme"],
    ["consumer", "Theme", null, "Theme"],
  ]);
});

test("<Ctx value> provides a context", async () => {
  const r = await run(`return findContextUses(root).map((u) => [u.kind, u.valueNode?.text()]);`, {
    "app.tsx": `import { createContext } from "react";
const Theme = createContext("light");
export const App = () => <Theme value="dark"><main /></Theme>;
`,
  });
  assert.deepEqual(output(r), [["provider", '"dark"']]);
});

test("use(promise) is not a context read", async () => {
  const r = await run(`return findContextUses(root).length;`, {
    "a.tsx": `import { use } from "react";\nexport function A({ p }) { const v = use(p); return <div>{v}</div>; }\n`,
  });
  assert.equal(output(r), 0);
});

// ---- Props and elements ---------------------------------------------------------

test("destructured props carry their local name, default and rest", async () => {
  const r = await run(
    `return propsOf(findComponents(root)[0]).map((p) => [p.name, p.localNode?.text() ?? null, p.defaultNode?.text() ?? null, p.rest]);`,
    { "card.tsx": `export function Card({ title, size = "md", onClose: close, ...rest }) { return <div {...rest} />; }\n` },
  );
  assert.deepEqual(output(r), [
    ["title", "title", null, false],
    ["size", "size", '"md"', false],
    ["onClose", "close", null, false],
    ["rest", "rest", null, true],
  ]);
});

test("props read as props.name are found once each", async () => {
  const r = await run(`return propsOf(findComponents(root)[0]).map((p) => p.name);`, {
    "card.tsx": `export function Card(props) { return <h2 title={props.title}>{props.title}{props.body}</h2>; }\n`,
  });
  assert.deepEqual(output(r), ["title", "body"]);
});

test("elements are component tags only, with their attributes and spreads", async () => {
  const r = await run(
    `return findElements(root).map((e) => [e.name, findAttributes(e.node).map((a) => a.spread ? "..." : a.name)]);`,
    { "page.tsx": `export const Page = (p) => <div><Card title="x" {...p} open /><ui.Tab /></div>;\n` },
  );
  assert.deepEqual(output(r), [["Card", ["title", "...", "open"]], ["ui.Tab", []]]);
});

test("an element resolves to its component in another file, and the component to every element", async () => {
  const r = await run(
    `const element = findElements(root)[0];
const card = declarationOf(element.node);
return [card?.name, card?.node.getRoot().relativeFilename(), usagesOf(card).map((u) => u.node.getRoot().relativeFilename())];`,
    {
      "card.tsx": `export default function Card() { return <div />; }\n`,
      "a.tsx": `import Card from "./card";\nexport const A = () => <Card />;\n`,
      "b.tsx": `import Tile from "./card";\nexport const B = () => <Tile></Tile>;\n`,
    },
    { on: "a.tsx" },
  );
  assert.deepEqual(output(r, "a.tsx"), ["Card", "card.tsx", ["a.tsx", "b.tsx"]]);
});

// ---- Versions ---------------------------------------------------------------------

test("the nearest package.json that declares react decides the file's major", async () => {
  const r = await run(`return findComponents(root).length;`, {
    "package.json": JSON.stringify({ dependencies: { react: "^17.0.2" } }),
    "web/package.json": JSON.stringify({ dependencies: { react: "~19.2.0" } }),
    "web/src/app.tsx": `export const App = () => <div />;\n`,
  });
  assert.equal(output(r), 1);
});

test("a file on another major throws, naming the file, the declared range and the checkVersion option", async () => {
  const r = await run(`return findComponents(root).length;`, {
    "package.json": JSON.stringify({ dependencies: { react: "^18.3.1" } }),
    "app.tsx": `export const App = () => <div />;\n`,
  });
  assert.match(r.failures[0]?.error ?? "", /app\.tsx: package\.json has react \^18\.3\.1, and this model reads React 19 code; pass react\(\{ checkVersion: false \}\)/);
});

test("checkVersion: false reads a file whatever its package.json declares", async () => {
  const r = await run(`return findComponents(root).length;`, {
    "package.json": JSON.stringify({ dependencies: { react: "^17.0.2" } }),
    "app.tsx": `export const App = () => <div />;\n`,
  }, { options: "{ checkVersion: false }" });
  assert.equal(output(r), 1);
});

test("an unknown option throws", async () => {
  const r = await run(`return 1;`, { "a.tsx": `export const A = () => <div />;\n` }, { options: "{ major: 19 }" });
  assert.match(r.failures[0]?.error ?? "", /react\(\): unknown option "major"/);
});
