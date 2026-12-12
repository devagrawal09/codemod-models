import type { SgNode, SgRoot } from "codemod/ast-grep";

export type Service = "s3" | "document";
type Origin = "namespace" | "s3" | "dynamo";
export type Source = { statement: SgNode; commonJs: boolean; bindings: Map<string, Origin>; spec: SgNode };
export type Client = { binding: SgNode; expression: SgNode; service: Service; config: string; configNode?:SgNode; pathStyleKey?:SgNode };

const v2Modules = new Map<string, Origin>([
  ["aws-sdk", "namespace"],
  ["aws-sdk/clients/s3", "s3"],
  ["aws-sdk/clients/dynamodb", "dynamo"],
]);

const nameKinds = new Set([
  "identifier", "type_identifier", "shorthand_property_identifier",
  "shorthand_property_identifier_pattern", "property_identifier",
  "statement_identifier", "nested_type_identifier",
]);

function is<K extends string>(node: SgNode | null | undefined, kind: K): node is SgNode & { kind(): K } {
  return node?.kind() === kind;
}

export function named(node: SgNode | null): SgNode[] {
  return node?.children().filter(child => child.isNamed()) ?? [];
}

function key(node: SgNode): string {
  const { start, end } = node.range();
  return start.index + ":" + end.index;
}

export function stringValue(node: SgNode | null): string | null {
  if (!is(node, "string")) return null;
  const content = node.text();
  if (!/^(['"])[^\\\r\n]*\1$/.test(content)) return null;
  return content.slice(1, -1);
}

function declarators(statement: SgNode): SgNode[] {
  if (!is(statement, "lexical_declaration") ||
      !statement.children().some(part => part.kind() === "const")) return [];
  return named(statement).filter(part => part.kind() === "variable_declarator");
}

function sourceOf(statement: SgNode): Source | null {
  if (is(statement, "import_statement")) {
    const spec = statement.field("source");
    const origin = v2Modules.get(stringValue(spec) ?? "");
    if (!spec || !origin) return null;
    const clause = named(statement).find(node => is(node, "import_clause"));
    if (!clause || named(statement).length !== 2 ||
        /^import\s+type\b/.test(statement.text()) || /\/\*|\/\//.test(statement.text())) return null;
    const parts = named(clause);
    if (parts.length !== 1) return null;
    const item = parts[0];
    const bindings = new Map<string, Origin>();
    if (is(item, "identifier")) {
      bindings.set(item.text(), origin);
    } else if (is(item, "namespace_import") && origin === "namespace") {
      const local = named(item)[0];
      if (!is(local, "identifier")) return null;
      bindings.set(local.text(), origin);
    } else if (is(item, "named_imports") && origin === "namespace") {
      for (const imported of named(item)) {
        if (!is(imported, "import_specifier") || /^type\s/.test(imported.text())) return null;
        const name = imported.field("name")?.text();
        const local = imported.field("alias") ?? imported.field("name");
        if (!is(local, "identifier") || bindings.has(local.text())) return null;
        if (name === "S3") bindings.set(local.text(), "s3");
        else if (name === "DynamoDB") bindings.set(local.text(), "dynamo");
        else return null;
      }
    }
    return bindings.size ? { statement, commonJs: false, bindings, spec } : null;
  }

  const declarations = declarators(statement);
  if (declarations.length !== 1 || /\/\*|\/\//.test(statement.text())) return null;
  const declarator = declarations[0];
  const binding = declarator.field("name");
  const call = declarator.field("value");
  if (!is(binding, "identifier") || declarator.field("type") || !is(call, "call_expression")) return null;
  const callee = call.field("function");
  if (!is(callee, "identifier") || callee.text() !== "require") return null;
  const args = named(call.field("arguments"));
  const module = stringValue(args[0] ?? null);
  if (!module || args.length !== 1 || !v2Modules.has(module) ||
      !/^require\s*\(/.test(call.text())) return null;
  return { statement, commonJs: true, bindings: new Map([[binding.text(), v2Modules.get(module)!]]), spec: args[0] };
}

function member(node: SgNode | null): { root: SgNode; path: string[] } | null {
  if (is(node, "identifier")) return { root: node, path: [] };
  if (!is(node, "member_expression")) return null;
  const object = node.field("object");
  const prop = node.field("property");
  if (!object || !is(prop, "property_identifier") ||
      !/^\s*\.\s*$/.test(node.text().slice(object.text().length, -prop.text().length))) return null;
  const parent = member(object);
  return parent ? { root: parent.root, path: [...parent.path, prop.text()] } : null;
}

function serviceFor(origin: Origin, path: string[]): Service | null {
  const dotted = path.join(".");
  if ((origin === "namespace" && dotted === "S3") || (origin === "s3" && !dotted)) return "s3";
  if ((origin === "namespace" && dotted === "DynamoDB.DocumentClient") ||
      (origin === "dynamo" && dotted === "DocumentClient")) return "document";
  return null;
}

function clientConfig(argsNode: SgNode | null, service: Service): string | null {
  const args = named(argsNode);
  if (!argsNode || args.length > 1) return null;
  if (!args.length) return "{}";
  const object = args[0];
  if (!is(object, "object")) return null;
  const keys = new Set<string>();
  for (const entry of named(object)) {
    if (is(entry, "comment")) continue;
    if (!is(entry, "pair")) return null;
    const prop = entry.field("key");
    const propName = is(prop, "property_identifier") ? prop.text() : stringValue(prop);
    const allowed = ["region", "endpoint"];
    if (service === "s3") allowed.push("s3ForcePathStyle", "forcePathStyle");
    if (!prop || !propName || !allowed.includes(propName) || keys.has(propName)) return null;
    keys.add(propName);
  }
  if (keys.has("forcePathStyle")) return null; // not a v2 setting
  return object.text();
}

function leaves(root: SgNode): SgNode[] {
  const result: SgNode[] = [];
  const pending = [root];
  while (pending.length) {
    const node = pending.pop()!;
    result.push(node);
    for (const child of named(node)) pending.push(child);
  }
  return result;
}


export type ClientCall = { request:SgNode; expression:SgNode; receiver:SgNode; method:string; service:Service; args:SgNode[]; argumentsNode:SgNode };
export type MigrationFacts={source:Source;clients:Client[];calls:ClientCall[];usedNames:Set<string>};
export function readSafePromiseGroup(root: SgRoot, supported: (service:Service,method:string)=>boolean): MigrationFacts | null {
  const file = root.root();
  const topLevel = named(file);
  const sources = topLevel.map(sourceOf).filter((item): item is Source => item !== null);
  if (sources.length !== 1) return null;
  const source = sources[0];
  const nodes = leaves(file);
  // Fail closed on additional SDK module strings, dynamic scope, a shadowed require,
  // or constructs that the parser could not confidently recover.
  if (nodes.some(node => is(node, "ERROR") || is(node, "with_statement") ||
    (is(node, "identifier") && node.text() === "eval") ||
    (is(node, "identifier") && /\\(?:u|x)/.test(node.text())) ||
    (is(node, "string") && /^['"]aws-sdk(?:['"]|\/)/.test(node.text()) &&
      key(node) !== key(source.spec)) ||
    (is(node, "template_string") && /^\x60aws-sdk(?:\x60|\/)/.test(node.text()))
  )) return null;
  if (source.commonJs && nodes.some(node =>
    nameKinds.has(node.kind()) && node.text() === "require" &&
    (!is(node.parent(), "call_expression") || node.parent()!.field("function")?.text() !== "require")
  )) return null;

  const consumed = new Set<string>();
  for (const node of leaves(source.statement)) {
    if (source.bindings.has(node.text())) consumed.add(key(node));
  }
  const clients = new Map<string, Client>();
  for (const statement of topLevel) {
    if (statement.range().start.index <= source.statement.range().start.index) continue;
    for (const declarator of declarators(statement)) {
      const binding = declarator.field("name");
      const expression = declarator.field("value");
      if (!is(binding, "identifier") || declarator.field("type") || !is(expression, "new_expression")) continue;
      const constructor = member(expression.field("constructor"));
      const origin = constructor && source.bindings.get(constructor.root.text());
      const service = origin && serviceFor(origin, constructor.path);
      if (!service || !constructor || clients.has(binding.text()) || source.bindings.has(binding.text())) continue;
      const args = expression.field("arguments");
      const config = clientConfig(args, service);
      if (config === null || /\/\*|\/\//.test(expression.text().slice(0, -args!.text().length))) continue;
      const configNode=named(args)[0];
      const pathStyleKey=configNode ? named(configNode).find(p=>keyName(p.field("key"))==="s3ForcePathStyle")?.field("key")??undefined : undefined;
      clients.set(binding.text(), { binding, expression, service, config, configNode, pathStyleKey });
      consumed.add(key(binding));
      consumed.add(key(constructor.root));
    }
  }
  if (!clients.size) return null;

  const calls:ClientCall[]=[];
  const replacements:SgNode[]=[...clients.values()].map(c=>c.expression);
  for (const outer of nodes) {
    if (!is(outer, "call_expression")) continue;
    const promiseMember = outer.field("function");
    const promiseArgs = outer.field("arguments");
    if (!is(promiseMember, "member_expression") || !promiseArgs ||
        !/^\s*\(\s*\)$/.test(outer.text().slice(promiseMember.text().length))) continue;
    const promise = promiseMember.field("property");
    const call = promiseMember.field("object");
    if (promise?.text() !== "promise" || !is(call, "call_expression") ||
        !/^\s*\.\s*promise$/.test(promiseMember.text().slice(call.text().length))) continue;
    const target = member(call.field("function"));
    if (!target || target.path.length !== 1) continue;
    const client = clients.get(target.root.text());
    const method = target.path[0];
    if (!client || !supported(client.service, method) ||
        target.root.range().start.index < client.binding.range().end.index) continue;
    const args = call.field("arguments");
    if (!args || !/^[\s]*\(/.test(call.text().slice(call.field("function")!.text().length))) continue;
    const supplied = named(args).filter(node => !is(node, "comment"));
    if (supplied.length !== 1 && !(method === "listBuckets" && /^\(\s*\)$/.test(args.text()))) continue;
    if (supplied.some(node => is(node, "spread_element"))) continue;
    calls.push({request:call,expression:outer,receiver:target.root,method,service:client.service,args:supplied,argumentsNode:args});
    replacements.push(outer);
    consumed.add(key(target.root));
  }

  // Whole-file transaction: no partial migration when any AWS value/instance escapes,
  // is shadowed, or is used with an unsupported API. Property keys are conservative too.
  if (nodes.some(node => nameKinds.has(node.kind()) &&
      (source.bindings.has(node.text()) || clients.has(node.text())) && !consumed.has(key(node)))) return null;
  const ordered = replacements.sort((a, b) => a.range().start.index - b.range().start.index);
  if (ordered.some((node, i) => i > 0 && ordered[i - 1].range().end.index > node.range().start.index)) return null;

  return {source, clients:[...clients.values()],calls,usedNames:new Set(nodes.filter(node=>nameKinds.has(node.kind())).map(node=>node.text()))};
}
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
function readClients(root:SgRoot){
 const file=root.relativeFilename(), tree=root.root(), all=leaves(tree), bindings=new Map<string,string>();
 let sdkImported=false;
 for(const st of named(tree)){
  const s=sourceOf(st);
  if(s){sdkImported=true;for(const [a,b] of s.bindings)bindings.set(a,b);}
  else if(st.kind()==="import_statement"){
   const module=stringValue(st.field("source"));if(!module||!/^aws-sdk(?:\/clients\/[a-z0-9]+)?$/.test(module))continue;
   sdkImported=true;if(/^import\s+type\b/.test(st.text()))continue;
   if(module!=="aws-sdk"){
    const local=leaves(st).find(n=>n.kind()==="import_clause")?.children().find(n=>n.kind()==="identifier");
    if(local)bindings.set(local.text(),module.split("/").at(-1)!);
   }else for(const n of leaves(st))if(n.kind()==="import_specifier"&&!/^type\s/.test(n.text())){
    const symbol=n.field("name")?.text(),local=(n.field("alias")??n.field("name"))?.text();
    if(symbol&&local)bindings.set(local,symbol==="DynamoDB"?"dynamo":symbol.toLowerCase());
   }
  } else for(const d of declarators(st)){
    const call=d.field("value"), pattern=d.field("name");
    const module=call?.field("function")?.text()==="require"?stringValue(named(call.field("arguments"))[0]??null):null;
    if(!module||!/^aws-sdk(?:\/clients\/[a-z0-9]+)?$/.test(module))continue;
    sdkImported=true;
    if(pattern?.kind()==="identifier"&&module!=="aws-sdk")bindings.set(pattern.text(),module.endsWith("/dynamodb")?"dynamo":module.split("/").at(-1)!);
    if(pattern?.kind()==="object_pattern"&&module==="aws-sdk")for(const prop of named(pattern)){
      const symbol=(prop.field("key")??prop).text(), local=(prop.field("value")??prop).text();
      bindings.set(local,symbol==="DynamoDB"?"dynamo":symbol.toLowerCase());
    }
  }
 }
 const matches=(ref:SgNode)=>bindings.has(ref.text())&&all.filter(n=>n.text()===ref.text()&&n.kind()==="identifier"&&
   ((n.parent()?.kind()==="variable_declarator"&&n.parent()?.field("name")?.text()===ref.text())||n.parent()?.kind()==="formal_parameters")).length<=1;
 const clients:ClientFact[]=[], configuration:ConfigFact[]=[];
 for(const n of all){
  if(!is(n,"new_expression")&&!is(n,"call_expression"))continue;
  const callee=member(n.field("constructor")??n.field("function"));
  if(!callee||!matches(callee.root))continue;
  const origin=bindings.get(callee.root.text())!, dotted=callee.path.join("."), args=named(n.field("arguments"));
  if (origin==="namespace"&&dotted==="config.update"){
   configuration.push({...located(n,file),kind:"global-config",keys:keys(args[0])});continue;
  }
  if (origin==="namespace"&&/(Credentials|CredentialProviderChain)$/.test(dotted)){
   configuration.push({...located(n,file),kind:"credential-helper",keys:[]});continue;
  }
  if(!is(n,"new_expression"))continue;
  const service=serviceFor(origin as Origin,callee.path)??(dotted==="DynamoDB"||(origin==="dynamo"&&!dotted)?"dynamodb":
    origin==="namespace"&&/^[A-Z][A-Za-z0-9]+$/.test(dotted)?dotted.toLowerCase():origin!=="namespace"&&!dotted?origin:null);
  if(!service)continue;
  const d=enclosingDeclaration(n), binding=d?.field("value")?.text()===n.text()&&d.field("name")?.kind()==="identifier"?d.field("name")!.text():null;
  const configKeys=keys(args[0]);
  clients.push({...located(n,file),binding,service,configKeys,credentials:configKeys.some(k=>["credentials","accessKeyId","secretAccessKey","sessionToken"].includes(k))?"explicit":
    args.length&&!is(args[0],"object")?"unknown":"not-observed"});
 }
 for(const n of all) {
  if(n.kind()!=="assignment_expression")continue;
  const l=member(n.field("left"));
  if(l&&bindings.get(l.root.text())==="namespace"&&l.path[0]==="config")
    configuration.push({...located(n,file),kind:"global-config",keys:l.path.slice(1)});
 }
 return {file,all,clients,configuration,sdkImported};
}
export function inspect(root:SgRoot,opts:ReadOptions={}):Facts{
 const {file,all,clients,configuration,sdkImported}=readClients(root);
 const operations:OperationFact[]=[];
 for(const n of all){
  if(!is(n,"call_expression"))continue;
  const m=member(n.field("function"));if(!m||m.path.length!==1)continue;
  const client=clients.filter(x=>x.binding===m.root.text()&&x.location.start<m.root.range().start.index&&uniqueLocal(m.root.text(),all));
  const c=client.length===1?client[0]:resolveForeign(m.root,opts,file);
  if(!c)continue;
  const method=m.path[0], args=named(n.field("arguments")).filter(x=>x.kind()!=="comment");
  const parent=n.parent(), outer=parent?.parent();
  const promise=parent?.kind()==="member_expression"&&parent.field("property")?.text()==="promise"&&outer?.kind()==="call_expression";
  const last=args.at(-1);
  const page=parent?.kind()==="member_expression"&&/^(eachPage|eachItem)$/.test(parent.field("property")?.text()??"")&&outer?.kind()==="call_expression";
  const form=method==="waitFor"?"waiter":page?"paginator":promise?"promise":
   last&&["arrow_function","function_expression"].includes(last.kind())?"callback":"call";
  operations.push({...located(promise||page?outer!:n,file),service:c.service,client:m.root.text(),method,form,construction:c.location,resources:resourceFacts(args[method==="waitFor"?1:0],file,c.service)});
 }
 return {clients,operations,configuration,sdkImported};
}
export function editMethod(call:ClientCall,method:string){
 if(!/^[a-zA-Z_$][\w$]*$/.test(method))throw new Error("Invalid operation identifier");
 return call.request.field("function")!.field("property")!.replace(method);
}
