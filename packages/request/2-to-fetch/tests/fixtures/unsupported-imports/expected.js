/* TODO(request-to-fetch): Review callback, stream, option, and error semantics. */
import * as rp from "request-promise";
/* TODO(request-to-fetch): Review callback, stream, option, and error semantics. */
export { request } from "request";
/* TODO(request-to-fetch): Review callback, stream, option, and error semantics. */
const setup = require("request").defaults({ timeout: 100 });
/* TODO(request-to-fetch): Review callback, stream, option, and error semantics. */
async function lazy() { return await import("request-promise"); }
