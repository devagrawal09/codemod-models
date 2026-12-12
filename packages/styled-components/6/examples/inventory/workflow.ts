import {parse} from "codemod/ast-grep";
import {forEachFile, step} from "codemod/workflow";
const include=["**/*.{js,jsx,mjs,cjs,ts,tsx,mts,cts}"];
const exclude=["**/{node_modules,dist,build,coverage,.next,.git}/**","**/*.d.{ts,mts,cts}"];
import {inspect} from '../../src/index.ts';
export default async function main(){
 const result=await step("Inspect styled-components facts",forEachFile({include,exclude},file=>{
  const f=inspect(parse(file),file.path);
  if(!f.bindings.length&&!f.unsupportedImport)return;
  const data={path:file.path,components:f.components.length,props:f.components.reduce((n,c)=>n+c.props.length,0),attrs:f.components.reduce((n,c)=>n+c.attrs.length,0),forwarding:f.providerForwarding.length+f.components.reduce((n,c)=>n+c.forwarding.length,0),theme:f.theme.length,helpers:f.helpers.length};
  console.log("STYLED_INVENTORY "+JSON.stringify(data));return data;
 }));
 if(result.failures.length)throw new Error(JSON.stringify(result.failures));
}
