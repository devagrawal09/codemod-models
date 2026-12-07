import type { CryptoOp, LibrarySecurity } from "@codemod-models/security-facts-1";

const verbs = ["request", "get", "options", "head", "post", "put", "patch", "delete"];
const sessions = ["Session", "sessions.Session", "session", "sessions.session"];
const identity = (api: string, arg = -1): CryptoOp => ({
  api, whenArg: [{ arg, option: "cert" }], operation: "key-import", function: "signature", protocol: "TLS",
  note: "For HTTPS using the standard adapter, cert selects a PEM file containing the client identity or a (certificate, private key) path pair. The external key and certificate decide their algorithms; the option does not prove a client-auth handshake.",
});

const SECURITY: LibrarySecurity = {
  library: { name: "requests", ecosystem: "pypi", modules: ["requests"], modeledFor: "2.32.5" },
  types: { "Session()": ["Session"], "sessions.Session()": ["Session"] },
  results: { session: "Session()", "sessions.session": "sessions.Session()" },
  crypto: verbs.flatMap((verb) => [identity(verb), identity(`api.${verb}`)]).concat(
    sessions.flatMap((maker) => [...verbs, "send"].map((method) =>
      identity(`${maker}().${method}`, method === "request" ? 14 : -1))),
  ),
  inert: [...sessions, "Request", "models.Request", "Session().prepare_request", "sessions.Session().prepare_request"],
};

export function requests() {
  return { security: (): LibrarySecurity[] => [SECURITY] };
}

export default requests;
