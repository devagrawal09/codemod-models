import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "@google-cloud/firestore",
    ecosystem: "npm",
    modules: [
      "@google-cloud/firestore"
    ],
    modeledFor: "7.x"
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
    ],
    "Firestore().batch()": [
      "WriteBatch"
    ],
    "Firestore().bulkWriter()": [
      "BulkWriter"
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
      api: "Firestore().batch().set",
      kind: "db-write"
    },
    {
      api: "Firestore().batch().update",
      kind: "db-write"
    },
    {
      api: "Firestore().batch().create",
      kind: "db-write"
    },
    {
      api: "Firestore().batch().delete",
      kind: "db-delete"
    },
    {
      api: "Firestore().bulkWriter().set",
      kind: "db-write"
    },
    {
      api: "Firestore().bulkWriter().update",
      kind: "db-write"
    },
    {
      api: "Firestore().bulkWriter().create",
      kind: "db-write"
    },
    {
      api: "Firestore().bulkWriter().delete",
      kind: "db-delete"
    },
    {
      api: "Firestore().collection().doc().get",
      kind: "db-read"
    },
    {
      api: "Firestore().doc().get",
      kind: "db-read"
    },
    {
      api: "Firestore().collection().get",
      kind: "db-read"
    },
    {
      api: "default().collection().add",
      kind: "db-write"
    },
    {
      api: "default().collection().doc().set",
      kind: "db-write"
    },
    {
      api: "default().collection().doc().update",
      kind: "db-write"
    },
    {
      api: "default().collection().doc().create",
      kind: "db-write"
    },
    {
      api: "default().doc().set",
      kind: "db-write"
    },
    {
      api: "default().doc().update",
      kind: "db-write"
    },
    {
      api: "default().doc().create",
      kind: "db-write"
    },
    {
      api: "default().collection().doc().delete",
      kind: "db-delete"
    },
    {
      api: "default().doc().delete",
      kind: "db-delete"
    },
    {
      api: "default().recursiveDelete",
      kind: "db-delete"
    },
    {
      api: "default().batch().set",
      kind: "db-write"
    },
    {
      api: "default().batch().update",
      kind: "db-write"
    },
    {
      api: "default().batch().create",
      kind: "db-write"
    },
    {
      api: "default().batch().delete",
      kind: "db-delete"
    },
    {
      api: "default().bulkWriter().set",
      kind: "db-write"
    },
    {
      api: "default().bulkWriter().update",
      kind: "db-write"
    },
    {
      api: "default().bulkWriter().create",
      kind: "db-write"
    },
    {
      api: "default().bulkWriter().delete",
      kind: "db-delete"
    },
    {
      api: "default().collection().doc().get",
      kind: "db-read"
    },
    {
      api: "default().doc().get",
      kind: "db-read"
    },
    {
      api: "default().collection().get",
      kind: "db-read"
    }
  ],
  inert: [
    "Firestore",
    "default",
    "Firestore().collection",
    "Firestore().collection().doc",
    "Firestore().doc",
    "Firestore().batch",
    "Firestore().bulkWriter",
    "default().collection",
    "default().collection().doc",
    "default().doc",
    "default().batch",
    "default().bulkWriter",
    "FieldValue.serverTimestamp"
  ]
};

/**
 * @google-cloud/firestore 7. Documents are written with `add`, `set`, `update`, `create` and removed with `delete`,
 * on a reference from `new Firestore().collection(path).doc(id)` or `.doc(path)`, and on a `batch()` or `bulkWriter()`.
 * The module itself is also the constructor (`new (require('@google-cloud/firestore'))()`).
 */
export function googleCloudFirestore() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default googleCloudFirestore;
