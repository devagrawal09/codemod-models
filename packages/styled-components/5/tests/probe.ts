import {parse} from "codemod/ast-grep";
import type {WorkflowFile} from "codemod/workflow";
import {inspect, editIdentifier, editAttrsArgument} from '../src/index.ts';
function summarize(file:WorkflowFile){
  const root=parse(file), f=inspect(root,file.path);
  const props=(facts:typeof f.components[number]['props'])=>facts.map(p=>[p.name,p.transient,p.origin,p.location.line]);
  return {
    bindings:f.bindings.map(b=>[b.local,b.imported,b.role,b.location.line]),
    components:f.components.map(c=>[c.name,c.target,c.element,c.location.line,c.closedLocal,c.hasPolymorphism,c.hasOpaqueStyles,props(c.props),
      c.attrs.map(a=>[a.form,props(a.props)]),c.forwarding.map(d=>[d.form,d.scope,d.parameters.length,d.secondArgument])]),
    provider:f.providerForwarding.map(p=>[p.form,p.parameters.length,p.secondArgument]),
    theme:f.theme.map(t=>[t.form,t.path??null,t.location.line]),
    helpers:f.helpers.map(h=>[h.helper,h.form,h.location.line]),
    unsupportedImport:f.unsupportedImport,parserRecovery:f.parserRecovery,
    editChecks:f.components.filter(c=>c.name==='Fixture').map(c=>root.root().commitEdits([
      ...(c.binding?[editIdentifier(c.binding,'Example')]:[]),...(c.attrs.length?[editAttrsArgument(c.attrs[0].node,"{ role: 'region' }")]:[])
    ]))
  };
}
export default summarize;
