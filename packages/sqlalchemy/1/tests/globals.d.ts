// What a function given to inStep/changesOf/errorOf sees: the harness puts
// these in scope of the workflow step it writes (see harness.ts).
declare const sqlalchemy: typeof import("../src/index.ts").sqlalchemy;
declare const commitChanges: typeof import("codemod/workflow").commitChanges;
declare const symbols: typeof import("codemod/semantic").symbols;
declare const files: typeof import("codemod/files").files;
declare function parseFile(path: string): import("codemod/ast-grep").SgNode;
declare function nodeText(node: import("codemod/ast-grep").SgNode | null): string | null;
