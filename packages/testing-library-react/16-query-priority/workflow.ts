// codemod run . : lists, per file of each @testing-library/react 16 project,
// the queries by test id whose element (in the same file's JSX) has a role,
// with the role query Testing Library's priority would use instead, and the
// raw `container.querySelector` reads. Edits nothing. Built only on
// @codemod-models/testing-library-react-16.
import { forEachFile, step } from "codemod/workflow";
import { parse } from "codemod/ast-grep";
import { testingLibrary } from "@codemod-models/testing-library-react-16";

interface TestIdQuery {
  line: number;
  query: string;
  testId: string | null;
  /** The role query to use instead, when the element with that test id has a role; null when it has none, or the id isn't in this file. */
  suggestion: string | null;
}

interface ContainerRead {
  line: number;
  call: string;
  selector: string | null;
}

export default async function main() {
  const { outputs } = await step(
    "Find test-id queries and container reads",
    forEachFile({ include: ["**/*.{js,jsx,mjs,cjs,ts,mts,cts,tsx}"], exclude: ["**/node_modules/**", "**/dist/**", "**/build/**", "**/*.d.ts"] }, (file) => {
      if (!/@testing-library\//.test(file.text) || !/TestId|querySelector|getElementsBy|getElementById/.test(file.text)) return undefined;
      const tl = testingLibrary();
      try {
        tl.projectOf(file.path);
      } catch {
        return undefined; // not in a @testing-library/react 16 project
      }
      const root = parse(file, { language: /\.(ts|mts|cts)$/.test(file.path) ? "typescript" : "tsx" }).root();
      const elements = tl.findTestIdElements(root);
      const testIds: TestIdQuery[] = tl
        .findQueries(root)
        .filter((q) => q.by === "TestId")
        .map((q) => {
          const element = q.matcher === null ? undefined : elements.find((e) => e.testId === q.matcher);
          const on = q.source === "screen" ? "screen" : q.source === "within" ? `within(${q.scopeNode?.text() ?? ""})` : null;
          const suggestion =
            element?.role && on
              ? tl.queryText({ variant: q.variant, by: "Role", matcher: element.role, optionsText: element.name ? `{ name: ${JSON.stringify(element.name)} }` : undefined, on })
              : element?.role
                ? `${q.variant}ByRole(${JSON.stringify(element.role)}${element.name ? `, { name: ${JSON.stringify(element.name)} }` : ""})`
                : null;
          return { line: q.node.range().start.line + 1, query: q.node.text(), testId: q.matcher, suggestion };
        });
      const containerReads: ContainerRead[] = tl.findContainerQueries(root).map((c) => ({ line: c.node.range().start.line + 1, call: c.node.text(), selector: c.selector }));
      return testIds.length || containerReads.length ? { file: file.path, testIds, containerReads } : undefined;
    }),
  );
  return {
    files: outputs,
    testIds: outputs.reduce((n, f) => n + f.testIds.length, 0),
    replaceable: outputs.reduce((n, f) => n + f.testIds.filter((t) => t.suggestion).length, 0),
    containerReads: outputs.reduce((n, f) => n + f.containerReads.length, 0),
  };
}
