import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "firebase-admin",
    ecosystem: "npm",
    modules: [
      "firebase-admin"
    ],
    modeledFor: "13.x"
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
    },
    {
      api: "auth().verifyIdToken",
      as: "check",
      proves: "authentication",
      note: "the promise rejects when the token is not valid"
    },
    {
      api: "auth().verifySessionCookie",
      as: "check",
      proves: "authentication",
      note: "the promise rejects when the token is not valid"
    },
    {
      api: "initializeApp().auth().verifyIdToken",
      as: "check",
      proves: "authentication",
      note: "the promise rejects when the token is not valid"
    },
    {
      api: "initializeApp().auth().verifySessionCookie",
      as: "check",
      proves: "authentication",
      note: "the promise rejects when the token is not valid"
    },
    {
      api: "app().auth().verifyIdToken",
      as: "check",
      proves: "authentication",
      note: "the promise rejects when the token is not valid"
    },
    {
      api: "app().auth().verifySessionCookie",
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
      api: "firestore().batch().set",
      kind: "db-write"
    },
    {
      api: "firestore().batch().update",
      kind: "db-write"
    },
    {
      api: "firestore().batch().create",
      kind: "db-write"
    },
    {
      api: "firestore().batch().delete",
      kind: "db-delete"
    },
    {
      api: "firestore().bulkWriter().set",
      kind: "db-write"
    },
    {
      api: "firestore().bulkWriter().update",
      kind: "db-write"
    },
    {
      api: "firestore().bulkWriter().create",
      kind: "db-write"
    },
    {
      api: "firestore().bulkWriter().delete",
      kind: "db-delete"
    },
    {
      api: "firestore().collection().doc().get",
      kind: "db-read"
    },
    {
      api: "firestore().doc().get",
      kind: "db-read"
    },
    {
      api: "firestore().collection().get",
      kind: "db-read"
    },
    {
      api: "initializeApp().firestore().collection().add",
      kind: "db-write"
    },
    {
      api: "initializeApp().firestore().collection().doc().set",
      kind: "db-write"
    },
    {
      api: "initializeApp().firestore().collection().doc().update",
      kind: "db-write"
    },
    {
      api: "initializeApp().firestore().collection().doc().create",
      kind: "db-write"
    },
    {
      api: "initializeApp().firestore().doc().set",
      kind: "db-write"
    },
    {
      api: "initializeApp().firestore().doc().update",
      kind: "db-write"
    },
    {
      api: "initializeApp().firestore().doc().create",
      kind: "db-write"
    },
    {
      api: "initializeApp().firestore().collection().doc().delete",
      kind: "db-delete"
    },
    {
      api: "initializeApp().firestore().doc().delete",
      kind: "db-delete"
    },
    {
      api: "initializeApp().firestore().recursiveDelete",
      kind: "db-delete"
    },
    {
      api: "initializeApp().firestore().batch().set",
      kind: "db-write"
    },
    {
      api: "initializeApp().firestore().batch().update",
      kind: "db-write"
    },
    {
      api: "initializeApp().firestore().batch().create",
      kind: "db-write"
    },
    {
      api: "initializeApp().firestore().batch().delete",
      kind: "db-delete"
    },
    {
      api: "initializeApp().firestore().bulkWriter().set",
      kind: "db-write"
    },
    {
      api: "initializeApp().firestore().bulkWriter().update",
      kind: "db-write"
    },
    {
      api: "initializeApp().firestore().bulkWriter().create",
      kind: "db-write"
    },
    {
      api: "initializeApp().firestore().bulkWriter().delete",
      kind: "db-delete"
    },
    {
      api: "initializeApp().firestore().collection().doc().get",
      kind: "db-read"
    },
    {
      api: "initializeApp().firestore().doc().get",
      kind: "db-read"
    },
    {
      api: "initializeApp().firestore().collection().get",
      kind: "db-read"
    },
    {
      api: "app().firestore().collection().add",
      kind: "db-write"
    },
    {
      api: "app().firestore().collection().doc().set",
      kind: "db-write"
    },
    {
      api: "app().firestore().collection().doc().update",
      kind: "db-write"
    },
    {
      api: "app().firestore().collection().doc().create",
      kind: "db-write"
    },
    {
      api: "app().firestore().doc().set",
      kind: "db-write"
    },
    {
      api: "app().firestore().doc().update",
      kind: "db-write"
    },
    {
      api: "app().firestore().doc().create",
      kind: "db-write"
    },
    {
      api: "app().firestore().collection().doc().delete",
      kind: "db-delete"
    },
    {
      api: "app().firestore().doc().delete",
      kind: "db-delete"
    },
    {
      api: "app().firestore().recursiveDelete",
      kind: "db-delete"
    },
    {
      api: "app().firestore().batch().set",
      kind: "db-write"
    },
    {
      api: "app().firestore().batch().update",
      kind: "db-write"
    },
    {
      api: "app().firestore().batch().create",
      kind: "db-write"
    },
    {
      api: "app().firestore().batch().delete",
      kind: "db-delete"
    },
    {
      api: "app().firestore().bulkWriter().set",
      kind: "db-write"
    },
    {
      api: "app().firestore().bulkWriter().update",
      kind: "db-write"
    },
    {
      api: "app().firestore().bulkWriter().create",
      kind: "db-write"
    },
    {
      api: "app().firestore().bulkWriter().delete",
      kind: "db-delete"
    },
    {
      api: "app().firestore().collection().doc().get",
      kind: "db-read"
    },
    {
      api: "app().firestore().doc().get",
      kind: "db-read"
    },
    {
      api: "app().firestore().collection().get",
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
      api: "auth().importUsers",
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
      api: "initializeApp().auth().createUser",
      kind: "admin"
    },
    {
      api: "initializeApp().auth().updateUser",
      kind: "admin"
    },
    {
      api: "initializeApp().auth().deleteUser",
      kind: "admin"
    },
    {
      api: "initializeApp().auth().deleteUsers",
      kind: "admin"
    },
    {
      api: "initializeApp().auth().importUsers",
      kind: "admin"
    },
    {
      api: "initializeApp().auth().setCustomUserClaims",
      kind: "admin"
    },
    {
      api: "initializeApp().auth().revokeRefreshTokens",
      kind: "admin"
    },
    {
      api: "app().auth().createUser",
      kind: "admin"
    },
    {
      api: "app().auth().updateUser",
      kind: "admin"
    },
    {
      api: "app().auth().deleteUser",
      kind: "admin"
    },
    {
      api: "app().auth().deleteUsers",
      kind: "admin"
    },
    {
      api: "app().auth().importUsers",
      kind: "admin"
    },
    {
      api: "app().auth().setCustomUserClaims",
      kind: "admin"
    },
    {
      api: "app().auth().revokeRefreshTokens",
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
    "initializeFirestore().bulkWriter",
    "firestore().collection",
    "firestore().collection().doc",
    "firestore().doc",
    "firestore().batch",
    "firestore().bulkWriter",
    "initializeApp().firestore().collection",
    "initializeApp().firestore().collection().doc",
    "initializeApp().firestore().doc",
    "initializeApp().firestore().batch",
    "initializeApp().firestore().bulkWriter",
    "app().firestore().collection",
    "app().firestore().collection().doc",
    "app().firestore().doc",
    "app().firestore().batch",
    "app().firestore().bulkWriter",
    "auth",
    "firestore",
    "app",
    "credential.cert",
    "credential.applicationDefault",
    "credential.refreshToken",
    "initializeApp().auth",
    "initializeApp().firestore",
    "app().auth",
    "app().firestore"
  ]
};

/**
 * firebase-admin 13. `getAuth().verifyIdToken(token)` and `verifySessionCookie(cookie)` (also `admin.auth()`,
 * `admin.initializeApp().auth()` and `admin.app().auth()`) reject when the token is not valid. Firestore documents
 * (from `getFirestore()` or `admin.firestore()`) are written with `set`, `update`, `create`, `add` and removed with `delete`.
 */
export function firebaseAdmin() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default firebaseAdmin;
