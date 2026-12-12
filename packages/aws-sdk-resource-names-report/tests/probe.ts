import type {WorkflowFile} from "codemod/workflow";
import {parse} from "codemod/ast-grep";
import {reportResourceNames} from "../src/index.ts";
const collect=(file:WorkflowFile)=>reportResourceNames(parse(file),{semanticLanguage:"javascript"});
export default collect;
