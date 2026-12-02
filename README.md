# @jssg-models/react

A React model for jssg codemods. It finds components, hooks, props, state, effects and context, and edits them safely. It supports React 18 and 19, detected per file.

Everything here is built on jssg's public APIs (`codemod/ast-grep`, `codemod/ast-edit`, `codemod/workflow`, `codemod/deps`). The model knows only React, and recognizes React's APIs through their import binding (`import { memo as m }`, `import * as R`, `require`), never by bare name.

```ts
import { parse } from "codemod/ast-grep";
import { commitChanges, forEachFile, step } from "codemod/workflow";
import { react } from "@jssg-models/react";

export default async () => {
  await step("Rename Button's color prop", forEachFile("src/**/*.tsx", (file) => {
    const root = parse(file).root();
    const { findComponents, renameProp } = react();
    const button = findComponents(root).find((c) => c.name === "Button");
    if (button) commitChanges(renameProp(button, "color", "tone")); // every <Button color> in the workspace too
  }));
};
```

## A whole React 19 migration

[`examples/react-19.ts`](examples/react-19.ts) is a complete React 18 → 19 codemod in about 30 lines. The spec in `tests/example.test.ts` runs it on a small app:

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

## Shape

- `react({ version? })` is called inside a step. `version` forces 18 or 19; otherwise each file's major comes from the nearest package.json that declares `react`. The lockfile's installed version is used, or the range's minimum when the manifest has moved past what is installed. Unknown options, unknown majors and files with no React declaration throw.
- **Read helpers** return plain records `{ node, ...fields }`, where node-valued fields end in `Node`.
- **Edit helpers** return `CommitChange[]` and never commit. Concatenate them, pass the list through `pruneImports(root, edits)`, then `commitChanges(...)`.
- **Strict:** an edit that can't be done safely throws an error naming the file, line and reason (for example, a prop that reaches a component through `{...spread}`).

## Read

| Helper | Returns |
| --- | --- |
| `findComponents(node)` | Every component: `function`/`class`, `name` (null for an anonymous default export), `wrappers` (`memo`, `forwardRef`, `lazy`), `functionNode`, `propsNode`, `refNode`, `exported` |
| `componentOf(node)` / `isComponent(node)` | The component `node` is inside / whether `node` is one |
| `findHookCalls(node)` | Hook calls with `builtin` (React's own, per major: `use` and `useActionState` are hooks on 19 only) |
| `findCustomHooks(node)` | Functions named `use*` |
| `findState(node)` | `useState`/`useReducer` with `valueNode`, `setterNode`, `initialNode`, `reducerNode` |
| `findEffects(node)` | `useEffect`/`useLayoutEffect`/`useInsertionEffect` with `callbackNode`, `deps` (null when missing), `cleanupNode` |
| `findMemos(node)` / `findRefs(node)` | `useMemo`/`useCallback` with `deps`; `useRef` with `nameNode` |
| `findContexts(node)` / `contextOf(node)` | `createContext` calls; the context an expression refers to, across files |
| `findContextUses(node)` | `useContext`, `use(Ctx)`, `<Ctx.Provider>`, `<Ctx value>` (19), `<Ctx.Consumer>` with `contextNode` and `valueNode` |
| `propsOf(component)` | Props from destructuring (`localNode`, `defaultNode`, `rest`) or `props.x` reads |
| `findElements(node)` / `findAttributes(node)` | Component elements (capitalized or member tags) and their attributes and spreads |
| `declarationOf(node)` / `usagesOf(component)` | The component an element renders, across files; every element that renders a component |
| `versionOf(node)` / `apiOf(expr)` | The file's major; the React export an expression refers to (`{ module, name }`) |

```tsx
const [count, setCount] = useState(0);
// findState(root)[0] → { kind: "useState", valueNode: count, setterNode: setCount, initialNode: 0, … }

useEffect(() => { const id = setInterval(tick, ms); return () => clearInterval(id); }, [ms]);
// findEffects(root)[0] → { kind: "useEffect", deps: ["ms"], cleanupNode: () => clearInterval(id), … }
```

## Edit

| Helper | Before → after |
| --- | --- |
| `renameProp(c, "color", "tone")` | `function Badge({ color })` + `<Badge color="red" />` everywhere → `({ tone })` + `<Badge tone="red" />`; `props.color` and `this.props.color` too. Keeps the local name (`{ tone: color }`) if `tone` is taken. Throws on spreads and value uses unless `{ unresolved: "leave" }` |
| `removeProp(c, "size")` | Drops it from the destructuring and every element; throws while it's still read |
| `addAttribute(el, "loading", '"lazy"')` | `<Img src="a.png" />` → `<Img src="a.png" loading="lazy" />` |
| `renameComponent(c, "Tile")` | Declaration, imports and both tags of every use; throws if a file already uses `Tile` |
| `setDependencies(effect, ["id"])` | `useEffect(fn, [])` or `useEffect(fn)` → `useEffect(fn, [id])` |
| `migrateForwardRef(c)` | `forwardRef<T, P>((props, ref) => …)` → `({ ref, ...props }: P & { ref?: Ref<T> }) => …` |
| `migrateContextProvider(use)` | `<Ctx.Provider value>` → `<Ctx value>` |
| `migrateUseContext(use)` | `useContext(Ctx)` → `use(Ctx)` |
| `migrateUseFormState(call)` | `useFormState` from react-dom → `useActionState` from react |
| `migrateRender(call)` | `render(el, c)` → `createRoot(c).render(el)`; `hydrate(el, c)` → `hydrateRoot(c, el)`; throws on callbacks |
| `migrateDefaultProps(c)` | `Badge.defaultProps = { tone: "info" }` → `function Badge({ tone = "info" })` |
| `removePropTypes(c)` | Drops `Badge.propTypes = …` and `static propTypes` |
| `migrateTestUtilsAct(root)` | `act` from `react-dom/test-utils` → from `react` |
| `pruneImports(root, edits)` | `edits` plus removal of React and prop-types imports nothing uses afterwards |

## Develop

```bash
CODEMOD_BINARY=~/codemod/target/debug/codemod node --test "tests/**/*.test.ts"   # needs the engine/2.1 CLI
tsc -p tsconfig.json
```

The specs run small codemods written inline in each test through the real CLI (`tests/harness.ts`). Cross-file edits run as a workflow step, because a callback test keeps only the file under test.

See [GAPS.md](GAPS.md) for what jssg doesn't do yet and how the model works around it.
