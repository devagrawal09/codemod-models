import type { SgRoot } from 'codemod/ast-grep';
import { inspect, type SourceLocation, type FileFacts } from '@codemod-models/styled-components-6';

export interface DomPropFinding {
  component:string|null;
  element:string;
  prop:string;
  componentLocation:SourceLocation;
  evidenceLocations:SourceLocation[];
  evidence:'jsx'|'attrs'|'declared-in-styles';
  potential:true;
}
const styleNames=new Set(['primary','secondary','compact','isActive','isSelected','isOpen','variant','fullWidth','highlight','isDisabled','isLoading','isFocused','isVisible','isExpanded','isHighlighted','tone','emphasis','accent','spacing','sizeVariant','intent']);
export function findPotentialLeaks(facts:FileFacts):DomPropFinding[]{
  if(facts.providerForwarding.length)return [];
  return facts.components.flatMap(c=>{
    if(c.target!=='intrinsic'||!c.element||c.forwarding.length||c.hasPolymorphism)return [];
    const safeEvidence=c.props.filter(p=>styleNames.has(p.name)&&!p.transient);
    const names=[...new Set(safeEvidence.map(p=>p.name))].sort();
    return names.map(name=>{
      const refs=safeEvidence.filter(p=>p.name===name);
      return {component:c.name,element:c.element!,prop:name,componentLocation:c.location,evidenceLocations:refs.map(p=>p.location),
            evidence:refs.some(p=>p.origin==='jsx')?'jsx' as const:refs.some(p=>p.origin==='attrs')?'attrs' as const:'declared-in-styles' as const,potential:true as const};
    });
  });
}
export function reportDomProps(root:SgRoot,path?:string):DomPropFinding[]{return findPotentialLeaks(inspect(root,path));}
