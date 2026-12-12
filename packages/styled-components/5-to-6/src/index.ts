import type { Edit, SgRoot } from 'codemod/ast-grep';
import { inspectLegacy, type LegacyDiagnostic } from '@codemod-models/styled-components-5';
import { editAttrsFactory, editForwardingFilter, editIdentifier, editRemoveAttribute, editSourcePreamble, editTransientProp } from '@codemod-models/styled-components-6';

export interface MigrationPlan { edits: Edit[]; diagnostics: LegacyDiagnostic[] }
const marker='TODO(styled-components-v6): ';
export const reviewMessages: Record<LegacyDiagnostic,string> = {
  "external-types": "Review types removed or renamed in styled-components v6; use the package’s built-in types.",
  "namespace-import": "Review namespace imports and forwarding or attrs semantics manually.",
  "dynamic-import": "Review CommonJS/dynamic styled-components imports manually.",
  "parse-recovery": "Review parse errors before migrating styled-components.",
  "unproven-factory": "Review shadowed, escaped, or unsupported styled factory binding.",
  "open-config": "Review dynamic withConfig/shouldForwardProp options; v6 gives the callback the target, not the v5 validator.",
  "ambiguous-validator": "Review the shouldForwardProp callback; the v6 second argument is the render target, not a default validator.",
  "polymorphic-attrs": "Review nonstandard attrs arguments.",
  "open-attrs": "Replace transient $as/$forwardedAs with as/forwardedAs after checking attrs precedence and consumers.",
  "ambiguous-field-callback": "Migrate legacy function-valued attrs fields to a single attrs callback by hand.",
  "opaque-styling": "Review v5 default DOM prop filtering and nested CSS semantics; use transient styling props or a v6 forwarding policy where needed.",
  "bare-pseudo-selector": "Review bare nested pseudo-selectors for Stylis v4; add an ampersand only for same-element selectors.",
  "component-substitution": "Replace removed withComponent after checking polymorphic rendering, attrs, and composed styles.",
  "unproven-provider": "Review non-JSX, escaped, or shadowed StyleSheetManager use.",
  "dynamic-vendor-prefixes": "Review inverted vendor prefix option; v6 defaults to disabled.",
  "stylis-plugin": "Check supplied Stylis plugins for v4 support.",
  "provider-filter": "Review provider-level shouldForwardProp for the v6 target signature and precedence."
};

export function planMigration(root:SgRoot):MigrationPlan {
  const facts=inspectLegacy(root), edits:Edit[]=[];
  const names=new Set(facts.names);
  const fresh=(base:string)=>{let name=base;while(names.has(name))name+='_';names.add(name);return name;};
  let helper=facts.existingValidator, addImport:string|undefined;
  for(const site of facts.sites){
    if(site.kind==='validator'){
      if(site.uses.length&&!helper)helper=addImport=fresh('scV6IsPropValid');
      edits.push(...editForwardingFilter({parameters:site.parameters,prop:site.prop,target:site.target,validatorUses:site.uses,replacement:helper}));
    }else if(site.kind==='polymorphic-attrs')edits.push(editIdentifier(site.key,'as'));
    else if(site.kind==='field-callback-attrs')edits.push(editAttrsFactory({argument:site.argument, callback:site.callback,body:site.body,parameter:site.parameter??fresh('scAttrsProps')}));
    else if(site.kind==='closed-styling-prop'){
      for(const token of [...site.consumers,...site.reads,...(site.typeKey?[site.typeKey]:[])])edits.push(editTransientProp(token,site.name));
    }else if(site.kind==='disabled-vendor-prefixes')edits.push(editRemoveAttribute(site.attribute));
  }
  const pre=editSourcePreamble(root,facts.point,facts.diagnostics.map(n=>marker+reviewMessages[n]),addImport);
  if(pre)edits.push(pre);
  const order=edits.sort((a,b)=>a.startPos-b.startPos||a.endPos-b.endPos);
  if(order.some((e,i)=>i>0&&e.startPos<order[i-1].endPos))throw new Error('Overlapping styled-components edits');
  return {edits:order,diagnostics:facts.diagnostics};
}
export function migrateText(root:SgRoot):string|null{
  const {edits}=planMigration(root);
  return edits.length?root.root().commitEdits(edits):null;
}
