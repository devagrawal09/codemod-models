import libDefault from "node-fetch";
import * as lib from "node-fetch";

export async function use(a: any, b: any, c: any) {
  libDefault(a, b, c);
  new lib.Request(a, b, c);
}
