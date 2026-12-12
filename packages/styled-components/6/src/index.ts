import type { Edit, SgNode as N, SgRoot } from 'codemod/ast-grep';

const tagNames = new Set(['jsx_opening_element','jsx_closing_element','jsx_self_closing_element']);
const fnKinds = new Set(['arrow_function','function_expression','function_declaration','method_definition']);
const words = (n?: N | null): N[] => n?.children().filter(c => c.isNamed() && c.kind() !== 'comment') ?? [];
const p = (n: N) => n.range().start.index;
const end = (n: N) => n.range().end.index;
const eq = (a?: N|null,b?: N|null) => !!a && !!b && p(a)===p(b) && end(a)===end(b) && a.kind()===b.kind();
const simple = (s: string) => /^[A-Za-z_$][\w$]*$/.test(s);
const textOf = (n?: N|null) => n?.text();
const valueOf = (n?: N|null) => n?.kind()==='string' && /^(['"])[\w$/@.-]+\1$/.test(n.text()) ? n.text().slice(1,-1) : undefined;
const keyOf = (n?: N|null) => n?.kind()==='string' ? valueOf(n) : textOf(n);
const idPattern = (n: N): N => n.field('pattern') ?? n;
const firstArg = (n?: N|null) => words(n?.field('arguments'))[0];
const directMember = (n?: N|null) => n?.kind()==='member_expression' && !n.children().some(c=>c.kind()==='optional_chain');
const references = (all: N[], s: string) => all.filter(n=>['identifier','type_identifier','shorthand_property_identifier','shorthand_property_identifier_pattern'].includes(n.kind()) && n.text()===s);
const propsOf = (t: N) => words(t).filter(n=>n.kind()==='jsx_attribute');
const propNode = (a: N) => words(a)[0];
const isLiteralTag = (n?: N|null) => !!n && /^[a-z][a-z0-9]*$/.test(n.text());

function walk(root: N): N[] {
  const out: N[] = [], stack = [root];
  while (stack.length) {
    const n = stack.pop()!;
    out.push(n);
    stack.push(...n.children().reverse());
  }
  return out;
}


export type { SgNode as Node } from 'codemod/ast-grep';
export interface SourceLocation { path:string; start:number; end:number; line:number; column:number }
export interface Located { node:N; location:SourceLocation }
export type BindingRole='styled'|'css'|'keyframes'|'theme'|'sheet'|'other';
export interface BindingFact extends Located { local:string; imported:string; role:BindingRole }
export interface PropFact extends Located { name:string; transient:boolean; origin:'style-read'|'jsx'|'type'|'attrs' }
export interface AttrsFact extends Located { form:'object'|'callback'|'unknown'; props:PropFact[] }
export interface ForwardingFact extends Located { form:'inline'|'unknown'; parameters:N[]; scope:'component'|'provider'; secondArgument:'target' }
export interface ThemeFact extends Located { form:'provider'|'hook'|'prop'; path?:string }
export interface HelperFact extends Located { helper:'css'|'keyframes'; form:'tagged'|'call' }
export interface ComponentFact extends Located { name:string|null; element:string|null; target:'intrinsic'|'composite'|'unknown'; binding:N|null; template:N; props:PropFact[]; attrs:AttrsFact[]; forwarding:ForwardingFact[]; hasOpaqueStyles:boolean; closedLocal:boolean; hasPolymorphism:boolean }
export interface FileFacts { path:string; bindings:BindingFact[]; components:ComponentFact[]; theme:ThemeFact[]; helpers:HelperFact[]; providerForwarding:ForwardingFact[]; unsupportedImport:boolean; parserRecovery:boolean }
const loc=(n:N,path:string):Located=>({...{node:n},location:{path,start:p(n),end:end(n),line:n.range().start.line+1,column:n.range().start.column+1}});
const valueRole:Record<string,BindingRole>={styled:'styled',css:'css',keyframes:'keyframes',useTheme:'theme',ThemeProvider:'theme',StyleSheetManager:'sheet'};
function importFacts(file:N,path:string):BindingFact[]{
  const found:BindingFact[]=[];
  for(const im of words(file).filter(n=>n.kind()==='import_statement' && valueOf(n.field('source'))==='styled-components')){
    const clause=words(im).find(c=>c.kind()==='import_clause');
    if(!clause||im.children().some(c=>c.kind()==='type'))continue;
    const def=words(clause).find(c=>c.kind()==='identifier');
    if(def)found.push({...loc(def,path),local:def.text(),imported:'default',role:'styled'});
    for(const sp of walk(clause).filter(n=>n.kind()==='import_specifier'&&!n.children().some(c=>c.kind()==='type'))){
      const [remote,local=remote]=words(sp);if(remote&&local)found.push({...loc(local,path),local:local.text(),imported:remote.text(),role:valueRole[remote.text()]??'other'});
    }
  }
  return found;
}
function canTraceBinding(binding:BindingFact, all:N[]):boolean {
  return references(all,binding.local).filter(n=>!eq(n,binding.node)).every(n=>{
    const owner=n.parent();
    return !!owner&&(owner.kind()==='import_specifier'||
      tagNames.has(owner.kind())&&eq(owner.field('name'),n)||
      directMember(owner)&&eq(owner.field('object'),n)||
      owner.kind()==='call_expression'&&eq(owner.field('function'),n));
  });
}
function consumers(binding:N,all:N[]):N[]|null {
  const decl=binding.parent(), lex=decl?.parent();
  if(decl?.kind()!=='variable_declarator'||lex?.kind()!=='lexical_declaration'||lex.parent()?.kind()!=='program'||
    !lex.children().some(n=>n.kind()==='const'))return null;
  const use=references(all,binding.text()).filter(n=>!eq(n,binding));
  if(!use.length||use.some(n=>!tagNames.has(n.parent()?.kind()??'')||!eq(n.parent()?.field('name'),n)))return null;
  const tags=use.map(n=>n.parent()!).filter(n=>n.kind()!=='jsx_closing_element');
  return tags.some(t=>words(t).some(n=>n.kind()==='jsx_expression'))?null:tags;
}
function observedConsumers(binding:N,all:N[]):N[]{
  const uses=references(all,binding.text()).filter(n=>!eq(n,binding));
  if(uses.some(n=>{
    const child=n.parent(), kind=child?.kind()??'';
    return n.kind()==='shorthand_property_identifier_pattern' ||
      ['formal_parameters','required_parameter','optional_parameter','rest_pattern','catch_clause','object_pattern','array_pattern','import_specifier','namespace_import','import_clause'].includes(kind) ||
      ['variable_declarator','class_declaration','function_declaration'].includes(kind)&&eq(child?.field('name'),n) ||
      kind==='arrow_function'&&eq(child?.field('parameter'),n);
  }))return [];
  return uses.flatMap(n=>{
    const tag=n.parent();
    return tag&&['jsx_opening_element','jsx_self_closing_element'].includes(tag.kind())&&eq(tag.field('name'),n)?[tag]:[];
  });
}
interface Factory { target:ComponentFact['target']; element:string|null; chain:N[]; types:N[] }
function traceFactory(n:N|null|undefined,names:Set<string>, depth=0):Factory|null {
  if(!n||depth>9)return null;
  if(n.kind()==='instantiation_expression'||n.kind()==='non_null_expression'){
    const base=traceFactory(words(n)[0],names,depth+1), args=words(n).find(v=>v.kind()==='type_arguments');
    if(base&&args)base.types.push(args);return base;
  }
  if(directMember(n)&&names.has(textOf(n.field('object'))??'')&&isLiteralTag(n.field('property')))return {target:'intrinsic',element:n.field('property')!.text(),chain:[],types:[]};
  if(n.kind()!=='call_expression')return null;
  const f=n.field('function'), a=firstArg(n);
  if(names.has(textOf(f)??'')){
    const literal=valueOf(a), native=!!literal&&/^[a-z][a-z0-9]*$/.test(literal);
    return {target:native?'intrinsic':a?.kind()==='identifier'?'composite':'unknown',element:literal??a?.text()??null,chain:[],types:[]};
  }
  if(directMember(f)&&['attrs','withConfig'].includes(textOf(f?.field('property'))??'')){
    const base=traceFactory(f?.field('object'),names,depth+1);if(base)base.chain.push(n);return base;
  }
  return null;
}
function prop(n:N,name:string,origin:PropFact['origin'],path:string):PropFact{return {...loc(n,path),name,transient:name.startsWith('$'),origin};}
function styleProps(template:N,path:string):{props:PropFact[];theme:ThemeFact[];opaque:boolean}{
  const props:PropFact[]=[],theme:ThemeFact[]=[];let opaque=false;
  for(const sub of words(template).filter(n=>n.kind()==='template_substitution')){
    const fn=words(sub)[0], body=fn?.field('body'), param=fn?.field('parameter')??words(fn?.field('parameters')).map(idPattern)[0];
    if(!fn||fn.kind()!=='arrow_function'||!body||!param||walk(body).some(n=>fnKinds.has(n.kind()))){opaque=true;continue;}
    if(param.kind()==='identifier'){
      for(const ref of references(walk(body),param.text())){
        const mem=ref.parent(), key=mem?.field('property');
        if(!directMember(mem)||!eq(mem?.field('object'),ref)||!key){opaque=true;continue;}
        props.push(prop(key,key.text(),'style-read',path));
        if(key.text()==='theme'){
          let expr=mem!, tail='theme';
          while(directMember(expr.parent())&&eq(expr.parent()?.field('object'),expr)){expr=expr.parent()!; tail+='.'+expr.field('property')?.text();}
          theme.push({...loc(expr,path),form:'prop',path:tail});
        }
      }
    }else if(param.kind()==='object_pattern'){
      for(const pv of words(param)){
        const key=pv.field('key')??pv,name=keyOf(key);
        if(!name||!simple(name)||!['pair_pattern','shorthand_property_identifier_pattern'].includes(pv.kind())){opaque=true;continue;}
        props.push(prop(key,name,'style-read',path));if(name==='theme')theme.push({...loc(pv,path),form:'prop',path:'theme'});
      }
    }else opaque=true;
  }
  return {props,theme,opaque};
}
export function inspect(root:SgRoot,path=root.relativeFilename()):FileFacts {
  const file=root.root(), nodes=walk(file), bindings=importFacts(file,path), components:ComponentFact[]=[], theme:ThemeFact[]=[], helpers:HelperFact[]=[], providerForwarding:ForwardingFact[]=[];
  const attributed=bindings.filter(b=>canTraceBinding(b,nodes));
  const names=new Set(attributed.filter(b=>b.role==='styled').map(b=>b.local));
  const attributedByName=new Map(attributed.map(b=>[b.local,b]));
  const parseForward=(value:N,scope:ForwardingFact['scope']):ForwardingFact=>({...loc(value,path),form:fnKinds.has(value.kind())?'inline':'unknown',
    parameters:words(value.field('parameters')),scope,secondArgument:'target'});
  const unsupportedImport=words(file).some(n=>n.kind()==='import_statement'&&valueOf(n.field('source'))==='styled-components'&&walk(n).some(m=>m.kind()==='namespace_import'))||
    nodes.some(n=>n.kind()==='call_expression'&&/^(?:require|import)$/.test(textOf(n.field('function'))??'')&&valueOf(firstArg(n))==='styled-components');
  for(const node of nodes){
    if(node.kind()==='call_expression'){
      const f=node.field('function'), a=node.field('arguments'), b=attributedByName.get(textOf(f)??'');
      if(b?.role==='css'||b?.role==='keyframes')helpers.push({...loc(node,path),helper:b.role,form:a?.kind()==='template_string'?'tagged':'call'});
      if(b?.imported==='useTheme')theme.push({...loc(node,path),form:'hook'});
      if(a?.kind()!=='template_string')continue;
      const factory=traceFactory(f,names);if(!factory)continue;
      const binding=node.parent()?.kind()==='variable_declarator'?node.parent()?.field('name')??null:null;
      const jsx=binding?.kind()==='identifier'?consumers(binding,nodes):null;
      const observed=binding?.kind()==='identifier'?observedConsumers(binding,nodes):[];
      const attrs:AttrsFact[]=[],forwarding:ForwardingFact[]=[];
      const styling=styleProps(a,path), props=[...styling.props];
      theme.push(...styling.theme);
      for(const t of observed)for(const a of propsOf(t)){const key=propNode(a);if(key)props.push(prop(key,key.text(),'jsx',path));}
      for(const t of factory.types)for(const type of words(t))if(type.kind()==='object_type')for(const f of words(type)){
        const name=f.field('name');if(name&&f.kind()==='property_signature')props.push(prop(name,keyOf(name)??name.text(),'type',path));
      }
      for(const stage of factory.chain){
        const method=stage.field('function')?.field('property')?.text(), arg=firstArg(stage);if(!arg)continue;
        if(method==='attrs'){
          const form=arg.kind()==='object'?'object':fnKinds.has(arg.kind())?'callback':'unknown';
          let ob: N|undefined|null=arg;
          if(form==='callback'){
            ob=arg.field('body');if(ob?.kind()==='parenthesized_expression')ob=words(ob)[0];
            if(ob?.kind()==='statement_block'){
              const st=words(ob);if(st.length===1&&st[0].kind()==='return_statement')ob=words(st[0])[0];
            }
          }
          const fields=ob?.kind()==='object'?words(ob).flatMap(f=>{
            const key=f.field('key')??(f.kind()==='shorthand_property_identifier'?f:null),name=keyOf(key);
            return key&&name?[prop(key,name,'attrs',path)]:[];
          }):[];
          attrs.push({...loc(arg,path),form,props:fields});props.push(...fields);
        }
        if(method==='withConfig'){
          if(arg.kind()!=='object'||words(arg).some(n=>n.kind()==='spread_element')){
            forwarding.push({...loc(arg,path),form:'unknown',parameters:[],scope:'component',secondArgument:'target'});continue;
          }
          for(const member of words(arg))if(keyOf(member.field('key')??member.field('name'))==='shouldForwardProp')
            forwarding.push(parseForward(member.kind()==='method_definition'?member:member.field('value')??member,'component'));
        }
      }
      const polymorphic=props.some(p=>['as','forwardedAs','$as','$forwardedAs'].includes(p.name))||
        observed.some(t=>words(t).some(n=>n.kind()==='jsx_expression'));
      components.push({...loc(node,path),name:binding?.text()??null,element:factory.element,target:factory.target,binding,template:a,props,attrs,forwarding,
        hasOpaqueStyles:styling.opaque,closedLocal:!!jsx,hasPolymorphism:polymorphic});
    }
    if(node.kind()==='jsx_opening_element'||node.kind()==='jsx_self_closing_element'){
      const b=attributedByName.get(node.field('name')?.text()??'');
      if(b?.imported==='ThemeProvider')theme.push({...loc(node,path),form:'provider'});
      if(b?.role==='sheet')for(const a of propsOf(node))if(propNode(a)?.text()==='shouldForwardProp'){
        const rhs=words(a)[1], fn=rhs?.kind()==='jsx_expression'?words(rhs)[0]:undefined;
        providerForwarding.push(parseForward(fn??a,'provider'));
      }
    }
  }
  return {path,bindings,components,theme,helpers,providerForwarding,unsupportedImport,parserRecovery:nodes.some(n=>n.kind()==='ERROR')};
}
export function editIdentifier(node:N,value:string):Edit {
  if(!simple(value))throw new Error('Expected a bare identifier');
  return node.replace(value);
}
export function editTemplateNode(node:N,value:string):Edit {return node.replace(value);}
export function editAttrsArgument(node:N,value:string):Edit {return node.replace(value);}

export interface AttrsFactorySpec { argument:N; callback:N; body:N; parameter:string }
export interface FilterSpec { parameters:N; prop:N; target?:N; validatorUses:N[]; replacement?:string }
function positionIn(root:N,n:N,end=false):number {
  const bytes=new TextEncoder().encode(root.text());
  return new TextDecoder().decode(bytes.slice(0,(end?n.range().end.index:n.range().start.index)-root.range().start.index)).length;
}
export function editForwardingFilter(spec:FilterSpec):Edit[] {
  const {parameters,prop,target,validatorUses,replacement}=spec;
  const raw=parameters.text(), cut=positionIn(parameters,prop,true);
  const next=target?raw.slice(0,cut)+', /* v6 target */ '+raw.slice(positionIn(parameters,target)):raw.slice(0,cut)+')';
  return [parameters.replace(next),...(replacement?validatorUses.map(n=>editIdentifier(n,replacement)):[])];
}
export function editAttrsFactory(spec:AttrsFactorySpec):Edit {
  const {argument,callback,body,parameter}=spec, raw=argument.text();
  if(!simple(parameter))throw new Error('Expected a bare attrs parameter');
  const call=body.kind()==='statement_block'?'('+callback.text()+')('+parameter+')':'('+body.text()+')';
  return argument.replace('('+parameter+') => ('+raw.slice(0,positionIn(argument,callback))+call+raw.slice(positionIn(argument,callback,true))+')');
}
export function editTransientProp(node:N, name:string):Edit {
  if(!simple(name)||name.startsWith('$'))throw new Error('Expected a non-transient prop');
  return node.replace('$'+name+(node.kind()==='shorthand_property_identifier_pattern'?': '+name:''));
}
export function editRemoveAttribute(attribute:N):Edit {
  const tag=attribute.parent();
  if(!tag)return attribute.replace('');
  const raw=tag.text(), edge=positionIn(tag,attribute), from=raw.slice(0,edge).replace(/[ \t\r\n]+$/,'').length;
  return tag.replace(raw.slice(0,from)+raw.slice(positionIn(tag,attribute,true)));
}
export function editSourcePreamble(root:SgRoot,point:N|undefined,notes:readonly string[],validatorImport?:string):Edit|null {
  const file=root.root(), raw=file.text(), eol=raw.includes('\r\n')?'\r\n':'\n';
  const at=point?positionIn(file,point):raw.length;
  const text=notes.filter(n=>!raw.includes(n)).map(n=>'// '+n+eol).join('')+
    (validatorImport?"import "+validatorImport+" from '@emotion/is-prop-valid';"+eol:'');
  if(!text)return null;
  if(!point)return file.replace(raw+text);
  return point.replace(text+point.text());
}
