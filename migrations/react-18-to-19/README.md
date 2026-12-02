# @codemod-models/react-18-to-19

A React 18 → 19 migration for jssg: a codemod package whose default workflow migrates a whole codebase, and the migrate helpers it is built from, for other workflows to compose. It reads code with [`@codemod-models/react-18`](../../packages/react-18) and writes React 19 code, pruning imports with [`@codemod-models/react-19`](../../packages/react-19) (created with `{ checkVersion: false }`, since the manifest still declares 18 while it runs).

## Run it

```bash
codemod run .   # from this directory, against the current workspace
```

[`workflow.ts`](workflow.ts) runs `migrateFile` on every `ts`, `tsx`, `js` and `jsx` file. The spec in `tests/workflow.test.ts` runs it on a small app:

```tsx
// Before
export const Input = forwardRef(({ label = "Name" }, ref) => <input aria-label={label} ref={ref} />);
Input.propTypes = { label: PropTypes.string };

const theme = useContext(Theme);
return <Theme.Provider value="dark">…</Theme.Provider>;

ReactDOM.render(<App />, document.getElementById("root"));

// After (unused react, react-dom and prop-types imports removed)
export const Input = ({ label = "Name", ref }) => <input aria-label={label} ref={ref} />;

const theme = use(Theme);
return <Theme value="dark">…</Theme>;

createRoot(document.getElementById("root")).render(<App />);
```

The files must be on React 18 when it runs (the React 18 model checks each one); bump `react` and `react-dom` to `^19` in package.json afterwards.

## Compose it

```ts
import { parse } from "codemod/ast-grep";
import { commitChanges, forEachFile, step } from "codemod/workflow";
import { react as react18 } from "@codemod-models/react-18";
import { react as react19 } from "@codemod-models/react-19";
import { migrateContextProvider, migrateUseContext } from "@codemod-models/react-18-to-19";

export default async () => {
  await step("Context only", forEachFile("src/**/*.tsx", (file) => {
    const root = parse(file).root();
    const edits = react18().findContextUses(root).flatMap((use) =>
      use.kind === "provider" ? migrateContextProvider(use) : use.kind === "useContext" ? migrateUseContext(use) : [],
    );
    if (edits.length) commitChanges(react19({ checkVersion: false }).pruneImports(root, edits));
  }));
};
```

Helpers take records from the React 18 model, return `CommitChange[]` and never commit. Pass the list through the React 19 model's `pruneImports(root, edits)`, then `commitChanges(...)`. An edit that can't be done safely throws, naming the file, line and reason.

| Helper | Before → after |
| --- | --- |
| `migrateFile(root)` | Every rewrite below for one file, imports pruned |
| `migrateForwardRef(c)` | `forwardRef<T, P>((props, ref) => …)` → `({ ref, ...props }: P & { ref?: Ref<T> }) => …` |
| `migrateContextProvider(use)` | `<Ctx.Provider value>` → `<Ctx value>` |
| `migrateUseContext(use)` | `useContext(Ctx)` → `use(Ctx)` |
| `migrateUseFormState(call)` | `useFormState` from react-dom → `useActionState` from react |
| `migrateRender(call)` | `render(el, c)` → `createRoot(c).render(el)`; `hydrate(el, c)` → `hydrateRoot(c, el)`; throws on callbacks and `unmountComponentAtNode` |
| `migrateDefaultProps(c)` | `Badge.defaultProps = { tone: "info" }` → `function Badge({ tone = "info" })`; throws on class components, which keep it |
| `migrateTestUtilsAct(root)` | `act` from `react-dom/test-utils` → from `react`; throws when the file imports anything else from it |

`removePropTypes` is a write helper in both models (propTypes are dropped the same way on either major), and `migrateFile` uses the React 18 model's.

## Develop

```bash
CODEMOD_BINARY=~/codemod/target/debug/codemod node --test "tests/**/*.test.ts"   # needs the engine/2.1 CLI
tsc -p tsconfig.json
```

See [GAPS.md](GAPS.md) for what jssg doesn't do yet and how the migration works around it.
