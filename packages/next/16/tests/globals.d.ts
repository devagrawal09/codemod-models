// What a function given to inStep/changesOf/errorOf sees: the harness puts
// these in scope of the workflow step it writes (see harness.ts).
declare const next: typeof import("../src/index.ts").next;
declare const turbopackAliasFacts: typeof import("../src/index.ts").turbopackAliasFacts;
declare const commitChanges: typeof import("codemod/workflow").commitChanges;
declare const symbols: typeof import("codemod/semantic").symbols;
declare const entryPoints: typeof import("codemod/semantic").entryPoints;
declare const files: typeof import("codemod/files").files;
declare function parseFile(path: string): import("codemod/ast-grep").SgRoot;
