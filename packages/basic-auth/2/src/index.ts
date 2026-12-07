import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "basic-auth",
    ecosystem: "npm",
    modules: [
      "basic-auth"
    ],
    modeledFor: "2.x"
  },
  guards: [
    {
      api: "default",
      as: "identity",
      proves: "authentication",
      note: "returns { name, pass } or undefined; compares nothing"
    },
    {
      api: "parse",
      as: "identity",
      proves: "authentication"
    }
  ]
};

/**
 * basic-auth 2. `auth(req)` (the module itself) and `auth.parse(header)` return the name and password of an
 * `Authorization: Basic` header, or `undefined`. They check nothing: the code that calls them compares the
 * credentials and rejects.
 */
export function basicAuth() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default basicAuth;
