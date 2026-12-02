// What a function given to inStep/changesOf/errorOf sees: the harness puts
// these in scope of the workflow step it writes (see harness.ts).
declare const hono: typeof import("../src/index.ts").hono;
declare const commitChanges: typeof import("codemod/workflow").commitChanges;
declare const code: typeof import("codemod/ast-edit").code;
declare function parseFile(path: string): import("codemod/ast-grep").SgRoot;
