import type {Edit,SgRoot} from "codemod/ast-grep";
import {inspect,readSafePromiseGroup,type Location} from "@codemod-models/aws-sdk-2";
import {clientSymbols,lookupCommand,editClient,editSend,editImports,renderClientConfig,type ImportBinding,type TargetSymbol} from "@codemod-models/aws-sdk-3";

export interface Finding { file:string; message:string; location?:Location }
export interface MigrationPlan { edits:Edit[]; findings:Finding[] }
export function planMigration(root:SgRoot):MigrationPlan{
 const group=readSafePromiseGroup(root,(service,method)=>lookupCommand(service,method)!==null);
 if(!group){
  const facts=inspect(root);
  if(!facts.sdkImported)return {edits:[],findings:[]};
  const finding:Finding={file:root.relativeFilename(),message:"AWS SDK v2 import left unchanged; review unsupported clients, escaping bindings, callbacks, streaming, pagination, waiter, global configuration or credentials before upgrading.",
   location:facts.operations[0]?.location??facts.clients[0]?.location};
  return {edits:[],findings:[finding]};
 }
 const items=new Map<string,ImportBinding>();
 const declare=(symbol:TargetSymbol)=>{
  const k=symbol.module+":"+symbol.name;
  const prev=items.get(k);if(prev)return prev.local;
  let name=symbol.name;
  for(let i=1;group.usedNames.has(name);i++)name=symbol.name+"V3"+(i===1?"":i);
  group.usedNames.add(name);
  items.set(k,{...symbol,local:name});
  return name;
 };
 const edits=group.clients.map(c=>editClient(c.expression,c.service,clientSymbols(c.service).map(declare),renderClientConfig(c.config,c.configNode,c.pathStyleKey)));
 for(const call of group.calls){
  const cmd=declare(lookupCommand(call.service,call.method)!);
  edits.push(editSend(call.expression,call.receiver.text(),cmd,call.args.length?call.argumentsNode.text():"({})"));
 }
 edits.push(editImports(group.source.statement,[...items.values()],group.source.commonJs));
 return {edits,findings:[]};
}
export function migrateText(root:SgRoot):string|null{
 const {edits}=planMigration(root);
 return edits.length?root.root().commitEdits(edits):null;
}
