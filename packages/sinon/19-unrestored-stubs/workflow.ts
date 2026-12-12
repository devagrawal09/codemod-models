// codemod run . : lists, per file, the Sinon 19 stubs, spies, mocks and
// replacements of an object's method or property that nothing in the file
// restores: no `.restore()` on the double (or on `obj.method`), no
// `restore()` of its sandbox, no `sinon.restore()` for the default sandbox.
// A double left in place leaks into the next test. Edits nothing. Built only
// on @codemod-models/sinon-19.
import { forEachFile, step } from "codemod/workflow";
import { parse } from "codemod/ast-grep";
import { sinon, type Double } from "@codemod-models/sinon-19";

interface Unrestored {
  line: number;
  kind: Double["kind"];
  /** What it replaces: `service.get`, `api.*` for a whole-object stub. */
  replaces: string;
  /** The callee as written: `sinon.stub`, `sandbox.spy`. */
  call: string;
  /** Where it is stored, if anywhere. */
  binding: string | null;
  /** `default` for Sinon's own sandbox, else the sandbox variable. */
  sandbox: string;
}

export default async function main() {
  const { outputs } = await step(
    "Find Sinon doubles nothing restores",
    forEachFile({ include: ["**/*.{js,jsx,mjs,cjs,ts,mts,cts,tsx}"], exclude: ["**/node_modules/**", "**/dist/**", "**/build/**", "**/*.d.ts"] }, (file) => {
      if (!/\bsinon\b/.test(file.text)) return undefined;
      const st = sinon();
      try {
        st.projectOf(file.path);
      } catch {
        return undefined; // not in a Sinon 19 project
      }
      const root = parse(file, { language: /\.(ts|mts|cts)$/.test(file.path) ? "typescript" : "tsx" }).root();
      const sandboxes = st.findSandboxes(root);
      const unrestored: Unrestored[] = st.findUnrestored(root).map((d) => ({
        line: d.node.range().start.line + 1,
        kind: d.kind,
        replaces: `${d.target!.text()}.${d.wholeObject ? "*" : (d.property ?? d.propertyNode?.text() ?? "?")}`,
        call: d.api,
        binding: d.binding?.text() ?? null,
        sandbox: d.sandbox === -1 ? "default" : (sandboxes[d.sandbox]?.binding?.text() ?? `sandbox #${d.sandbox}`),
      }));
      return unrestored.length ? { file: file.path, unrestored } : undefined;
    }),
  );
  return { files: outputs, unrestored: outputs.reduce((n, f) => n + f.unrestored.length, 0) };
}
