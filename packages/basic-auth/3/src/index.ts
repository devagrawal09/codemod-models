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
      api: "default",
      as: "identity",
      proves: "authentication"
    },
    {
      api: "parse",
      as: "identity",
      proves: "authentication"
    }
  ]
};

/**
 * basic-auth. `auth(req)` returns the name and password of a request's `Authorization: Basic` header, or
 * `undefined`. It checks nothing: the code that calls it compares the credentials and rejects.
 */
export function basicAuth() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default basicAuth;
