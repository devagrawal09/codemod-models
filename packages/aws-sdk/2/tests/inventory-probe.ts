import type {WorkflowFile} from "codemod/workflow";
import {parse} from "codemod/ast-grep";
import {inspect,publicFacts} from "../src/index.ts";
const collect=(file:WorkflowFile)=>publicFacts(inspect(parse(file),{semanticLanguage:"javascript"}));
export default collect;
