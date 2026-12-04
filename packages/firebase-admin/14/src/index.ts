import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "firebase-admin",
    ecosystem: "npm",
    modules: [
      "firebase-admin"
    ],
    modeledFor: "14.x"
  },
  guards: [
    {
      api: "getAuth().verifyIdToken",
      as: "check",
      proves: "authentication",
      note: "the promise rejects when the token is not valid"
    },
    {
      api: "getAuth().verifySessionCookie",
      as: "check",
      proves: "authentication",
      note: "the promise rejects when the token is not valid"
    }
  ],
  actions: [
    {
      api: "getFirestore().collection().add",
      kind: "db-write"
    },
    {
      api: "getFirestore().collection().doc().set",
      kind: "db-write"
    },
    {
      api: "getFirestore().collection().doc().update",
      kind: "db-write"
    },
    {
      api: "getFirestore().collection().doc().create",
      kind: "db-write"
    },
    {
      api: "getFirestore().doc().set",
      kind: "db-write"
    },
    {
      api: "getFirestore().doc().update",
      kind: "db-write"
    },
    {
      api: "getFirestore().doc().create",
      kind: "db-write"
    },
    {
      api: "getFirestore().collection().doc().delete",
      kind: "db-delete"
    },
    {
      api: "getFirestore().doc().delete",
      kind: "db-delete"
    },
    {
      api: "getFirestore().recursiveDelete",
      kind: "db-delete"
    },
    {
      api: "getFirestore().batch().set",
      kind: "db-write"
    },
    {
      api: "getFirestore().batch().update",
      kind: "db-write"
    },
    {
      api: "getFirestore().batch().create",
      kind: "db-write"
    },
    {
      api: "getFirestore().batch().delete",
      kind: "db-delete"
    },
    {
      api: "getFirestore().bulkWriter().set",
      kind: "db-write"
    },
    {
      api: "getFirestore().bulkWriter().update",
      kind: "db-write"
    },
    {
      api: "getFirestore().bulkWriter().create",
      kind: "db-write"
    },
    {
      api: "getFirestore().bulkWriter().delete",
      kind: "db-delete"
    },
    {
      api: "getFirestore().collection().doc().get",
      kind: "db-read"
    },
    {
      api: "getFirestore().doc().get",
      kind: "db-read"
    },
    {
      api: "getFirestore().collection().get",
      kind: "db-read"
    },
    {
      api: "initializeFirestore().collection().add",
      kind: "db-write"
    },
    {
      api: "initializeFirestore().collection().doc().set",
      kind: "db-write"
    },
    {
      api: "initializeFirestore().collection().doc().update",
      kind: "db-write"
    },
    {
      api: "initializeFirestore().collection().doc().create",
      kind: "db-write"
    },
    {
      api: "initializeFirestore().doc().set",
      kind: "db-write"
    },
    {
      api: "initializeFirestore().doc().update",
      kind: "db-write"
    },
    {
      api: "initializeFirestore().doc().create",
      kind: "db-write"
    },
    {
      api: "initializeFirestore().collection().doc().delete",
      kind: "db-delete"
    },
    {
      api: "initializeFirestore().doc().delete",
      kind: "db-delete"
    },
    {
      api: "initializeFirestore().recursiveDelete",
      kind: "db-delete"
    },
    {
      api: "initializeFirestore().batch().set",
      kind: "db-write"
    },
    {
      api: "initializeFirestore().batch().update",
      kind: "db-write"
    },
    {
      api: "initializeFirestore().batch().create",
      kind: "db-write"
    },
    {
      api: "initializeFirestore().batch().delete",
      kind: "db-delete"
    },
    {
      api: "initializeFirestore().bulkWriter().set",
      kind: "db-write"
    },
    {
      api: "initializeFirestore().bulkWriter().update",
      kind: "db-write"
    },
    {
      api: "initializeFirestore().bulkWriter().create",
      kind: "db-write"
    },
    {
      api: "initializeFirestore().bulkWriter().delete",
      kind: "db-delete"
    },
    {
      api: "initializeFirestore().collection().doc().get",
      kind: "db-read"
    },
    {
      api: "initializeFirestore().doc().get",
      kind: "db-read"
    },
    {
      api: "initializeFirestore().collection().get",
      kind: "db-read"
    },
    {
      api: "getAuth().createUser",
      kind: "admin"
    },
    {
      api: "getAuth().updateUser",
      kind: "admin"
    },
    {
      api: "getAuth().deleteUser",
      kind: "admin"
    },
    {
      api: "getAuth().deleteUsers",
      kind: "admin"
    },
    {
      api: "getAuth().importUsers",
      kind: "admin"
    },
    {
      api: "getAuth().setCustomUserClaims",
      kind: "admin"
    },
    {
      api: "getAuth().revokeRefreshTokens",
      kind: "admin"
    }
  ],
  inert: [
    "initializeApp",
    "cert",
    "applicationDefault",
    "refreshToken",
    "getApp",
    "getApps",
    "getAuth",
    "getFirestore",
    "initializeFirestore",
    "getFirestore().collection",
    "getFirestore().collection().doc",
    "getFirestore().doc",
    "getFirestore().batch",
    "getFirestore().bulkWriter",
    "initializeFirestore().collection",
    "initializeFirestore().collection().doc",
    "initializeFirestore().doc",
    "initializeFirestore().batch",
    "initializeFirestore().bulkWriter"
  ]
};

/**
 * firebase-admin. `getAuth().verifyIdToken(token)` and `verifySessionCookie(cookie)` reject when the token is not
 * valid. Firestore documents are written with `set`, `update`, `create`, `add` and removed with `delete`.
 */
export function firebaseAdmin() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default firebaseAdmin;
