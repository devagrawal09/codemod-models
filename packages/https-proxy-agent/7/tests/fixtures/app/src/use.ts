import * as lib from "https-proxy-agent";

export async function use(a: any, b: any, c: any) {
  new lib.HttpsProxyAgent(a, b, c);
}
