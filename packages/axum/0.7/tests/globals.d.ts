// What a function given to inStep/changesOf/errorOf sees: the harness puts
// these in scope of the workflow step it writes (see harness.ts).
declare const axum: typeof import("../src/index.ts").axum;
declare const commitChanges: typeof import("codemod/workflow").commitChanges;
declare function parseFile(path: string): import("codemod/ast-grep").SgRoot;
