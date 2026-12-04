import libDefault from "ws";
import * as lib from "ws";

export async function use(a: any, b: any, c: any) {
  new lib.WebSocket(a, b, c);
  libDefault(a, b, c);
  lib.createWebSocketStream(a, b, c);
}
