# codemod-models

Framework models for [jssg](https://docs.codemod.com) codemods. Each model is a
plain npm package that knows one framework: it finds that framework's routes,
components, state or stores in a file, and offers edit helpers that return
changes for `commitChanges()`. Models use only public jssg APIs and know
nothing about each other.

| Package | Covers |
| --- | --- |
| [`@jssg-models/solid`](packages/solid) | Solid 1.x and 2.0: state, effects, components, control flow; 1.x → 2.0 migration |
| [`@jssg-models/solid-router`](packages/solid-router) | Solid Router 1.x and 2.x: routers, routes, links, navigation; 1.x → 2.x migration |
| [`@jssg-models/react`](packages/react) | React 18 and 19: components, hooks, props, state, effects, context; React 19 migrations |
| [`@jssg-models/next`](packages/next) | Next.js 15 and 16, both routers: routes, actions, handlers, request APIs, config, route moves |
| [`@jssg-models/react-router`](packages/react-router) | React Router v7, v6 and Remix 2: routes, links, params, data sources, route edits |
| [`@jssg-models/tanstack-router`](packages/tanstack-router) | TanStack Router: file and code routes, links, params, route renames |
| [`@jssg-models/zustand`](packages/zustand) | Zustand 4 and 5: stores, state and actions, middlewares, selectors, writes; 4 → 5 migration |

Each package's README has its helpers with before and after code, and its
GAPS.md lists the jssg gaps it works around.

```ts
import { commitChanges, forEachFile, step } from "codemod/workflow";
import { parse } from "codemod/ast-grep";
import { solid } from "@jssg-models/solid";

export default async function workflow() {
  await step(forEachFile({ language: "tsx", include: ["src/**/*.tsx"] }, (file) => {
    const root = parse(file).root();
    const m = solid(); // the major is read from package.json, per file
    commitChanges([...m.migrateImports(root), ...m.findEffects(root).flatMap(m.migrateEffect)]);
  }));
}
```

## Developing

The models need jssg 2.1, which isn't published yet. Check out
[codemod/codemod](https://github.com/codemod/codemod) on `engine/2.1` next to
this repo and build its CLI:

```bash
git clone -b engine/2.1 https://github.com/codemod/codemod ../codemod
(cd ../codemod/crates/cli/report-ui && pnpm install && pnpm run build)
(cd ../codemod && cargo build --release -p codemod --bin codemod)

npm install
CODEMOD_BINARY=../codemod/target/release/codemod npm test
```

`npm test` runs every package's specs through that CLI; add
`--workspace packages/solid` to run one.
