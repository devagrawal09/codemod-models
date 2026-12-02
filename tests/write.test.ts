import { test } from "node:test";
import assert from "node:assert/strict";

import { changes, failure, run } from "./harness.ts";

const first = `const [component] = findComponents(root);`;

// ---- renameProp ------------------------------------------------------------------

test("renameProp renames the destructured prop and every JSX attribute across the workspace", async () => {
  const r = await run(`${first} commitChanges(renameProp(component, "color", "tone"));`, {
    "badge.tsx": `export function Badge({ color }) { return <span className={color} />; }\n`,
    "page.tsx": `import { Badge } from "./badge";\nexport const Page = () => <Badge color="red" />;\n`,
  }, { on: "badge.tsx", workflow: true });
  assert.deepEqual(changes(r), {
    "badge.tsx": `export function Badge({ tone }) { return <span className={tone} />; }\n`,
    "page.tsx": `import { Badge } from "./badge";\nexport const Page = () => <Badge tone="red" />;\n`,
  });
});

test("renameProp keeps the local name when the new one is taken: { tone: color }", async () => {
  const r = await run(`${first} commitChanges(renameProp(component, "color", "tone"));`, {
    "badge.tsx": `export function Badge({ color }) { const tone = 1; return <span className={color} data-t={tone} />; }\n`,
  });
  assert.deepEqual(changes(r), {
    "badge.tsx": `export function Badge({ tone: color }) { const tone = 1; return <span className={color} data-t={tone} />; }\n`,
  });
});

test("renameProp renames props.x reads", async () => {
  const r = await run(`${first} commitChanges(renameProp(component, "color", "tone"));`, {
    "badge.tsx": `export function Badge(props) { return <span className={props.color} />; }\n`,
  });
  assert.deepEqual(changes(r), {
    "badge.tsx": `export function Badge(props) { return <span className={props.tone} />; }\n`,
  });
});

test("renameProp refuses a spread at a use, naming the place", async () => {
  const r = await run(`${first} commitChanges(renameProp(component, "color", "tone"));`, {
    "badge.tsx": `export function Badge({ color }) { return <span className={color} />; }\n`,
    "page.tsx": `import { Badge } from "./badge";\nexport const Page = (p) => <Badge {...p} />;\n`,
  }, { on: "badge.tsx" });
  assert.match(failure(r), /page\.tsx:2: .*\{\.\.\.p\}/);
});

test("removeProp refuses while the prop is still read", async () => {
  const r = await run(`${first} commitChanges(removeProp(component, "color"));`, {
    "badge.tsx": `export function Badge({ color, size }) { return <span className={color} />; }\n`,
  });
  assert.match(failure(r), /badge\.tsx:1: .*color/);
});

test("removeProp drops an unused prop from the destructuring and from every use", async () => {
  const r = await run(`${first} commitChanges(removeProp(component, "size"));`, {
    "badge.tsx": `export function Badge({ color, size }) { return <span className={color} />; }\n`,
    "page.tsx": `import { Badge } from "./badge";\nexport const Page = () => <Badge color="red" size="lg" />;\n`,
  }, { on: "badge.tsx", workflow: true });
  assert.deepEqual(changes(r), {
    "badge.tsx": `export function Badge({ color }) { return <span className={color} />; }\n`,
    "page.tsx": `import { Badge } from "./badge";\nexport const Page = () => <Badge color="red" />;\n`,
  });
});

// ---- Small edits --------------------------------------------------------------------

test("addAttribute adds after the last attribute", async () => {
  const r = await run(`commitChanges(addAttribute(findElements(root)[0].node, "loading", '"lazy"'));`, {
    "a.tsx": `export const A = () => <Img src="a.png" />;\n`,
  });
  assert.deepEqual(changes(r), { "a.tsx": `export const A = () => <Img src="a.png" loading="lazy" />;\n` });
});

test("renameComponent renames the declaration, imports and both tags of every use", async () => {
  const r = await run(`${first} commitChanges(renameComponent(component, "Tile"));`, {
    "card.tsx": `export function Card({ children }) { return <div>{children}</div>; }\n`,
    "page.tsx": `import { Card } from "./card";\nexport const Page = () => <Card>hi</Card>;\n`,
  }, { on: "card.tsx", workflow: true });
  assert.deepEqual(changes(r), {
    "card.tsx": `export function Tile({ children }) { return <div>{children}</div>; }\n`,
    "page.tsx": `import { Tile } from "./card";\nexport const Page = () => <Tile>hi</Tile>;\n`,
  });
});

test("setDependencies writes the dependency array, adding one when missing", async () => {
  const r = await run(`commitChanges(findEffects(root).flatMap((e) => setDependencies(e, ["id"])));`, {
    "a.tsx": `import { useEffect } from "react";
export function A({ id }) {
  useEffect(() => load(id), []);
  useEffect(() => load(id));
  return <div />;
}
`,
  });
  assert.deepEqual(changes(r), {
    "a.tsx": `import { useEffect } from "react";
export function A({ id }) {
  useEffect(() => load(id), [id]);
  useEffect(() => load(id), [id]);
  return <div />;
}
`,
  });
});

// ---- React 19 migrations ---------------------------------------------------------------

test("migrateForwardRef turns the ref parameter into a prop", async () => {
  const r = await run(
    `const edits = findComponents(root).flatMap((c) => migrateForwardRef(c)); commitChanges(pruneImports(root, edits));`,
    {
      "input.tsx": `import { forwardRef } from "react";
export const Input = forwardRef((props, ref) => <input ref={ref} {...props} />);
`,
    },
  );
  assert.deepEqual(changes(r), {
    "input.tsx": `export const Input = ({ ref, ...props }) => <input ref={ref} {...props} />;\n`,
  });
});

test("migrateForwardRef merges ref into destructured props and widens a typed props parameter", async () => {
  const r = await run(
    `const edits = findComponents(root).flatMap((c) => migrateForwardRef(c)); commitChanges(pruneImports(root, edits));`,
    {
      "input.tsx": `import { forwardRef } from "react";
type Props = { label: string };
export const Input = forwardRef<HTMLInputElement, Props>(({ label }, ref) => <input aria-label={label} ref={ref} />);
`,
    },
  );
  assert.deepEqual(changes(r), {
    // A plain import: ensureImport has no type-only form yet (GAPS.md).
    "input.tsx": `import { Ref } from "react";
type Props = { label: string };
export const Input = ({ label, ref }: Props & { ref?: Ref<HTMLInputElement> }) => <input aria-label={label} ref={ref} />;
`,
  });
});

test("migrateContextProvider renders the context itself", async () => {
  const r = await run(
    `const edits = findContextUses(root).filter((u) => u.kind === "provider").flatMap(migrateContextProvider); commitChanges(edits);`,
    {
      "app.tsx": `import { createContext } from "react";
const Theme = createContext("light");
export const App = () => <Theme.Provider value="dark"><main /></Theme.Provider>;
`,
    },
  );
  assert.deepEqual(changes(r), {
    "app.tsx": `import { createContext } from "react";
const Theme = createContext("light");
export const App = () => <Theme value="dark"><main /></Theme>;
`,
  });
});

test("migrateUseContext reads the context with use(), importing it beside useContext", async () => {
  const r = await run(
    `const edits = findContextUses(root).flatMap(migrateUseContext); commitChanges(pruneImports(root, edits));`,
    {
      "a.tsx": `import { useContext } from "react";
import { Theme } from "./theme";
export function A() { const t = useContext(Theme); return <p>{t}</p>; }
`,
    },
  );
  assert.deepEqual(changes(r), {
    "a.tsx": `import { use } from "react";
import { Theme } from "./theme";
export function A() { const t = use(Theme); return <p>{t}</p>; }
`,
  });
});

test("migrateRender moves render() to createRoot().render()", async () => {
  const r = await run(
    `const edits = migrateRender(root.find("render($$$)")); commitChanges(pruneImports(root, edits));`,
    {
      "main.tsx": `import { render } from "react-dom";
import { App } from "./app";
render(<App />, document.getElementById("root"));
`,
    },
  );
  assert.deepEqual(changes(r), {
    "main.tsx": `import { App } from "./app";
import { createRoot } from "react-dom/client";
createRoot(document.getElementById("root")).render(<App />);
`,
  });
});

test("migrateRender refuses a render callback", async () => {
  const r = await run(`commitChanges(migrateRender(root.find("ReactDOM.render($$$)")));`, {
    "main.tsx": `import ReactDOM from "react-dom";\nReactDOM.render(<App />, el, () => done());\n`,
  });
  assert.match(failure(r), /main\.tsx:2: render\(\) with a callback/);
});

test("migrateDefaultProps moves defaults into the destructuring", async () => {
  const r = await run(`${first} commitChanges(migrateDefaultProps(component));`, {
    "badge.tsx": `export function Badge({ tone, label }) { return <span className={tone}>{label}</span>; }
Badge.defaultProps = { tone: "info" };
`,
  });
  assert.deepEqual(changes(r), {
    "badge.tsx": `export function Badge({ tone = "info", label }) { return <span className={tone}>{label}</span>; }\n`,
  });
});

test("removePropTypes drops propTypes and pruneImports drops the prop-types import", async () => {
  const r = await run(`${first} const edits = removePropTypes(component); commitChanges(pruneImports(root, edits));`, {
    "badge.tsx": `import PropTypes from "prop-types";
export function Badge({ tone }) { return <span className={tone} />; }
Badge.propTypes = { tone: PropTypes.string };
`,
  });
  assert.deepEqual(changes(r), {
    "badge.tsx": `export function Badge({ tone }) { return <span className={tone} />; }\n`,
  });
});

test("migrateTestUtilsAct imports act from react", async () => {
  const r = await run(`commitChanges(migrateTestUtilsAct(root));`, {
    "a.test.tsx": `import { act } from "react-dom/test-utils";\nact(() => {});\n`,
  });
  assert.deepEqual(changes(r), { "a.test.tsx": `import { act } from "react";\nact(() => {});\n` });
});

test("migrateUseFormState moves useFormState from react-dom to useActionState from react", async () => {
  const r = await run(`const edits = migrateUseFormState(root.find("useFormState($$$)")); commitChanges(pruneImports(root, edits));`, {
    "form.tsx": `import { useFormState } from "react-dom";
export function Form() { const [state, act] = useFormState(save, null); return <form action={act}>{state}</form>; }
`,
  });
  assert.deepEqual(changes(r), {
    "form.tsx": `import { useActionState } from "react";
export function Form() { const [state, act] = useActionState(save, null); return <form action={act}>{state}</form>; }
`,
  });
});
