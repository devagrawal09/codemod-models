import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { assertTree, runWorkflow } from "codemod/testing";

import { REACT_18 } from "./harness.ts";

const workflow = fileURLToPath(new URL("../examples/react-19.ts", import.meta.url));

test("the React 19 example migrates a small app in one run", async () => {
  const run = await runWorkflow(workflow, {
    host: "quickjs",
    target: {
      "package.json": REACT_18,
      "src/theme.ts": `import { createContext } from "react";
export const Theme = createContext("light");
`,
      "src/input.tsx": `import { forwardRef } from "react";
import PropTypes from "prop-types";
export const Input = forwardRef(({ label = "Name" }, ref) => <input aria-label={label} ref={ref} />);
Input.propTypes = { label: PropTypes.string };
`,
      "src/app.tsx": `import { useContext } from "react";
import { Theme } from "./theme";
import { Input } from "./input";
export function App() {
  const theme = useContext(Theme);
  return <Theme.Provider value="dark"><Input /> {theme}</Theme.Provider>;
}
`,
      "src/main.tsx": `import ReactDOM from "react-dom";
import { App } from "./app";
ReactDOM.render(<App />, document.getElementById("root"));
`,
    },
  });
  assertTree(run, {
    "package.json": REACT_18,
    "src/theme.ts": `import { createContext } from "react";
export const Theme = createContext("light");
`,
    "src/input.tsx": `export const Input = ({ label = "Name", ref }) => <input aria-label={label} ref={ref} />;
`,
    "src/app.tsx": `import { use } from "react";
import { Theme } from "./theme";
import { Input } from "./input";
export function App() {
  const theme = use(Theme);
  return <Theme value="dark"><Input /> {theme}</Theme>;
}
`,
    "src/main.tsx": `import { App } from "./app";
import { createRoot } from "react-dom/client";
createRoot(document.getElementById("root")).render(<App />);
`,
  });
});
