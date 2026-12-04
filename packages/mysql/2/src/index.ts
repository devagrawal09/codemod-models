import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "mysql",
    ecosystem: "npm",
    modules: [
      "mysql"
    ],
    modeledFor: "2.x"
  },
  types: {
    "createConnection()": [
      "Connection"
    ],
    "createPool()": [
      "Pool"
    ],
    "createPool().getConnection()": [
      "PoolConnection"
    ],
    "createPoolCluster()": [
      "PoolCluster"
    ]
  },
  sinks: [
    {
      api: "createConnection().query",
      kind: "sql",
      args: [
        0,
        {
          arg: 0,
          option: "sql"
        }
      ]
    },
    {
      api: "createPool().query",
      kind: "sql",
      args: [
        0,
        {
          arg: 0,
          option: "sql"
        }
      ]
    },
    {
      api: "createPool().getConnection().query",
      kind: "sql",
      args: [
        0,
        {
          arg: 0,
          option: "sql"
        }
      ]
    },
    {
      api: "createPoolCluster().of().query",
      kind: "sql",
      args: [
        0,
        {
          arg: 0,
          option: "sql"
        }
      ]
    },
    {
      api: "createPoolCluster().getConnection().query",
      kind: "sql",
      args: [
        0,
        {
          arg: 0,
          option: "sql"
        }
      ]
    },
    {
      api: "createQuery",
      kind: "sql",
      args: [
        0,
        {
          arg: 0,
          option: "sql"
        }
      ]
    },
    {
      api: "raw",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw",
      note: "the text is put into the statement without escaping"
    }
  ],
  sanitizers: [
    {
      api: "escape",
      for: [
        "sql"
      ]
    },
    {
      api: "escapeId",
      for: [
        "sql"
      ]
    },
    {
      api: "createConnection().escape",
      for: [
        "sql"
      ]
    },
    {
      api: "createConnection().escapeId",
      for: [
        "sql"
      ]
    },
    {
      api: "createPool().escape",
      for: [
        "sql"
      ]
    },
    {
      api: "createPool().escapeId",
      for: [
        "sql"
      ]
    },
    {
      api: "createPool().getConnection().escape",
      for: [
        "sql"
      ]
    },
    {
      api: "createPool().getConnection().escapeId",
      for: [
        "sql"
      ]
    }
  ],
  propagators: [
    {
      api: "format"
    },
    {
      api: "createConnection().format"
    },
    {
      api: "createPool().format"
    },
    {
      api: "createPool().getConnection().format"
    }
  ],
  actions: [
    {
      api: "createConnection().query",
      kind: "db-raw",
      statement: 0
    },
    {
      api: "createPool().query",
      kind: "db-raw",
      statement: 0
    },
    {
      api: "createPool().getConnection().query",
      kind: "db-raw",
      statement: 0
    },
    {
      api: "createPoolCluster().of().query",
      kind: "db-raw",
      statement: 0
    },
    {
      api: "createPoolCluster().getConnection().query",
      kind: "db-raw",
      statement: 0
    }
  ],
  inert: [
    "createConnection",
    "createPool",
    "createPoolCluster",
    "createPool().getConnection",
    "createPoolCluster().of",
    "createPoolCluster().getConnection",
    "createConnection().connect",
    "createConnection().end",
    "createPool().end",
    "createPool().getConnection().release"
  ]
};

/**
 * mysql 2. `query(sql, values, callback)` runs `sql` on a connection, a pool or a pool-cluster namespace;
 * `values` replace `?` placeholders and are escaped. `escape`, `escapeId` and `format` escape values and identifiers;
 * `raw(text)` makes a value that skips escaping.
 *
 * ```js
 * connection.query("select * from t where id = ?", [id], done); // sql runs, id is escaped
 * ```
 */
export function mysql() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default mysql;
