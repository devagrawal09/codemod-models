import type {SgRoot} from "codemod/ast-grep";
import {inspect as read2,type ReadOptions,type Location} from "@codemod-models/aws-sdk-2";
import {inspect as read3} from "@codemod-models/aws-sdk-3";
export interface ResourceFinding { major:2|3; kind:"bucket"|"table"; name:string|null; operation:string; location:Location }
export function reportResourceNames(root:SgRoot,options?:ReadOptions):ResourceFinding[]{
 return ([{major:2,operations:read2(root,options).operations},{major:3,operations:read3(root,options).operations}] as const)
   .flatMap(({major,operations})=>operations.flatMap(op=>op.resources.map(r=>({major,kind:r.kind,name:r.value,operation:op.method,location:r.location}))))
   .sort((a,b)=>a.location.start-b.location.start||a.major-b.major);
}
