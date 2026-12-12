import {parse} from "codemod/ast-grep";
import type {WorkflowFile} from "codemod/workflow";
import {reportDomProps} from '../src/index.ts';
function summarize(file:WorkflowFile){
 return reportDomProps(parse(file),file.path).map(f=>[f.component,f.element,f.prop,f.evidence,f.componentLocation.line,f.evidenceLocations.map(l=>l.line)]);
}
export default summarize;
