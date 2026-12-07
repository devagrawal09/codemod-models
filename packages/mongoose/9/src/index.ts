import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "mongoose",
    ecosystem: "npm",
    modules: [
      "mongoose"
    ],
    modeledFor: "9.x"
  },
  types: {
    "model()": [
      "Model"
    ],
    "model()()": [
      "Document",
      "HydratedDocument"
    ],
    "createConnection()": [
      "Connection"
    ]
  },
  actions: [
    {
      api: "model().create",
      kind: "db-write"
    },
    {
      api: "model().insertMany",
      kind: "db-write"
    },
    {
      api: "model().insertOne",
      kind: "db-write"
    },
    {
      api: "model().bulkWrite",
      kind: "db-write"
    },
    {
      api: "model().bulkSave",
      kind: "db-write"
    },
    {
      api: "model().updateOne",
      kind: "db-write"
    },
    {
      api: "model().updateMany",
      kind: "db-write"
    },
    {
      api: "model().replaceOne",
      kind: "db-write"
    },
    {
      api: "model().findOneAndUpdate",
      kind: "db-write"
    },
    {
      api: "model().findByIdAndUpdate",
      kind: "db-write"
    },
    {
      api: "model().findOneAndReplace",
      kind: "db-write"
    },
    {
      api: "model().deleteOne",
      kind: "db-delete"
    },
    {
      api: "model().deleteMany",
      kind: "db-delete"
    },
    {
      api: "model().findOneAndDelete",
      kind: "db-delete"
    },
    {
      api: "model().findByIdAndDelete",
      kind: "db-delete"
    },
    {
      api: "model().find",
      kind: "db-read"
    },
    {
      api: "model().findOne",
      kind: "db-read"
    },
    {
      api: "model().findById",
      kind: "db-read"
    },
    {
      api: "model().countDocuments",
      kind: "db-read"
    },
    {
      api: "model().estimatedDocumentCount",
      kind: "db-read"
    },
    {
      api: "model().distinct",
      kind: "db-read"
    },
    {
      api: "model().exists",
      kind: "db-read"
    },
    {
      api: "model().aggregate",
      kind: "db-read"
    },
    {
      api: "model().findAndCount",
      kind: "db-read"
    },
    {
      api: "createConnection().model().create",
      kind: "db-write"
    },
    {
      api: "createConnection().model().insertMany",
      kind: "db-write"
    },
    {
      api: "createConnection().model().insertOne",
      kind: "db-write"
    },
    {
      api: "createConnection().model().bulkWrite",
      kind: "db-write"
    },
    {
      api: "createConnection().model().bulkSave",
      kind: "db-write"
    },
    {
      api: "createConnection().model().updateOne",
      kind: "db-write"
    },
    {
      api: "createConnection().model().updateMany",
      kind: "db-write"
    },
    {
      api: "createConnection().model().replaceOne",
      kind: "db-write"
    },
    {
      api: "createConnection().model().findOneAndUpdate",
      kind: "db-write"
    },
    {
      api: "createConnection().model().findByIdAndUpdate",
      kind: "db-write"
    },
    {
      api: "createConnection().model().findOneAndReplace",
      kind: "db-write"
    },
    {
      api: "createConnection().model().deleteOne",
      kind: "db-delete"
    },
    {
      api: "createConnection().model().deleteMany",
      kind: "db-delete"
    },
    {
      api: "createConnection().model().findOneAndDelete",
      kind: "db-delete"
    },
    {
      api: "createConnection().model().findByIdAndDelete",
      kind: "db-delete"
    },
    {
      api: "createConnection().model().find",
      kind: "db-read"
    },
    {
      api: "createConnection().model().findOne",
      kind: "db-read"
    },
    {
      api: "createConnection().model().findById",
      kind: "db-read"
    },
    {
      api: "createConnection().model().countDocuments",
      kind: "db-read"
    },
    {
      api: "createConnection().model().estimatedDocumentCount",
      kind: "db-read"
    },
    {
      api: "createConnection().model().distinct",
      kind: "db-read"
    },
    {
      api: "createConnection().model().exists",
      kind: "db-read"
    },
    {
      api: "createConnection().model().aggregate",
      kind: "db-read"
    },
    {
      api: "createConnection().model().findAndCount",
      kind: "db-read"
    },
    {
      api: "model()().save",
      kind: "db-write"
    },
    {
      api: "model()().updateOne",
      kind: "db-write"
    },
    {
      api: "model()().replaceOne",
      kind: "db-write"
    },
    {
      api: "model()().deleteOne",
      kind: "db-delete"
    },
    {
      api: "createConnection().model()().save",
      kind: "db-write"
    },
    {
      api: "createConnection().model()().updateOne",
      kind: "db-write"
    },
    {
      api: "createConnection().model()().replaceOne",
      kind: "db-write"
    },
    {
      api: "createConnection().model()().deleteOne",
      kind: "db-delete"
    }
  ],
  sinks: [
    {
      api: "model().find",
      kind: "nosql",
      args: [
        0
      ]
    },
    {
      api: "model().findOne",
      kind: "nosql",
      args: [
        0
      ]
    },
    {
      api: "model().countDocuments",
      kind: "nosql",
      args: [
        0
      ]
    },
    {
      api: "model().exists",
      kind: "nosql",
      args: [
        0
      ]
    },
    {
      api: "model().where",
      kind: "nosql",
      args: [
        0
      ]
    },
    {
      api: "model().updateOne",
      kind: "nosql",
      args: [
        0
      ]
    },
    {
      api: "model().updateMany",
      kind: "nosql",
      args: [
        0
      ]
    },
    {
      api: "model().replaceOne",
      kind: "nosql",
      args: [
        0
      ]
    },
    {
      api: "model().findOneAndUpdate",
      kind: "nosql",
      args: [
        0
      ]
    },
    {
      api: "model().findOneAndReplace",
      kind: "nosql",
      args: [
        0
      ]
    },
    {
      api: "model().deleteOne",
      kind: "nosql",
      args: [
        0
      ]
    },
    {
      api: "model().deleteMany",
      kind: "nosql",
      args: [
        0
      ]
    },
    {
      api: "model().findOneAndDelete",
      kind: "nosql",
      args: [
        0
      ]
    },
    {
      api: "model().aggregate",
      kind: "nosql",
      args: [
        0
      ]
    },
    {
      api: "model().distinct",
      kind: "nosql",
      args: [
        1
      ],
      note: "the first argument is a field name; the second is the filter"
    },
    {
      api: "model().$where",
      kind: "nosql",
      args: [
        0
      ],
      note: "a string or function the server runs as JavaScript"
    },
    {
      api: "createConnection().model().find",
      kind: "nosql",
      args: [
        0
      ]
    },
    {
      api: "createConnection().model().findOne",
      kind: "nosql",
      args: [
        0
      ]
    },
    {
      api: "createConnection().model().countDocuments",
      kind: "nosql",
      args: [
        0
      ]
    },
    {
      api: "createConnection().model().exists",
      kind: "nosql",
      args: [
        0
      ]
    },
    {
      api: "createConnection().model().where",
      kind: "nosql",
      args: [
        0
      ]
    },
    {
      api: "createConnection().model().updateOne",
      kind: "nosql",
      args: [
        0
      ]
    },
    {
      api: "createConnection().model().updateMany",
      kind: "nosql",
      args: [
        0
      ]
    },
    {
      api: "createConnection().model().replaceOne",
      kind: "nosql",
      args: [
        0
      ]
    },
    {
      api: "createConnection().model().findOneAndUpdate",
      kind: "nosql",
      args: [
        0
      ]
    },
    {
      api: "createConnection().model().findOneAndReplace",
      kind: "nosql",
      args: [
        0
      ]
    },
    {
      api: "createConnection().model().deleteOne",
      kind: "nosql",
      args: [
        0
      ]
    },
    {
      api: "createConnection().model().deleteMany",
      kind: "nosql",
      args: [
        0
      ]
    },
    {
      api: "createConnection().model().findOneAndDelete",
      kind: "nosql",
      args: [
        0
      ]
    },
    {
      api: "createConnection().model().aggregate",
      kind: "nosql",
      args: [
        0
      ]
    },
    {
      api: "createConnection().model().distinct",
      kind: "nosql",
      args: [
        1
      ],
      note: "the first argument is a field name; the second is the filter"
    },
    {
      api: "createConnection().model().$where",
      kind: "nosql",
      args: [
        0
      ],
      note: "a string or function the server runs as JavaScript"
    }
  ],
  sanitizers: [
    {
      api: "sanitizeFilter",
      for: [
        "nosql"
      ]
    }
  ],
  inert: [
    "Schema",
    "model",
    "connect",
    "createConnection",
    "trusted",
    "isValidObjectId",
    "Types.ObjectId"
  ]
};

/**
 * Mongoose 9. A model comes from `mongoose.model(name, schema)` or `connection.model(...)`; a document from
 * `new Model(data)`. `create`, `insertMany`, `save`, `updateOne`, `findByIdAndUpdate` write; `deleteOne`,
 * `findByIdAndDelete` delete. A filter built from request input can carry query operators; `sanitizeFilter`
 * wraps them in `$eq`.
 */
export function mongoose() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default mongoose;
