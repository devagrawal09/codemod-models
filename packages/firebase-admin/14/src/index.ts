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
      api: "auth().verifyIdToken",
      as: "check",
      proves: "authentication"
    },
    {
      api: "auth().verifySessionCookie",
      as: "check",
      proves: "authentication"
    },
    {
      api: "getAuth().verifyIdToken",
      as: "check",
      proves: "authentication"
    },
    {
      api: "getAuth().verifySessionCookie",
      as: "check",
      proves: "authentication"
    }
  ],
  actions: [
    {
      api: "firestore().collection().add",
      kind: "db-write"
    },
    {
      api: "firestore().collection().doc().set",
      kind: "db-write"
    },
    {
      api: "firestore().collection().doc().update",
      kind: "db-write"
    },
    {
      api: "firestore().collection().doc().create",
      kind: "db-write"
    },
    {
      api: "firestore().doc().set",
      kind: "db-write"
    },
    {
      api: "firestore().doc().update",
      kind: "db-write"
    },
    {
      api: "firestore().doc().create",
      kind: "db-write"
    },
    {
      api: "firestore().collection().doc().delete",
      kind: "db-delete"
    },
    {
      api: "firestore().doc().delete",
      kind: "db-delete"
    },
    {
      api: "firestore().recursiveDelete",
      kind: "db-delete"
    },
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
      api: "auth().createUser",
      kind: "admin"
    },
    {
      api: "auth().updateUser",
      kind: "admin"
    },
    {
      api: "auth().deleteUser",
      kind: "admin"
    },
    {
      api: "auth().deleteUsers",
      kind: "admin"
    },
    {
      api: "auth().setCustomUserClaims",
      kind: "admin"
    },
    {
      api: "auth().revokeRefreshTokens",
      kind: "admin"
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
    "credential.cert",
    "cert",
    "applicationDefault",
    "getAuth",
    "getFirestore",
    "auth",
    "firestore",
    "apps"
  ]
};

/**
 * firebase-admin. `getAuth().verifyIdToken(token)` and `verifySessionCookie(cookie)` throw when the token is not
 * valid. Firestore documents are written with `set`, `update`, `create`, `add` and removed with `delete`.
 */
export function firebaseAdmin() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default firebaseAdmin;
