/// <reference types="node" />
/** TSDoc is fine. */
export const a = 1;
// a line comment
export const b = 2; /* a trailing block */
/* a block
   over two lines */
export const c = 3;
/**/
// @ts-expect-error: a directive stays
export const d: string = 4;
