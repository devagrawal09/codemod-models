# @codemod-models/react-19

A React 19 model for jssg codemods. It finds components, hooks, props, state, effects and context in React 19 code, and edits them safely.

Everything here is built on jssg's public APIs (`codemod/ast-grep`, `codemod/ast-edit`, `codemod/workflow`, `codemod/deps`). The model knows only React 19, and recognizes React's APIs through their import binding (`import { memo as m }`, `import * as R`, `require`), never by bare name.

```ts
import { parse } from "codemod/ast-grep";
import { commitChanges, forEachFile, step } from "codemod/workflow";
import { react } from "@codemod-models/react-19";

export default async () => {
  await step("Rename Button's color prop", forEachFile("src/**/*.tsx", (file) => {
    const root = parse(file).root();
    const { findComponents, renameProp } = react();
    const button = findComponents(root).find((c) => c.name === "Button");
    if (button) commitChanges(renameProp(button, "color", "tone")); // every <Button color> in the workspace too
  }));
};
```

## Shape

- `react({ checkVersion? })` is called inside a step. Each helper checks, the first time it sees a file, that the file is on React 19: the nearest package.json that declares `react` decides, using the lockfile's installed version, or the range's minimum when the manifest has moved past what is installed. A file on another major, or with no React declaration, throws, naming the file and the declared range. `{ checkVersion: false }` skips the check. Unknown options throw.
- **Read helpers** return plain records `{ node, ...fields }`, where node-valued fields end in `Node`.
- **Edit helpers** return `CommitChange[]` and never commit. Concatenate them, pass the list through `pruneImports(root, edits)`, then `commitChanges(...)`.
- **Strict:** an edit that can't be done safely throws an error naming the file, line and reason (for example, a prop that reaches a component through `{...spread}`).

## Read

| Helper | Returns |
| --- | --- |
| `findComponents(node)` | Every component: `function`/`class`, `name` (null for an anonymous default export), `wrappers` (`memo`, `forwardRef`, `lazy`), `functionNode`, `propsNode`, `refNode`, `exported` |
| `componentOf(node)` / `isComponent(node)` | The component `node` is inside / whether `node` is one |
| `findHookCalls(node)` | Hook calls with `builtin` (React's own, including `use`, `useActionState`, `useOptimistic` and react-dom's `useFormStatus`) |
| `findCustomHooks(node)` | Functions named `use*` |
| `findState(node)` | `useState`/`useReducer` with `valueNode`, `setterNode`, `initialNode`, `reducerNode` |
| `findEffects(node)` | `useEffect`/`useLayoutEffect`/`useInsertionEffect` with `callbackNode`, `deps` (null when missing), `cleanupNode` |
| `findMemos(node)` / `findRefs(node)` | `useMemo`/`useCallback` with `deps`; `useRef` with `nameNode` |
| `findContexts(node)` / `contextOf(node)` | `createContext` calls; the context an expression refers to, across files |
| `findContextUses(node)` | `useContext`, `use(Ctx)` (not `use(promise)`), `<Ctx value>`, `<Ctx.Provider>`, `<Ctx.Consumer>` with `contextNode` and `valueNode` |
| `propsOf(component)` | Props from destructuring (`localNode`, `defaultNode`, `rest`) or `props.x` reads |
| `findElements(node)` / `findAttributes(node)` | Component elements (capitalized or member tags) and their attributes and spreads |
| `declarationOf(node)` / `usagesOf(component)` | The component an element renders, across files; every element that renders a component |
| `apiOf(expr)` | The React export an expression refers to (`{ module, name }`) |

```tsx
const theme = use(Theme);
return <Theme value="dark">…</Theme>;
// findContextUses(root) → [{ kind: "use", contextNode: Theme, … }, { kind: "provider", contextNode: Theme, valueNode: "dark", … }]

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
| `removePropTypes(c)` | Drops `Badge.propTypes = …` and `static propTypes` |
| `pruneImports(root, edits)` | `edits` plus removal of React and prop-types imports nothing uses afterwards |

## Develop

```bash
CODEMOD_BINARY=~/codemod/target/debug/codemod node --test "tests/**/*.test.ts"   # needs the engine/2.1 CLI
tsc -p tsconfig.json
```

The specs run small codemods written inline in each test through the real CLI (`tests/harness.ts`). Cross-file edits run as a workflow step, because a callback test keeps only the file under test.

See [GAPS.md](GAPS.md) for what jssg doesn't do yet and how the model works around it.
