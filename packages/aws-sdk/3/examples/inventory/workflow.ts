import {parse} from "codemod/ast-grep";
import {forEachFile,step} from "codemod/workflow";
import {inspect,publicFacts} from "../../src/index.ts";
export default async function main(){
 for(const language of ["javascript","typescript","tsx"] as const){
  const includes={javascript:["**/*.js","**/*.jsx","**/*.mjs","**/*.cjs"],typescript:["**/*.ts","**/*.mts","**/*.cts"],tsx:["**/*.tsx"]};
  const response=await step("Analyze AWS SDK ("+language+")",forEachFile({language,include:includes[language],exclude:["**/node_modules/**","**/dist/**","**/coverage/**","**/build/**","**/*.d.ts"]},file=>{
      const result=publicFacts(inspect(parse(file),{semanticLanguage:language}));
      if(!result.sdkImported&&!result.operations.length&&!result.clients.length)return;
      if(Array.isArray(result) && !result.length)return;
      console.log(JSON.stringify({file:file.path,result}));
      return result;
  }));
  if(response.failures.length)throw new Error(JSON.stringify(response.failures));
 }
}
