import type { IncomingMessage } from "node:http";

/**
 * Match the Node Next server's nullish header defaults at the transport boundary.
 * Don't derive the peer, port or scheme from any other request header, and don't
 * change which proxy headers the transport uses to construct its request URL.
 */
export function fillForwardedHeaders(req: IncomingMessage, headers?: Headers) {
  const socket = req.socket;
  const suppliedProto = req.headers["x-forwarded-proto"];
  const https = suppliedProto ? suppliedProto === "https" : "encrypted" in socket && socket.encrypted === true;
  const defaults = {
    "x-forwarded-host": req.headers.host ?? socket.localAddress,
    "x-forwarded-port": socket.localPort?.toString() ?? (https ? "443" : "80"),
    "x-forwarded-proto": https ? "https" : "http",
    "x-forwarded-for": socket.remoteAddress,
  };
  for (const [key, value] of Object.entries(defaults)) {
    if (req.headers[key] != null || value === undefined) continue;
    req.headers[key] = value;
    req.rawHeaders.push(key, value);
    headers?.set(key, value);
  }
}
