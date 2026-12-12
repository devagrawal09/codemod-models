// What a function given to inStep/changesOf/errorOf sees: the harness puts
// these in scope of the workflow step it writes (see harness.ts).
declare const next14: typeof import("@codemod-models/next-14").next;
declare const next15: typeof import("@codemod-models/next-15").next;
declare const migrateRequestApis: typeof import("../src/index.ts").migrateRequestApis;
declare const requestApiTodo: typeof import("../src/index.ts").requestApiTodo;
declare const commitChanges: typeof import("codemod/workflow").commitChanges;
declare const files: typeof import("codemod/files").files;
declare function parseFile(path: string): import("codemod/ast-grep").SgRoot;
