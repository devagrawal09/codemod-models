import * as rp from "request-promise";
export { request } from "request";
const setup = require("request").defaults({ timeout: 100 });
async function lazy() { return await import("request-promise"); }
