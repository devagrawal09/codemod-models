import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { assertTree, runWorkflow } from "codemod/testing";
import { SOLID_1 } from "./harness.ts";

const workflow = fileURLToPath(new URL("../workflow.ts", import.meta.url));

test("the default workflow migrates a small app in one run", async () => {
  const run = await runWorkflow(workflow, {
    host: "quickjs",
    target: {
      ...SOLID_1,
      "src/theme.ts": `import { createContext } from "solid-js";
export const Theme = createContext("light");
`,
      "src/list.tsx": `import { Index, onMount } from "solid-js";
export function List(props) {
  onMount(() => console.log("mounted"));
  return <Index each={props.rows}>{(row) => <li classList={{ active: row().active }}>{row().name}</li>}</Index>;
}
`,
      "src/main.tsx": `import { render } from "solid-js/web";
import { createSignal, createEffect, on } from "solid-js";
import { Theme } from "./theme";
import { List } from "./list";
const [rows, setRows] = createSignal([]);
createEffect(on(rows, (r) => console.log(r.length)));
render(() => <Theme.Provider value="dark"><List rows={rows()} /></Theme.Provider>, document.body);
`,
    },
  });
  assertTree(run, {
    ...SOLID_1,
    "src/theme.ts": `import { createContext } from "solid-js";
export const Theme = createContext("light");
`,
    "src/list.tsx": `import { onSettled, For } from "solid-js";
export function List(props) {
  onSettled(() => { console.log("mounted"); });
  return <For each={props.rows} keyed={false}>{(row) => <li class={{ active: row().active }}>{row().name}</li>}</For>;
}
`,
    "src/main.tsx": `import { render } from "@solidjs/web";
import { createSignal, createEffect } from "solid-js";
import { Theme } from "./theme";
import { List } from "./list";
const [rows, setRows] = createSignal([]);
createEffect(rows, (r) => console.log(r.length));
render(() => <Theme value="dark"><List rows={rows()} /></Theme>, document.body);
`,
  });
});
