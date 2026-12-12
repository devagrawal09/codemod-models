import {parse} from "codemod/ast-grep";
import {forEachFile, step} from "codemod/workflow";
const include=["**/*.{js,jsx,mjs,cjs,ts,tsx,mts,cts}"];
const exclude=["**/{node_modules,dist,build,coverage,.next,.git}/**","**/*.d.{ts,mts,cts}"];
import {reportDomProps} from './src/index.ts';
export default async function main(){
 const result=await step("Report potential intrinsic DOM prop leaks",forEachFile({include,exclude},file=>{
  const data=reportDomProps(parse(file),file.path);
  if(!data.length)return;
  console.log("STYLED_DOM_PROP_REPORT "+JSON.stringify(data));return data;
 }));
 if(result.failures.length)throw new Error(JSON.stringify(result.failures));
}
