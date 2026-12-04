import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "mongodb",
    ecosystem: "npm",
    modules: [
      "mongodb"
    ],
    modeledFor: "6.x"
  },
  types: {
    "MongoClient()": [
      "MongoClient"
    ],
    "MongoClient().db()": [
      "Db"
    ],
    "MongoClient().db().collection()": [
      "Collection"
    ]
  },
  actions: [
    {
      api: "MongoClient().db().collection().insertOne",
      kind: "db-write"
    },
    {
      api: "MongoClient().db().collection().insertMany",
      kind: "db-write"
    },
    {
      api: "MongoClient().db().collection().updateOne",
      kind: "db-write"
    },
    {
      api: "MongoClient().db().collection().updateMany",
      kind: "db-write"
    },
    {
      api: "MongoClient().db().collection().replaceOne",
      kind: "db-write"
    },
    {
      api: "MongoClient().db().collection().findOneAndUpdate",
      kind: "db-write"
    },
    {
      api: "MongoClient().db().collection().findOneAndReplace",
      kind: "db-write"
    },
    {
      api: "MongoClient().db().collection().bulkWrite",
      kind: "db-write"
    },
    {
      api: "MongoClient().db().collection().createIndex",
      kind: "db-write"
    },
    {
      api: "MongoClient().db().collection().deleteOne",
      kind: "db-delete"
    },
    {
      api: "MongoClient().db().collection().deleteMany",
      kind: "db-delete"
    },
    {
      api: "MongoClient().db().collection().findOneAndDelete",
      kind: "db-delete"
    },
    {
      api: "MongoClient().db().collection().drop",
      kind: "db-delete"
    },
    {
      api: "MongoClient().db().collection().dropIndex",
      kind: "db-delete"
    },
    {
      api: "MongoClient().db().collection().dropIndexes",
      kind: "db-delete"
    },
    {
      api: "MongoClient().db().collection().find",
      kind: "db-read"
    },
    {
      api: "MongoClient().db().collection().findOne",
      kind: "db-read"
    },
    {
      api: "MongoClient().db().collection().aggregate",
      kind: "db-read"
    },
    {
      api: "MongoClient().db().collection().countDocuments",
      kind: "db-read"
    },
    {
      api: "MongoClient().db().collection().distinct",
      kind: "db-read"
    },
    {
      api: "MongoClient.connect().db().collection().insertOne",
      kind: "db-write"
    },
    {
      api: "MongoClient.connect().db().collection().insertMany",
      kind: "db-write"
    },
    {
      api: "MongoClient.connect().db().collection().updateOne",
      kind: "db-write"
    },
    {
      api: "MongoClient.connect().db().collection().updateMany",
      kind: "db-write"
    },
    {
      api: "MongoClient.connect().db().collection().replaceOne",
      kind: "db-write"
    },
    {
      api: "MongoClient.connect().db().collection().findOneAndUpdate",
      kind: "db-write"
    },
    {
      api: "MongoClient.connect().db().collection().findOneAndReplace",
      kind: "db-write"
    },
    {
      api: "MongoClient.connect().db().collection().bulkWrite",
      kind: "db-write"
    },
    {
      api: "MongoClient.connect().db().collection().createIndex",
      kind: "db-write"
    },
    {
      api: "MongoClient.connect().db().collection().deleteOne",
      kind: "db-delete"
    },
    {
      api: "MongoClient.connect().db().collection().deleteMany",
      kind: "db-delete"
    },
    {
      api: "MongoClient.connect().db().collection().findOneAndDelete",
      kind: "db-delete"
    },
    {
      api: "MongoClient.connect().db().collection().drop",
      kind: "db-delete"
    },
    {
      api: "MongoClient.connect().db().collection().dropIndex",
      kind: "db-delete"
    },
    {
      api: "MongoClient.connect().db().collection().dropIndexes",
      kind: "db-delete"
    },
    {
      api: "MongoClient.connect().db().collection().find",
      kind: "db-read"
    },
    {
      api: "MongoClient.connect().db().collection().findOne",
      kind: "db-read"
    },
    {
      api: "MongoClient.connect().db().collection().aggregate",
      kind: "db-read"
    },
    {
      api: "MongoClient.connect().db().collection().countDocuments",
      kind: "db-read"
    },
    {
      api: "MongoClient.connect().db().collection().distinct",
      kind: "db-read"
    },
    {
      api: "MongoClient().db().dropDatabase",
      kind: "db-delete"
    },
    {
      api: "MongoClient().db().dropCollection",
      kind: "db-delete"
    },
    {
      api: "MongoClient().db().command",
      kind: "db-raw"
    }
  ],
  sinks: [
    {
      api: "MongoClient().db().collection().find",
      kind: "nosql",
      args: [
        0
      ]
    },
    {
      api: "MongoClient().db().collection().findOne",
      kind: "nosql",
      args: [
        0
      ]
    },
    {
      api: "MongoClient().db().collection().aggregate",
      kind: "nosql",
      args: [
        0
      ]
    },
    {
      api: "MongoClient().db().collection().countDocuments",
      kind: "nosql",
      args: [
        0
      ]
    },
    {
      api: "MongoClient().db().collection().updateOne",
      kind: "nosql",
      args: [
        0
      ]
    },
    {
      api: "MongoClient().db().collection().updateMany",
      kind: "nosql",
      args: [
        0
      ]
    },
    {
      api: "MongoClient().db().collection().replaceOne",
      kind: "nosql",
      args: [
        0
      ]
    },
    {
      api: "MongoClient().db().collection().findOneAndUpdate",
      kind: "nosql",
      args: [
        0
      ]
    },
    {
      api: "MongoClient().db().collection().findOneAndReplace",
      kind: "nosql",
      args: [
        0
      ]
    },
    {
      api: "MongoClient().db().collection().deleteOne",
      kind: "nosql",
      args: [
        0
      ]
    },
    {
      api: "MongoClient().db().collection().deleteMany",
      kind: "nosql",
      args: [
        0
      ]
    },
    {
      api: "MongoClient().db().collection().findOneAndDelete",
      kind: "nosql",
      args: [
        0
      ]
    },
    {
      api: "MongoClient().db().collection().distinct",
      kind: "nosql",
      args: [
        1
      ],
      note: "the first argument is a field name; the second is the filter"
    },
    {
      api: "MongoClient.connect().db().collection().find",
      kind: "nosql",
      args: [
        0
      ]
    },
    {
      api: "MongoClient.connect().db().collection().findOne",
      kind: "nosql",
      args: [
        0
      ]
    },
    {
      api: "MongoClient.connect().db().collection().aggregate",
      kind: "nosql",
      args: [
        0
      ]
    },
    {
      api: "MongoClient.connect().db().collection().countDocuments",
      kind: "nosql",
      args: [
        0
      ]
    },
    {
      api: "MongoClient.connect().db().collection().updateOne",
      kind: "nosql",
      args: [
        0
      ]
    },
    {
      api: "MongoClient.connect().db().collection().updateMany",
      kind: "nosql",
      args: [
        0
      ]
    },
    {
      api: "MongoClient.connect().db().collection().replaceOne",
      kind: "nosql",
      args: [
        0
      ]
    },
    {
      api: "MongoClient.connect().db().collection().findOneAndUpdate",
      kind: "nosql",
      args: [
        0
      ]
    },
    {
      api: "MongoClient.connect().db().collection().findOneAndReplace",
      kind: "nosql",
      args: [
        0
      ]
    },
    {
      api: "MongoClient.connect().db().collection().deleteOne",
      kind: "nosql",
      args: [
        0
      ]
    },
    {
      api: "MongoClient.connect().db().collection().deleteMany",
      kind: "nosql",
      args: [
        0
      ]
    },
    {
      api: "MongoClient.connect().db().collection().findOneAndDelete",
      kind: "nosql",
      args: [
        0
      ]
    },
    {
      api: "MongoClient.connect().db().collection().distinct",
      kind: "nosql",
      args: [
        1
      ],
      note: "the first argument is a field name; the second is the filter"
    },
    {
      api: "MongoClient().db().command",
      kind: "nosql",
      args: [
        0
      ],
      note: "the command document runs as it is"
    }
  ],
  inert: [
    "MongoClient",
    "ObjectId",
    "MongoClient().connect",
    "MongoClient().close",
    "MongoClient().db",
    "MongoClient().db().collection",
    "MongoClient.connect",
    "MongoClient.connect().db",
    "MongoClient.connect().db().collection"
  ]
};

/**
 * The MongoDB Node.js driver 6. A collection comes from `new MongoClient(url).db(name).collection(name)`.
 * `insert*`, `update*`, `replaceOne` and `bulkWrite` write; `delete*`, `findOneAndDelete` and `drop` delete.
 * A filter built from request input can carry query operators (`$ne`, `$gt`, `$where`).
 */
export function mongodb() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default mongodb;
