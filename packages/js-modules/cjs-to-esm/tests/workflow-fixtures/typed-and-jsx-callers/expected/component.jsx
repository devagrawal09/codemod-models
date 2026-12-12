const render = require(/* TODO(codemod-cjs-to-esm): Review this CommonJS load before using the ESM target (entry.js); migrate the caller to import or keep a CJS entry point. */ './entry.js');
export const Component = () => <span>{render()}</span>;
