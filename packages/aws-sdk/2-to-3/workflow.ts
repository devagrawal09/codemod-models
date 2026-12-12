import {parse} from "codemod/ast-grep";
import {forEachFile,step,commitChanges} from "codemod/workflow";
import {planMigration} from "./src/index.ts";
export default async function main(){
 for(const language of ["javascript","typescript","tsx"] as const){
  const includes={javascript:["**/*.js","**/*.jsx","**/*.mjs","**/*.cjs"],typescript:["**/*.ts","**/*.mts","**/*.cts"],tsx:["**/*.tsx"]};
  const response=await step("Analyze AWS SDK ("+language+")",forEachFile({language,include:includes[language],exclude:["**/node_modules/**","**/dist/**","**/coverage/**","**/build/**","**/*.d.ts"]},file=>{
      const plan=planMigration(parse(file));
      if(plan.edits.length)commitChanges(plan.edits);
      const result=plan.findings;
      if(Array.isArray(result) && !result.length)return;
      console.log(JSON.stringify({file:file.path,result}));
      return result;
  }));
  if(response.failures.length)throw new Error(JSON.stringify(response.failures));
 }
}
