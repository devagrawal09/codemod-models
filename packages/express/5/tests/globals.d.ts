// What a function given to inStep/changesOf/errorOf sees: the harness puts
// these in scope of the workflow step it writes (see harness.ts).
declare const express: typeof import("../src/index.ts").express;
declare const commitChanges: typeof import("codemod/workflow").commitChanges;
declare const code: typeof import("codemod/ast-edit").code;
declare const parse: typeof import("codemod/ast-grep").parse;
declare function parseFile(path: string): import("codemod/ast-grep").SgRoot;
