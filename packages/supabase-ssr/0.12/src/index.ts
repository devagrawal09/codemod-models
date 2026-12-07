import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "@supabase/ssr",
    ecosystem: "npm",
    modules: [
      "@supabase/ssr"
    ],
    modeledFor: "0.12.x"
  },
  guards: [
    {
      api: "createServerClient().auth.getUser",
      as: "identity",
      proves: "authentication",
      note: "asks the auth server who the token belongs to"
    },
    {
      api: "createServerClient().auth.getClaims",
      as: "identity",
      proves: "authentication"
    },
    {
      api: "createServerClient().auth.getSession",
      as: "identity",
      proves: "authentication",
      note: "reads the session from storage without checking it with the auth server"
    },
    {
      api: "createBrowserClient().auth.getUser",
      as: "identity",
      proves: "authentication",
      note: "asks the auth server who the token belongs to"
    },
    {
      api: "createBrowserClient().auth.getClaims",
      as: "identity",
      proves: "authentication"
    },
    {
      api: "createBrowserClient().auth.getSession",
      as: "identity",
      proves: "authentication",
      note: "reads the session from storage without checking it with the auth server"
    }
  ],
  actions: [
    {
      api: "createServerClient().from().insert",
      kind: "db-write"
    },
    {
      api: "createServerClient().from().update",
      kind: "db-write"
    },
    {
      api: "createServerClient().from().upsert",
      kind: "db-write"
    },
    {
      api: "createServerClient().from().delete",
      kind: "db-delete"
    },
    {
      api: "createServerClient().from().select",
      kind: "db-read"
    },
    {
      api: "createServerClient().rpc",
      kind: "db-raw"
    },
    {
      api: "createServerClient().storage.from().upload",
      kind: "fs-write"
    },
    {
      api: "createServerClient().storage.from().remove",
      kind: "fs-delete"
    },
    {
      api: "createServerClient().auth.admin.deleteUser",
      kind: "admin"
    },
    {
      api: "createServerClient().auth.admin.createUser",
      kind: "admin"
    },
    {
      api: "createServerClient().auth.admin.updateUserById",
      kind: "admin"
    },
    {
      api: "createBrowserClient().from().insert",
      kind: "db-write"
    },
    {
      api: "createBrowserClient().from().update",
      kind: "db-write"
    },
    {
      api: "createBrowserClient().from().upsert",
      kind: "db-write"
    },
    {
      api: "createBrowserClient().from().delete",
      kind: "db-delete"
    },
    {
      api: "createBrowserClient().from().select",
      kind: "db-read"
    },
    {
      api: "createBrowserClient().rpc",
      kind: "db-raw"
    },
    {
      api: "createBrowserClient().storage.from().upload",
      kind: "fs-write"
    },
    {
      api: "createBrowserClient().storage.from().remove",
      kind: "fs-delete"
    },
    {
      api: "createBrowserClient().auth.admin.deleteUser",
      kind: "admin"
    },
    {
      api: "createBrowserClient().auth.admin.createUser",
      kind: "admin"
    },
    {
      api: "createBrowserClient().auth.admin.updateUserById",
      kind: "admin"
    }
  ],
  inert: [
    "createServerClient",
    "createBrowserClient"
  ]
};

/**
 * @supabase/ssr. `createServerClient(...)` and `createBrowserClient(...)` return a Supabase client bound to
 * cookies. Its `auth`, `from`, `rpc` and `storage` behave as supabase-js does.
 */
export function supabaseSsr() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default supabaseSsr;
