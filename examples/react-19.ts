// A React 18 → 19 codemod built only from the model's helpers. In a codemod
// package, import from "@jssg-models/react" instead of the source path.

import { parse } from "codemod/ast-grep";
import { commitChanges, forEachFile, step } from "codemod/workflow";

import { react } from "../src/index.ts";

export default async () => {
  await step(
    "Migrate to React 19",
    forEachFile("**/*.{ts,tsx,js,jsx}", (file) => {
      const root = parse(file).root();
      const m = react();

      const reactDom = (name: string) =>
        root
          .findAll({ rule: { kind: "call_expression" } })
          .filter((call) => {
            const api = m.apiOf(call.field("function"));
            return api?.module === "react-dom" && api.name === name;
          });

      const edits = [
        ...m.findComponents(root).flatMap((component) => [
          ...(component.wrappers.includes("forwardRef") ? m.migrateForwardRef(component) : []),
          ...(component.kind === "function" ? m.migrateDefaultProps(component) : []),
          ...m.removePropTypes(component),
        ]),
        ...m.findContextUses(root).flatMap((use) =>
          use.kind === "provider" ? m.migrateContextProvider(use)
          : use.kind === "useContext" ? m.migrateUseContext(use)
          : [],
        ),
        ...[...reactDom("render"), ...reactDom("hydrate")].flatMap(m.migrateRender),
        ...reactDom("useFormState").flatMap(m.migrateUseFormState),
        ...m.migrateTestUtilsAct(root),
      ];
      if (edits.length) commitChanges(m.pruneImports(root, edits));
    }),
  );
};
