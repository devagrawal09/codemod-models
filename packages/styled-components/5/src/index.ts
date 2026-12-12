import type { Edit, SgNode as N, SgRoot } from 'codemod/ast-grep';

const styleOnly = new Set(['primary','secondary','compact','isActive','isSelected','isOpen','variant','fullWidth','highlight','isDisabled','isLoading','isFocused','isVisible','isExpanded','isHighlighted']);
const allowedPrimitiveKinds = new Set(['string','number','true','false','null']);
const obsoleteTypes = new Set(['ThemedStyledComponentsModule','ThemedStyledProps','FlattenSimpleInterpolation','FlattenInterpolation','ThemeProps','StyledComponentPropsWithRef','StyledComponentInnerComponent']);
const equivalent: Record<string,string> = { '$as':'as', '$forwardedAs':'forwardedAs' };
const tagNames = new Set(['jsx_opening_element','jsx_closing_element','jsx_self_closing_element']);
const fnKinds = new Set(['arrow_function','function_expression','function_declaration','method_definition']);
const words = (n?: N | null): N[] => n?.children().filter(c => c.isNamed() && c.kind() !== 'comment') ?? [];
const p = (n: N) => n.range().start.index;
const end = (n: N) => n.range().end.index;
const eq = (a?: N|null,b?: N|null) => !!a && !!b && p(a)===p(b) && end(a)===end(b) && a.kind()===b.kind();
const within = (node: N, bound: N) => p(node) >= p(bound) && end(node) <= end(bound);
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
const noComments = (n: N) => !walk(n).some(c=>c.kind()==='comment');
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
export interface ForwardingFact extends Located { form:'inline'|'unknown'; parameters:N[]; scope:'component'|'provider'; secondArgument:'validator' }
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
    parameters:words(value.field('parameters')),scope,secondArgument:'validator'});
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
            forwarding.push({...loc(arg,path),form:'unknown',parameters:[],scope:'component',secondArgument:'validator'});continue;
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

export type LegacySite =
 | {kind:'validator'; parameters:N; prop:N; validator:N; target?:N; uses:N[]}
 | {kind:'polymorphic-attrs'; key:N}
 | {kind:'field-callback-attrs'; argument:N; callback:N; body:N; parameter?:string; defaults:N[]}
 | {kind:'closed-styling-prop'; name:string; consumers:N[]; typeKey?:N; reads:N[]}
 | {kind:'disabled-vendor-prefixes'; attribute:N};
export interface LegacyFacts { sites:LegacySite[]; diagnostics:LegacyDiagnostic[]; point?:N; names?:ReadonlySet<string>; existingValidator?:string }
const diagnostics = ["external-types", "namespace-import", "dynamic-import", "parse-recovery", "unproven-factory", "open-config", "ambiguous-validator", "polymorphic-attrs", "open-attrs", "ambiguous-field-callback", "opaque-styling", "bare-pseudo-selector", "component-substitution", "unproven-provider", "dynamic-vendor-prefixes", "stylis-plugin", "provider-filter"] as const;
export type LegacyDiagnostic = typeof diagnostics[number];
export function inspectLegacy(root: SgRoot): LegacyFacts {
  const file = root.root(), source=file.text(), top=words(file), all=walk(file);
  const sc = top.filter(n=>n.kind()==='import_statement' && valueOf(n.field('source'))==='styled-components');
  const unsupportedModule = all.some(n=>n.kind()==='call_expression' &&
    /^(?:require|import)$/.test(textOf(n.field('function')) ?? '') && valueOf(firstArg(n))==='styled-components');
  if (!sc.length && !unsupportedModule) return {sites:[], diagnostics:[]};
  const sites: LegacySite[] = [], notes=new Set<LegacyDiagnostic>();
  const add=(why:number)=>notes.add(diagnostics[why]);
  const ownIds=new Set(all.filter(n=>['identifier','type_identifier','property_identifier','shorthand_property_identifier','shorthand_property_identifier_pattern'].includes(n.kind())).map(n=>n.text()));
  const styled: N[] = [], sheets: N[]=[];
  for (const im of sc) {
    const clause=words(im).find(c=>c.kind()==='import_clause');
    if(!clause) continue;
    const def=words(clause).find(c=>c.kind()==='identifier');
    if(def && !im.children().some(c=>c.kind()==='type')) styled.push(def);
    for(const spec of walk(clause).filter(n=>n.kind()==='import_specifier')) {
      const [orig,local=orig]=words(spec);
      if(!orig||!local) continue;
      if(orig.text()==='styled' && !spec.children().some(c=>c.kind()==='type')) styled.push(local);
      if(orig.text()==='StyleSheetManager' && !spec.children().some(c=>c.kind()==='type')) sheets.push(local);
      if(obsoleteTypes.has(orig.text())) add(0);
    }
    if(words(clause).some(n=>n.kind()==='namespace_import')) add(1);
  }
  if(unsupportedModule) add(2);
  if(all.some(n=>n.kind()==='ERROR')) {
    add(3);
    return finish();
  }
  const directRoots=new Map<string,N>();
  for(const binding of styled) {
    const name=binding.text(), use=references(all,name).filter(n=>!eq(n,binding));
    if(use.some(n=>{
      // Any same-named parameter, local declaration, or value escape risks mistaken attribution.
      const owner=n.parent();
      return !(directMember(owner) && eq(owner?.field('object'),n) || owner?.kind()==='call_expression' && eq(owner.field('function'),n)) &&
             !(owner?.kind()==='import_specifier');
    })) add(4);
    else directRoots.set(name,binding);
  }
  function native(prop?:N|null): boolean { return isLiteralTag(prop); }
  function factory(n?:N|null, depth=0): boolean {
    if(!n || depth>7)return false;
    if(n.kind()==='instantiation_expression'||n.kind()==='non_null_expression')return factory(words(n)[0],depth+1);
    if(directMember(n) && directRoots.has(textOf(n.field('object')) ?? '') && native(n.field('property')))return true;
    const f=n.field('function');
    if(n.kind()==='call_expression') {
      if(directRoots.has(textOf(f) ?? ''))return true;
      if(directMember(f) && ['attrs','withConfig'].includes(textOf(f?.field('property')) ?? '')) return factory(f?.field('object'),depth+1);
    }
    return false;
  }
  for(const c of all.filter(n=>n.kind()==='call_expression')) {
    const fn=c.field('function');
    if(!directMember(fn)||!factory(fn?.field('object')))continue;
    const method=textOf(fn?.field('property'));
    const args=words(c.field('arguments')), obj=args[0];
    if(method==='withConfig') {
      if(args.length!==1 || obj?.kind()!=='object') {add(5);continue;}
      const members=words(obj), filters=members.filter(n=>keyOf(n.field('key')??n.field('name'))==='shouldForwardProp');
      if(!filters.length) {if(members.some(n=>n.kind()==='spread_element'))add(5);continue;}
      const filter=filters[0].kind()==='method_definition' ? filters[0] : filters[0].field('value');
      const fallback=()=>add(6);
      if(filters.length!==1 || members.some(n=>n.kind()!=='pair' && !eq(n,filters[0])) || !filter || !['arrow_function','function_expression','method_definition'].includes(filter.kind())) {fallback();continue;}
      const params=words(filter.field('parameters')), body=filter.field('body');
      if(params.length<2 || /\/\* (?:[\w-]+ )?target \*\//.test(filter.field('parameters')?.text()??''))continue;
      const ids=params.map(idPattern), [prop,validator,oldTarget]=ids;
      if(!body || params.length>3 || !ids.every((id,i)=>id.kind()==='identifier' && id.text()===params[i].text()) || !noComments(filter) || walk(body).some(n=>n.kind()==='identifier' && n.text()==='arguments')) {fallback();continue;}
      const uses=references(walk(body),validator.text());
      const simpleCalls=uses.every(n=>{
        const call=n.parent();
        return call?.kind()==='call_expression' && eq(call.field('function'),n) && words(call.field('arguments')).length===1 &&
          textOf(firstArg(call))===prop.text() && !call.children().some(x=>x.kind()==='optional_chain');
      });
      // Explicit target roles and recognizable non-callable names are not validator references.
      if(params.length===2 && !simpleCalls && /(?:target|element|component)/i.test(validator.text()) && !uses.some(n=>eq(n.parent()?.field('function'),n)))continue;
      if(!simpleCalls || uses.some(n=>{let a=n.parent();while(a&&!eq(a,filter)){if(fnKinds.has(a.kind()))return true;a=a.parent();}return false;})) {fallback();continue;}
      if(!uses.length && params.length===2)continue;
      sites.push({kind:'validator', parameters:filter.field('parameters')!, prop:params[0], validator:params[1], target:oldTarget, uses});
    }
    if(method==='attrs') {
      if(args.length!==1) {add(7);continue;}
      if(obj?.kind()==='object') {
        const members=words(obj), dynamic=members.filter(n=>n.kind()==='pair' && ['arrow_function','function_expression'].includes(n.field('value')?.kind() ?? ''));
        const legacy=members.filter(n=>Object.hasOwn(equivalent,keyOf(n.field('key')) ?? ''));
        if(legacy.length) {
          const templateCall=c.parent(), decl=templateCall?.parent(), id=decl?.field('name');
          const tags=id && eq(decl?.field('value'),templateCall) && localTags(id);
          const canRename=legacy.length===1 && keyOf(legacy[0].field('key'))==='$as' &&
            typeof valueOf(legacy[0].field('value'))==='string' && /^[a-z][a-z0-9]*$/.test(valueOf(legacy[0].field('value'))!) &&
            !!tags && directMember(fn?.field('object')) &&
            directRoots.has(fn?.field('object')?.field('object')?.text()??'') &&
            !dynamic.length && !legacy.some(m=>m.field('key')?.kind()!=='property_identifier') &&
            members.every(m=>m.kind()==='pair' && ['property_identifier','string'].includes(m.field('key')?.kind()??'') &&
              !!keyOf(m.field('key')) && !['as','forwardedAs'].includes(keyOf(m.field('key'))!)) &&
            new Set(members.map(m=>keyOf(m.field('key')))).size===members.length &&
            tags.every(t=>propsOf(t).every(a=>!['as','forwardedAs','$as','$forwardedAs'].includes(propNode(a)?.text()??''))) &&
            templateCall?.field('arguments')?.kind()==='template_string' &&
            !/\$(?:as|forwardedAs)\b/.test(templateCall.field('arguments')?.text()??'');
          if(canRename)sites.push({kind:'polymorphic-attrs', key:legacy[0].field('key')!});
          else add(8);
        }
        if(dynamic.length) {
          const pair=dynamic[0], value=pair.field('value'), k=keyOf(pair.field('key'));
          const params=words(value?.field('parameters')).map(idPattern), single=value?.field('parameter');
          const body=value?.field('body');
          if(!legacy.length && dynamic.length===1 && k && simple(k) && value?.kind()==='arrow_function' && body &&
             (single ? single.kind()==='identifier' : params.length<=1 && params.every((n,i)=>n.kind()==='identifier' && n.text()===words(value.field('parameters'))[i].text())) &&
             noComments(obj) && !value.children().some(n=>n.kind()==='async') &&
             !walk(body).some(n=>['this','super'].includes(n.kind()) || n.kind()==='identifier' && n.text()==='arguments') &&
             members.every(m=>m.kind()==='pair' && simple(keyOf(m.field('key')) ?? '') && (eq(m,pair)||allowedPrimitiveKinds.has(m.field('value')?.kind() ?? ''))) &&
             !members.some(m=>['__proto__','constructor','prototype'].includes(keyOf(m.field('key'))??'')) &&
             new Set(members.map(m=>keyOf(m.field('key')))).size===members.length) {
            const param=single??params[0];
            sites.push({kind:'field-callback-attrs', argument:obj, callback:value, body, parameter:param?.text(), defaults:members});
          } else add(9);
        }
      } else if(obj && fnKinds.has(obj.kind()) && walk(obj).some(n=>Object.hasOwn(equivalent,n.text()))) {
        add(8);
      }
    }
  }

  function localTags(id:N):N[]|null {
    const decl=id.parent(), lex=decl?.parent();
    if(decl?.kind()!=='variable_declarator'||lex?.kind()!=='lexical_declaration'||lex.parent()?.kind()!=='program'||
       !lex.children().some(n=>n.kind()==='const'))return null;
    const use=references(all,id.text()).filter(n=>!eq(n,id));
    if(!use.length||use.some(n=>!tagNames.has(n.parent()?.kind() ?? '') || !eq(n.parent()?.field('name'),n)))return null;
    const tags=use.map(n=>n.parent()!).filter(n=>n.kind()!=='jsx_closing_element');
    if(tags.some(t=>words(t).some(n=>n.kind()==='jsx_expression')))return null;
    return tags;
  }
  for(const n of all.filter(n=>n.kind()==='variable_declarator')) {
    const id=n.field('name'), call=n.field('value'), fn=call?.field('function'), template=call?.field('arguments');
    if(!id || id.kind()!=='identifier' || call?.kind()!=='call_expression' || template?.kind()!=='template_string'||!factory(fn))continue;
    const simpleFn=fn?.kind()==='non_null_expression' ? words(fn)[0] : fn;
    const inst=simpleFn?.kind()==='instantiation_expression';
    const nativeRoot=inst?words(simpleFn)[0]:simpleFn;
    const bareNative=directMember(nativeRoot) && directRoots.has(nativeRoot?.field('object')?.text()??'') && native(nativeRoot?.field('property'));
    const locationTags=localTags(id);
    const possible=new Map<string,{edits:N[];invalid:boolean}>();
    const entry=(name:string)=>{let z=possible.get(name);if(!z){z={edits:[],invalid:false};possible.set(name,z);}return z;};
    let unknownStyleRef=false;
    for(const sub of words(template).filter(n=>n.kind()==='template_substitution')) {
      const outer=words(sub)[0];
      if(!outer || outer.kind()!=='arrow_function'){unknownStyleRef=true;continue;}
      const body=outer.field('body'), form=words(outer.field('parameters')).map(idPattern), param=outer.field('parameter')??form[0];
      if(!body || !param || form.length>1 || walk(body).some(n=>fnKinds.has(n.kind()))) {unknownStyleRef=true;continue;}
      if(param.kind()==='identifier'){
        for(const ref of references(walk(body),param.text())){
          const member=ref.parent(), name=member?.field('property')?.text();
          if(!directMember(member)||!eq(member?.field('object'),ref)||!name){unknownStyleRef=true;continue;}
          if(styleOnly.has(name)) {
            const z=entry(name), parent=member?.parent();
            z.invalid ||= !!parent && (['assignment_expression','augmented_assignment_expression','update_expression','unary_expression'].includes(parent.kind()) ||
              parent.kind()==='call_expression' && eq(parent.field('function'),member));
            z.edits.push(member!.field('property')!);
          } else if(name!=='theme'&&!name.startsWith('$'))unknownStyleRef=true;
        }
      } else if (param.kind()==='object_pattern') {
        for(const prop of words(param)){
          const name=keyOf(prop.field('key') ?? prop);
          if(!name || (!styleOnly.has(name) && name!=='theme' && !name.startsWith('$'))){unknownStyleRef=true;continue;}
          if(!styleOnly.has(name))continue;
          const z=entry(name);
          if(prop.kind()==='shorthand_property_identifier_pattern') z.edits.push(prop);
          else if(prop.kind()==='pair_pattern' && prop.field('key')?.kind()==='property_identifier')z.edits.push(prop.field('key')!);
          else z.invalid=true;
        }
      } else unknownStyleRef=true;
    }
    if(unknownStyleRef) add(10);
    if(!possible.size)continue;
    const typeArgs=inst ? words(simpleFn).find(n=>n.kind()==='type_arguments') : undefined;
    const typeObj=typeArgs && words(typeArgs).length===1 && words(typeArgs)[0].kind()==='object_type' ? words(typeArgs)[0] : undefined;
    for(const [name, item] of possible){
      const transient='$'+name;
      const props=locationTags?.flatMap(propsOf) ?? [];
      const matching=props.map(propNode).filter(n=>n?.text()===name);
      const typeFields=typeObj ? words(typeObj).filter(m=>m.kind()==='property_signature' && keyOf(m.field('name'))===name) : [];
      if(!bareNative||!locationTags||!matching.length||unknownStyleRef||item.invalid||n.field('type')||
         props.some(a=>['as','forwardedAs','$as','$forwardedAs',transient].includes(propNode(a)?.text() ?? ''))||
         walk(template).some(n=>n.text()===transient)||
         (inst && (!typeObj || typeFields.length!==1 || typeFields[0].field('name')?.kind()!=='property_identifier' ||
            words(typeObj).some(m=>m.kind()!=='property_signature'||m.field('name')?.text()===transient)))) {
        add(10);
        continue;
      }
      sites.push({kind:'closed-styling-prop', name, consumers:matching.filter((n):n is N=>!!n), typeKey:typeFields[0]?.field('name')??undefined, reads:item.edits});
    }
  }
  for(const node of all.filter(n=>n.kind()==='template_string')){
    const call=node.parent(), fn=call?.field('function');
    if(call?.kind()!=='call_expression' || !factory(fn))continue;
    if(/(?:^|[{;}\n])\s*(?::(?:hover|focus|active|checked|before|after|disabled|first-child|last-child)\b)/i.test(node.text().slice(1))) {
      add(11);
    }
  }
  for(const node of all.filter(n=>n.kind()==='member_expression')){
    if(node.field('property')?.text()==='withComponent')add(12);
  }
  for(const sheet of sheets){
    const uses=references(all,sheet.text()).filter(n=>!eq(n,sheet));
    if(uses.some(n=> !tagNames.has(n.parent()?.kind() ?? '') && n.parent()?.kind()!=='import_specifier')) {
      add(13);continue;
    }
    for(const ref of uses){
      const tag=ref.parent();
      if(!tag||!['jsx_opening_element','jsx_self_closing_element'].includes(tag.kind())||!eq(tag.field('name'),ref))continue;
      const props=propsOf(tag);
      for(const att of props){
        const [name,value]=words(att);
        if(name?.text()==='disableVendorPrefixes'){
          if(props.some(a=>propNode(a)?.text()==='enableVendorPrefixes')||words(tag).some(a=>a.kind()==='jsx_expression')||
            value && !(value.kind()==='jsx_expression'&&words(value)[0]?.kind()==='true')) {
            add(14);continue;
          }
          sites.push({kind:'disabled-vendor-prefixes', attribute:att});
        }
        if(name?.text()==='stylisPlugins')add(15);
        if(name?.text()==='shouldForwardProp')add(16);
      }
    }
  }
  if(all.some(n=>n.kind()==='jsx_attribute' && Object.hasOwn(equivalent,propNode(n)?.text()??''))) {
    add(8);
  }
  return finish();
  function finish():LegacyFacts {
    const point=top.find(n=>n.kind()!=='hash_bang_line' && !(n.kind()==='expression_statement' && words(n)[0]?.kind()==='string'));
    return {sites, diagnostics:[...notes], point, names:ownIds, existingValidator: importedValidator(top,all)};
  }
}
function importedValidator(top:N[],all:N[]):string|undefined {
  for(const i of top.filter(n=>n.kind()==='import_statement'&&valueOf(n.field('source'))==='@emotion/is-prop-valid')){
    const clause=words(i).find(n=>n.kind()==='import_clause'), id=words(clause).find(n=>n.kind()==='identifier');
    if(id&&references(all,id.text()).every(n=>eq(n,id)||n.parent()?.kind()==='call_expression'&&eq(n.parent()?.field('function'),n)))return id.text();
  }
  return undefined;
}
