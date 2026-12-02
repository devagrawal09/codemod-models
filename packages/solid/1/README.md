# @codemod-models/solid-1

A Solid 1 model for jssg codemods: find Solid's state, effects, components,
control flow, contexts, directives and `classList` in a file, and refactor
Solid 1 code. It knows Solid 1 and nothing else, and uses only public jssg APIs.

```ts
import { commitChanges, forEachFile, step } from "codemod/workflow";
import { parse } from "codemod/ast-grep";
import { solid } from "@codemod-models/solid-1";

export default async function workflow() {
  await step(forEachFile("src/**/*.tsx", (file) => {
    const root = parse(file).root();
    const m = solid();
    // Keep destructured props reactive: function Card({ title }) → props.title.
    commitChanges(m.findComponents(root).flatMap(m.migrateDestructuredProps));
  }));
}
```

## How it recognizes Solid

Only through imports from `solid-js`, `solid-js/store`, `solid-js/web`,
`solid-js/html`, `solid-js/h` and `solid-js/universal`. `createSignal` is
Solid's when its local binding comes from one of them (named, aliased or
namespace import), or from a workspace file that re-exports it. A local
function with the same name, or a parameter that shadows the import, is not
Solid.

## Versions

The first helper call on a file checks that the nearest `package.json` that
declares `solid-js` is on Solid 1 (the installed version when the range still
accepts it, else the range's minimum), and throws, naming the file and the
declared range, when it isn't or when nothing declares `solid-js`.
`solid({ checkVersion: false })` skips the check. Other option keys throw.

## Read helpers

| Helper | Gives |
| --- | --- |
| `apiOf(node)`, `isApi(node, name)` | Which Solid export a node refers to |
| `findApiCalls(node, names)`, `findApiElements(node, names)`, `findApiUses(node, name)` | Calls, JSX elements, any use |
| `findState(node)`, `stateOf(node)` | Signals, memos, stores, resources, selectors, deferreds, mutables, with getter, setter and resource actions nodes |
| `usesOfState(state)` | Each use as `read`, `write` or `pass` |
| `findEffects(node)` | `createEffect(fn, initialValue)` with `fnNode`, `optionsNode`, and `onNode` for `on(deps, fn)`; `createRenderEffect`, `createComputed`, `createReaction` |
| `findLifecycle(node)` | `onMount`, `onCleanup`, `onError`, `catchError` |
| `findComponents(node)`, `componentOf(node)` | Components: capitalized functions that return JSX |
| `findPropReads(component)` | `props.x` and destructured props |
| `findControlFlow(node)` | `<For>`, `<Index>`, `<Show>`, `<Suspense>`, `<ErrorBoundary>`… with attributes and the function child |
| `findContexts(node)`, `findProviders(context)` | Contexts and their `<Theme.Provider value>` providers, across files |
| `findDirectiveUses(node)`, `findClassLists(node)` | `use:` directives and `classList` attributes |
| `moduleFor(name)`, `ensureSolidImport(node, name)` | Where an export comes from (`solid-js/web`, `solid-js/store` or `solid-js`), and an import edit for it |

`declarationOf(node)` (exported beside `solid`) gives the file's `solid-js`
declaration and the version it stands for, without throwing. `MODULES` lists
the modules the model reads.

## Edit helpers

Each returns changes for `commitChanges()` and never commits. Each throws,
naming `file:line:col`, when it can't rewrite safely.

| Helper | Before | After |
| --- | --- | --- |
| `migrateDestructuredProps(component)` | `function Card({ size = "md", ...rest })` | `function Card(_props)` with `const props = mergeProps({ size: "md" }, _props)`, `const [, rest] = splitProps(props, ["size"])`, `props.size` |

## Tests

```bash
CODEMOD_BINARY=/path/to/codemod npm test
```

Each spec runs a callback through the real engine with `codemod/testing`.
