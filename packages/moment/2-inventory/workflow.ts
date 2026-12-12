import { parse } from "codemod/ast-grep";
import { forEachFile, step } from "codemod/workflow";
import { callAt, configurationOf, findBindings, inputOf, literal, usesOf, walk } from "@codemod-models/moment-2";

function line(node: { range(): { start: { line: number } } }) {
  return node.range().start.line + 1;
}

export default async function main() {
  const result = await step("List Moment usage", forEachFile({
    include: ["**/*.{js,jsx,mjs,cjs,ts,mts,cts,tsx}"],
    exclude: ["**/node_modules/**", "**/dist/**", "**/build/**", "**/vendor/**", "**/*.d.{ts,mts,cts}"],
  }, (file) => {
    if (!/moment/.test(file.text ?? "")) return undefined;
    const root = parse(file, { language: /\.(ts|mts|cts)$/.test(file.path) ? "typescript" : "tsx" }).root();
    const nodes = walk(root);
    const bindings = findBindings(root, nodes);
    if (!bindings.length) return undefined;
    return {
      file: file.path,
      bindings: bindings.map((binding) => {
        const uses = usesOf(binding, nodes).map((ref) => ({ ref, call: callAt(binding, ref) }));
        return {
          module: binding.module,
          line: line(binding.node),
          form: binding.form,
          local: binding.local?.text() ?? null,
          otherUses: uses.flatMap(({ ref, call }) => call ? [] : [line(ref)]),
          factories: uses.flatMap(({ call }) => call ? [{
            line: line(call.factory),
            input: inputOf(call),
            modified: call.modified || call.members.some((m) => m.modified),
            methods: call.members.map((m) => m.name),
            formats: call.members.filter((m) => m.name === "format").map((m) => literal(m.args?.[0])),
          }] : []),
        };
      }),
      configuration: configurationOf(root, nodes, bindings).map(line),
    };
  }));
  return { files: result.outputs.filter((o) => !!o) };
}
