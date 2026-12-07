import { PYJWT_ALGORITHMS } from "@codemod-models/pyjwt-2";
import type { Arg, CryptoOp, LibrarySecurity } from "@codemod-models/security-facts-1";

const p = (arg: number, option: string): Arg => ({ arg, option });
const BACKEND = "backends.TokenBackend";
// backends.py:27-37: HS/RS/ES algorithms plus PyJWT's requires_cryptography; no "none".
const { none: _none, ...algorithms } = PYJWT_ALGORITHMS;
const configured: CryptoOp = {
  api: BACKEND,
  operation: "other",
  function: "signature",
  protocol: "JWT",
  algorithm: [{ from: p(0, "algorithm"), names: algorithms }],
  note: "TokenBackend requires an algorithm; the settings-backed default is HS256, not a constructor default",
};
const fromBackend = [{ fromMaker: true, configuration: true }] as const;
const encode = `${BACKEND}().encode`;
const decode = `${BACKEND}().decode`;

const SECURITY: LibrarySecurity = {
  library: { name: "djangorestframework-simplejwt", ecosystem: "pypi", modules: ["rest_framework_simplejwt"], modeledFor: "5.x" },
  types: { [`${BACKEND}()`]: ["TokenBackend"] },
  crypto: [
    {
      ...configured,
      operation: "key-import",
      whenArg: [p(1, "signing_key"), p(2, "verifying_key"), p(5, "jwk_url")],
      note: "configures lazy key preparation through PyJWT (PEM keys or a JWK Set URL; backends.py:60-81,117-127)",
    },
    configured,
    {
      api: encode, operation: "jwt-sign", function: "signature", protocol: "JWT",
      algorithm: [...fromBackend], payload: p(0, "payload"),
      note: "uses the configured backend algorithm and prepared signing key; no header override (backends.py:129-144)",
    },
    {
      api: decode, operation: "jwt-verify", function: "signature", protocol: "JWT",
      algorithm: [...fromBackend],
      note: "the allow-list is [self.algorithm], not the token header alone (backends.py:151-170)",
    },
    {
      api: `${BACKEND}().get_verifying_key`, operation: "key-import", function: "signature", protocol: "JWT",
      algorithm: [...fromBackend],
      note: "uses the shared signing key for HMAC, otherwise loads a matching JWK or prepares the configured verifying key (backends.py:117-127)",
    },
  ],
  guards: [{ api: decode, as: "check", proves: "authentication", note: "raises TokenBackendError on a bad token when verification is enabled (backends.py:151-177)" }],
  switches: [{ api: decode, arg: p(1, "verify"), concern: "jwt-verify", unsafe: [false], note: "verify defaults to True; False disables the PyJWT signature check (backends.py:151-170)" }],
  inert: [`${BACKEND}().get_leeway`, "backends"],
};

export function simpleJwt() {
  return { security: (): LibrarySecurity[] => [SECURITY] };
}

export default simpleJwt;
