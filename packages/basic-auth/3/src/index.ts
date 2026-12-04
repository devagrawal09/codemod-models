import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "basic-auth",
    ecosystem: "npm",
    modules: [
      "basic-auth"
    ],
    modeledFor: "3.x"
  },
  guards: [
    {
      api: "parse",
      as: "identity",
      proves: "authentication",
      note: "returns { name, pass } or undefined; compares nothing"
    }
  ],
  inert: [
    "format"
  ]
};

/**
 * basic-auth 3. `parse(header)` returns the name and password of an `Authorization: Basic` header value, or
 * `undefined`. It checks nothing: the code that calls it compares the credentials and rejects. Version 3 has no
 * default export (2.x had `auth(req)`).
 */
export function basicAuth() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default basicAuth;
