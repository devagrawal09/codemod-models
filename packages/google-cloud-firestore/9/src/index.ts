import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "@google-cloud/firestore",
    ecosystem: "npm",
    modules: [
      "@google-cloud/firestore"
    ],
    modeledFor: "9.x"
  },
  types: {
    "Firestore()": [
      "Firestore"
    ],
    "Firestore().collection()": [
      "CollectionReference"
    ],
    "Firestore().doc()": [
      "DocumentReference"
    ]
  },
  actions: [
    {
      api: "Firestore().collection().add",
      kind: "db-write"
    },
    {
      api: "Firestore().collection().doc().set",
      kind: "db-write"
    },
    {
      api: "Firestore().collection().doc().update",
      kind: "db-write"
    },
    {
      api: "Firestore().collection().doc().create",
      kind: "db-write"
    },
    {
      api: "Firestore().doc().set",
      kind: "db-write"
    },
    {
      api: "Firestore().doc().update",
      kind: "db-write"
    },
    {
      api: "Firestore().doc().create",
      kind: "db-write"
    },
    {
      api: "Firestore().collection().doc().delete",
      kind: "db-delete"
    },
    {
      api: "Firestore().doc().delete",
      kind: "db-delete"
    },
    {
      api: "Firestore().recursiveDelete",
      kind: "db-delete"
    },
    {
      api: "Firestore().collection().doc().get",
      kind: "db-read"
    },
    {
      api: "Firestore().collection().get",
      kind: "db-read"
    }
  ],
  inert: [
    "Firestore",
    "Firestore().collection",
    "Firestore().doc",
    "Firestore().batch",
    "FieldValue.serverTimestamp"
  ]
};

/**
 * @google-cloud/firestore. Documents are written with `add`, `set`, `update`, `create` and removed with `delete`,
 * on a reference from `new Firestore().collection(path).doc(id)` or `.doc(path)`.
 */
export function googleCloudFirestore() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default googleCloudFirestore;
