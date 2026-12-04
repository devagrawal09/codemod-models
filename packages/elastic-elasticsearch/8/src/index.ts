import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "@elastic/elasticsearch",
    ecosystem: "npm",
    modules: [
      "@elastic/elasticsearch"
    ],
    modeledFor: "8.x"
  },
  types: {
    "Client()": [
      "Client"
    ]
  },
  actions: [
    {
      api: "Client().index",
      kind: "db-write"
    },
    {
      api: "Client().create",
      kind: "db-write"
    },
    {
      api: "Client().update",
      kind: "db-write"
    },
    {
      api: "Client().bulk",
      kind: "db-write"
    },
    {
      api: "Client().updateByQuery",
      kind: "db-write"
    },
    {
      api: "Client().reindex",
      kind: "db-write"
    },
    {
      api: "Client().delete",
      kind: "db-delete"
    },
    {
      api: "Client().deleteByQuery",
      kind: "db-delete"
    },
    {
      api: "Client().indices.delete",
      kind: "db-delete"
    },
    {
      api: "Client().search",
      kind: "db-read"
    },
    {
      api: "Client().get",
      kind: "db-read"
    },
    {
      api: "Client().mget",
      kind: "db-read"
    },
    {
      api: "Client().msearch",
      kind: "db-read"
    },
    {
      api: "Client().count",
      kind: "db-read"
    },
    {
      api: "Client().sql.query",
      kind: "db-raw",
      statement: {
        arg: 0,
        option: "query"
      }
    },
    {
      api: "Client().esql.query",
      kind: "db-raw",
      statement: {
        arg: 0,
        option: "query"
      }
    }
  ],
  sinks: [
    {
      api: "Client().sql.query",
      kind: "sql",
      args: [
        {
          arg: 0,
          option: "query"
        },
        {
          arg: 0,
          option: [
            "body",
            "query"
          ]
        }
      ],
      note: "`params` (also `body.params`) are bound"
    },
    {
      api: "Client().esql.query",
      kind: "nosql",
      args: [
        {
          arg: 0,
          option: "query"
        },
        {
          arg: 0,
          option: [
            "body",
            "query"
          ]
        }
      ],
      note: "ES|QL; `params` (also `body.params`) are bound"
    }
  ],
  inert: [
    "Client",
    "Client().close",
    "Client().ping",
    "Client().info"
  ]
};

/**
 * @elastic/elasticsearch 8. `new Client(options)` has a method per API: `index`, `create`, `update`, `bulk` write documents;
 * `delete`, `deleteByQuery`, `indices.delete` remove them. `sql.query({ query, params })` and
 * `esql.query({ query, params })` run query text (also as the deprecated `{ body: { query, params } }`); `params` are bound.
 */
export function elasticElasticsearch() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default elasticElasticsearch;
