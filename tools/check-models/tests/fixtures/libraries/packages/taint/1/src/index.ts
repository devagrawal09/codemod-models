import { nameNode } from "@codemod-models/jsonwebtoken-9";
import { app } from "@codemod-models/express-5";
/** A concept: libraries are fine, frameworks are not. */
export const taint = () => [nameNode, app];
