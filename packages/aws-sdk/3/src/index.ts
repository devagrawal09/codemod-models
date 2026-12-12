import type {Edit,SgNode,SgRoot} from "codemod/ast-grep";
const named=(n?:SgNode|null):SgNode[]=>n?.children().filter(x=>x.isNamed()&&x.kind()!=="comment")??[];
const stringValue=(n:SgNode|null):string|null=>{
 if(n?.kind()!=="string")return null;
 const t=n.text();if(t.startsWith('"')){try{return JSON.parse(t);}catch{return null;}}
 return /^'[^\\\r\n]*'$/.test(t)?t.slice(1,-1):null;
};
import {symbols, type AnalysisLanguage} from "codemod/semantic";

export interface Location { file:string; start:number; end:number; line:number; column:number }
export interface Located { location:Location; node:SgNode }
export interface ClientFact extends Located { binding:string|null; service:string; configKeys:string[]; credentials:"explicit"|"not-observed"|"unknown" }
export interface OperationFact extends Located { service:string; client:string|null; method:string; form: "call"|"promise"|"callback"|"command"|"paginator"|"waiter"; construction:Location|null; resources:ResourceFact[] }
export interface ResourceFact extends Located { kind:"bucket"|"table"; value:string|null }
export interface ConfigFact extends Located { kind:"global-config"|"credential-helper"; keys:string[] }
export interface Facts { clients:ClientFact[]; operations:OperationFact[]; configuration:ConfigFact[]; sdkImported:boolean }
export interface ReadOptions { semanticLanguage?:AnalysisLanguage }

const location=(n:SgNode,file:string):Location=>{const {start,end}=n.range();return {file,start:start.index,end:end.index,line:start.line+1,column:start.column+1};};
const located=(n:SgNode,file:string):Located=>({node:n,location:location(n,file)});
const keyName=(n:SgNode|null)=>n?.kind()==="property_identifier"||n?.kind()==="identifier" ? n.text(): stringValue(n);
function keys(n?:SgNode|null):string[]{return n?.kind()==="object"?named(n).map(x=>x.kind()==="shorthand_property_identifier"?x.text():keyName(x.field("key"))??"").filter(Boolean):[]}
function uniqueLocal(name:string, all:SgNode[]):boolean {
 const declarations=all.filter(n=>n.text()===name&&(
   (n.kind()==="identifier"&&n.parent()?.kind()==="variable_declarator"&&n.parent()?.field("name")?.text()===name)||
   ["formal_parameters","required_parameter","optional_parameter","catch_clause"].includes(n.parent()?.kind()??"")||
   (n.parent()?.kind()==="arrow_function"&&n.parent()?.field("parameter")?.text()===name)));
 return declarations.length===1;
}
function enclosingDeclaration(n:SgNode):SgNode|null{for(let a:SgNode|null=n;a;a=a.parent())if(a.kind()==="variable_declarator")return a;return null}
function resolveForeign(ref:SgNode,opts:ReadOptions,file:string):ClientFact|null{
 if(!opts.semanticLanguage||ref.kind()!=="identifier")return null;
 try{
  const edges=symbols(opts.semanticLanguage).definition.get(ref);
  if(edges?.length!==1)return null;
  const d=enclosingDeclaration(edges[0].node);
  if(!d)return null;
  const foreignRoot=d.getRoot();
  if(foreignRoot.relativeFilename()===file)return null;
  return readClients(foreignRoot).clients.find(x=>x.binding===d.field("name")?.text())??null;
 }catch{return null}
}
function resourceFacts(input:SgNode|undefined,file:string,service:string):ResourceFact[]{
 if(input?.kind()!=="object"||!["s3","dynamodb","document"].includes(service))return [];
 const out:ResourceFact[]=[];
 for(const p of named(input)){
  const label=p.kind()==="shorthand_property_identifier"?p.text():keyName(p.field("key"));
  if ((label==="Bucket"||label==="CopySource")&&service==="s3"){
    const v=stringValue(p.field("value"));
    out.push({...located(p,file),kind:"bucket",value:label==="CopySource"&&v?(/^(?:\/)?([a-z0-9][a-z0-9.-]+)\//.exec(v)?.[1]??null):v});
  }else if((label==="TableName"||label==="RequestItems")&&["dynamodb","document"].includes(service)){
    const v=p.field("value");
    if(label==="TableName")out.push({...located(p,file),kind:"table",value:stringValue(v)});
    else if(v?.kind()==="object"){
      for(const pair of named(v)) if(pair.kind()==="pair")out.push({...located(pair,file),kind:"table",value:keyName(pair.field("key"))});
    } else out.push({...located(p,file),kind:"table",value:null});
  } else if(label==="TransactItems"&&["dynamodb","document"].includes(service)){
    const v=p.field("value");
    if(v?.kind()!=="array"){out.push({...located(p,file),kind:"table",value:null});continue;}
    for(const item of named(v)){
      if(item.kind()!=="object"){out.push({...located(item,file),kind:"table",value:null});continue;}
      for(const op of named(item)){
       if(op.kind()==="pair"&&["Put","Delete","Update","ConditionCheck","Get"].includes(keyName(op.field("key"))??""))
         out.push(...resourceFacts(op.field("value")??undefined,file,service));
      }
    }
  }
 }
 return out;
}
export function publicFacts(facts:Facts){
 // Deliberate allow-list: never serialize nodes, argument values, credential literals, or config object text.
 return {sdkImported:facts.sdkImported,clients:facts.clients.map(({node,...x})=>x),configuration:facts.configuration.map(({node,...x})=>x),
 operations:facts.operations.map(({node,resources,...x})=>({...x,resources:resources.map(({node,...r})=>r)}))};
}
interface Binding { local:string; symbol:string; module:string }
type Service = "s3"|"document"|"dynamodb";
const libs={s3:"@aws-sdk/client-s3",document:"@aws-sdk/lib-dynamodb",dynamodb:"@aws-sdk/client-dynamodb"};
const walk=(n:SgNode):SgNode[]=>{const v=[n];for(let i=0;i<v.length;i++)v.push(...named(v[i]));return v;};
function bindingsOf(root:SgRoot){
 const bindings=new Map<string,Binding>(), namespaces=new Map<string,string>();
 let sdkImported=false;
 for(const s of named(root.root())){
  if(s.kind()==="import_statement"){
   const module=stringValue(s.field("source"));if(!module?.startsWith("@aws-sdk/"))continue;
   sdkImported=true;
   if(/^import\s+type\b/.test(s.text()))continue;
   const namespace=walk(s).find(n=>n.kind()==="namespace_import");
   if(namespace){const local=named(namespace)[0]?.text();if(local)namespaces.set(local,module);}
   for(const p of walk(s).filter(n=>n.kind()==="import_specifier"&&!/^type\s/.test(n.text()))){
    const symbol=p.field("name")?.text(), local=(p.field("alias")??p.field("name"))?.text();
    if(symbol&&local)bindings.set(local,{local,symbol,module});
   }
  } else if(s.kind()==="lexical_declaration"&&s.children().some(n=>n.kind()==="const")){
   for(const d of named(s)){
    const rhs=d.field("value"), pattern=d.field("name");
    const module=rhs?.field("function")?.text()==="require"?stringValue(named(rhs.field("arguments"))[0]??null):null;
    if(!module?.startsWith("@aws-sdk/"))continue;
    sdkImported=true;
    if(pattern?.kind()==="identifier"){namespaces.set(pattern.text(),module);continue;}
    if(pattern?.kind()!=="object_pattern")continue;
    for(const p of named(pattern)){
     const symbol=p.kind()==="shorthand_property_identifier_pattern"?p.text():p.field("key")?.text();
     const local=p.kind()==="shorthand_property_identifier_pattern"?p.text():p.field("value")?.text();
     if(symbol&&local)bindings.set(local,{local,symbol,module});
    }
   }
  }
 }
 return {bindings,namespaces,sdkImported};
}
function getBinding(n:SgNode|null|undefined, bindings:Map<string,Binding>, ns:Map<string,string>):Binding|undefined{
 if(n?.kind()==="identifier")return bindings.get(n.text());
 if(n?.kind()!=="member_expression")return;
 const o=n.field("object"), p=n.field("property"), module=o?.kind()==="identifier"?ns.get(o.text()):null;
 return module&&p?.kind()==="property_identifier"?{local:p.text(),symbol:p.text(),module}:undefined;
}
function serviceFor(b:Binding){
 if(b.module===libs.document)return "document";
 const tag=/^@aws-sdk\/client-([a-z0-9-]+)$/.exec(b.module);
 return tag?.[1]??null;
}
function readClients(root:SgRoot){
 const {bindings,namespaces,sdkImported}=bindingsOf(root), file=root.relativeFilename(), all=walk(root.root());
 const clients:ClientFact[]=[], configuration:ConfigFact[]=[];
 for(const n of all){
  if(!["call_expression","new_expression"].includes(n.kind()))continue;
  const fn=n.field("constructor")??n.field("function");
  const from=fn?.kind()==="member_expression"&&fn.field("property")?.text()==="from";
  const b=getBinding(from?fn?.field("object"):fn,bindings,namespaces);
  if(!b)continue;
  const args=named(n.field("arguments"));
  if((b.module==="@aws-sdk/credential-providers"||b.module.startsWith("@aws-sdk/credential-provider-"))&&n.kind()==="call_expression"){
   configuration.push({...located(n,file),kind:"credential-helper",keys:keys(args[0])});continue;
  }
  const service=serviceFor(b);
  if(!service||!(n.kind()==="new_expression"&&(/Client$/.test(b.symbol)||["S3","DynamoDB","DynamoDBDocument"].includes(b.symbol))||
   from&&service==="document"&&["DynamoDBDocumentClient","DynamoDBDocument"].includes(b.symbol)))continue;
  const d=enclosingDeclaration(n), binding=d?.field("value")?.text()===n.text()&&d.field("name")?.kind()==="identifier"?d.field("name")!.text():null;
  const config=from?named(args[0]?.field("arguments"))[0]:args[0];
  const configKeys=[...new Set([...keys(config),...from?keys(args[1]):[]])];
  clients.push({...located(n,file),binding,service,configKeys,credentials:configKeys.includes("credentials")?"explicit":
   (config&&config.kind()!=="object")||from&&args[0]?.kind()!=="new_expression"?"unknown":"not-observed"});
 }
 return {clients,configuration,bindings,namespaces,sdkImported,file,all};
}
export function inspect(root:SgRoot,opts:ReadOptions={}):Facts {
 const {clients,configuration,bindings,namespaces,sdkImported,file,all}=readClients(root), operations:OperationFact[]=[];
 const local=(n?:SgNode|null):ClientFact|null=>{
  if(!n||n.kind()!=="identifier")return null;
  const hits=clients.filter(c=>c.binding===n.text()&&c.location.start<n.range().start.index&&uniqueLocal(n.text(),all));
  return hits.length===1?hits[0]:resolveForeign(n,opts,file);
 };
 for(const n of all){
  if(n.kind()!=="call_expression")continue;
  const fn=n.field("function"), args=named(n.field("arguments")), prop=fn?.field("property")?.text();
  if(fn?.kind()==="member_expression"){
   const ref=fn.field("object"), client=local(ref);
   if(!client||!prop){ if(!getBinding(fn,bindings,namespaces))continue; } else {
   if(prop==="send"){
    const cmd=args[0], b=getBinding(cmd?.field("constructor"),bindings,namespaces);
    if(cmd?.kind()!=="new_expression"||!b||!b.symbol.endsWith("Command")||serviceFor(b)!==client.service)continue;
    operations.push({...located(n,file),service:client.service,client:client.binding,method:b.symbol,form:"command",construction:client.location,resources:resourceFacts(named(cmd.field("arguments"))[0],file,client.service)});
   }else operations.push({...located(n,file),service:client.service,client:client.binding,method:prop,form:"call",construction:client.location,resources:resourceFacts(args[0],file,client.service)});
   continue;
   }
  }
  {
   const b=getBinding(fn,bindings,namespaces);
   if(!b)continue;
   const service=serviceFor(b); if(!service)continue;
   const form=b.symbol.startsWith("paginate")?"paginator":/^wait(?:Until|For)/.test(b.symbol)?"waiter":null;
   if(form){
    const spec=args[0], prop=named(spec).find(p=>keyName(p.field("key"))==="client");
    const client=local(prop?.field("value"));
    operations.push({...located(n,file),service,client:client?.binding??null,method:b.symbol,form,construction:client?.location??null,resources:resourceFacts(args[1],file,service)});
   }
  }
 }
 return {clients,operations,configuration,sdkImported};
}

const commands={
 s3:["ListBuckets","ListObjects","ListObjectsV2","PutObject","DeleteObject","DeleteObjects","HeadObject","HeadBucket","CreateBucket","DeleteBucket","CopyObject"],
 document:["Get","Put","Update","Delete","Query","Scan","BatchGet","BatchWrite","TransactGet","TransactWrite"]
} as const;
export interface TargetSymbol { module:string; name:string }
export function lookupCommand(service:"s3"|"document", operation:string):TargetSymbol|null {
 const name=(commands[service] as readonly string[]).find(x=>x[0].toLowerCase()+x.slice(1)===operation);
 return name?{module:libs[service],name:name+"Command"}:null;
}
export function clientSymbols(service:"s3"|"document"):TargetSymbol[]{
 return service==="s3"?[{module:libs.s3,name:"S3Client"}]:[{module:libs.dynamodb,name:"DynamoDBClient"},{module:libs.document,name:"DynamoDBDocumentClient"}];
}
export function editClient(node:SgNode,service:"s3"|"document",names:readonly string[],config:string):Edit{
 return node.replace(service==="s3"?`new ${names[0]}(${config})`:
  `${names[1]}.from(new ${names[0]}(${config}), { marshallOptions: { removeUndefinedValues: true } })`);
}
export function editSend(node:SgNode,receiver:string,command:string,argumentsText:string):Edit{
 return node.replace(`${receiver}.send(new ${command}${argumentsText})`);
}
export interface ImportBinding extends TargetSymbol { local:string }
export function editImports(node:SgNode,entries:readonly ImportBinding[],commonJs:boolean):Edit{
 const groups=new Map<string,ImportBinding[]>();
 for(const b of entries){const g=groups.get(b.module)??[];g.push(b);groups.set(b.module,g);}
 return node.replace([...groups].map(([module,bs])=>{
  const names=bs.map(b=>b.local===b.name?b.name:b.name+(commonJs?": ":" as ")+b.local).join(", ");
  return commonJs?`const { ${names} } = require(${JSON.stringify(module)});`:`import { ${names} } from ${JSON.stringify(module)};`;
 }).join("\n"));
}
export function editConfigKey(node:SgNode,name:string):Edit{
 if(!/^[a-zA-Z_$][\w$]*$/.test(name))throw new Error("Invalid configuration key");
 return node.replace(name);
}
export function renderClientConfig(original:string, configNode?:SgNode, pathStyleKey?:SgNode):string {
 return configNode&&pathStyleKey?configNode.commitEdits([editConfigKey(pathStyleKey,"forcePathStyle")]):original;
}
