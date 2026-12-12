import {parse} from "codemod/ast-grep";
import {forEachFile, step, commitChanges} from "codemod/workflow";
const include=["**/*.{js,jsx,mjs,cjs,ts,tsx,mts,cts}"];
const exclude=["**/{node_modules,dist,build,coverage,.next,.git}/**","**/*.d.{ts,mts,cts}"];
import {planMigration} from './src/index.ts';
export default async function main() {
  const result=await step("Apply styled-components v6 model edits",forEachFile({include,exclude},file=>{
    const plan=planMigration(parse(file));
    if(plan.edits.length)commitChanges(plan.edits);
    return plan.diagnostics.length?{path:file.path,diagnostics:plan.diagnostics}:undefined;
  }));
  if(result.failures.length)throw new Error(JSON.stringify(result.failures));
}
