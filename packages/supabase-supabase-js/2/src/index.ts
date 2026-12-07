import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "@supabase/supabase-js",
    ecosystem: "npm",
    modules: [
      "@supabase/supabase-js"
    ],
    modeledFor: "2.x"
  },
  types: {
    "createClient()": [
      "SupabaseClient"
    ],
    "SupabaseClient()": [
      "SupabaseClient"
    ]
  },
  guards: [
    {
      api: "createClient().auth.getUser",
      as: "identity",
      proves: "authentication",
      note: "asks the auth server who the token belongs to"
    },
    {
      api: "createClient().auth.getClaims",
      as: "identity",
      proves: "authentication"
    },
    {
      api: "createClient().auth.getSession",
      as: "identity",
      proves: "authentication",
      note: "reads the session from storage without checking it with the auth server"
    }
  ],
  actions: [
    {
      api: "createClient().from().insert",
      kind: "db-write"
    },
    {
      api: "createClient().from().update",
      kind: "db-write"
    },
    {
      api: "createClient().from().upsert",
      kind: "db-write"
    },
    {
      api: "createClient().from().delete",
      kind: "db-delete"
    },
    {
      api: "createClient().from().select",
      kind: "db-read"
    },
    {
      api: "createClient().rpc",
      kind: "db-raw"
    },
    {
      api: "createClient().storage.from().upload",
      kind: "fs-write"
    },
    {
      api: "createClient().storage.from().remove",
      kind: "fs-delete"
    },
    {
      api: "createClient().auth.admin.deleteUser",
      kind: "admin"
    },
    {
      api: "createClient().auth.admin.createUser",
      kind: "admin"
    },
    {
      api: "createClient().auth.admin.updateUserById",
      kind: "admin"
    },
    {
      api: "createClient().storage.from().update",
      kind: "fs-write"
    },
    {
      api: "createClient().storage.from().move",
      kind: "fs-write"
    },
    {
      api: "createClient().storage.from().copy",
      kind: "fs-write"
    },
    {
      api: "createClient().storage.deleteBucket",
      kind: "fs-delete"
    },
    {
      api: "createClient().storage.emptyBucket",
      kind: "fs-delete"
    },
    {
      api: "createClient().auth.admin.inviteUserByEmail",
      kind: "admin"
    },
    {
      api: "createClient().auth.admin.generateLink",
      kind: "admin"
    }
  ],
  inert: [
    "createClient",
    "SupabaseClient"
  ]
};

/**
 * supabase-js. `client.auth.getUser()` returns the user a token belongs to, or an error. `client.from(table)`
 * builds queries; `insert`, `update`, `upsert` write and `delete` deletes.
 */
export function supabaseSupabaseJs() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default supabaseSupabaseJs;
