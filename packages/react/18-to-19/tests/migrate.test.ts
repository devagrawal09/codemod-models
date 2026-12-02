import { test } from "node:test";
import assert from "node:assert/strict";

import { changes, failure, run } from "./harness.ts";

const first = `const [component] = findComponents(root);`;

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
