import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "neo4j-driver",
    ecosystem: "npm",
    modules: [
      "neo4j-driver"
    ],
    modeledFor: "6.x"
  },
  types: {
    "driver()": [
      "Driver"
    ],
    "driver().session()": [
      "Session"
    ],
    "driver().session().beginTransaction()": [
      "Transaction",
      "ManagedTransaction"
    ]
  },
  callbacks: {
    "driver().session().executeRead": {
      param: 0,
      is: "driver().session().beginTransaction()"
    },
    "driver().session().executeWrite": {
      param: 0,
      is: "driver().session().beginTransaction()"
    }
  },
  sinks: [
    {
      api: "driver().executeQuery",
      kind: "nosql",
      variant: "raw",
      args: [
        0,
        {
          arg: 0,
          option: "text"
        }
      ],
      note: "Cypher text; parameters (the second argument, or `parameters` of a query object) are bound"
    },
    {
      api: "driver().session().run",
      kind: "nosql",
      variant: "raw",
      args: [
        0,
        {
          arg: 0,
          option: "text"
        }
      ],
      note: "Cypher text; parameters (the second argument, or `parameters` of a query object) are bound"
    },
    {
      api: "driver().rxSession().run",
      kind: "nosql",
      variant: "raw",
      args: [
        0,
        {
          arg: 0,
          option: "text"
        }
      ],
      note: "Cypher text; parameters (the second argument, or `parameters` of a query object) are bound"
    },
    {
      api: "driver().session().beginTransaction().run",
      kind: "nosql",
      variant: "raw",
      args: [
        0,
        {
          arg: 0,
          option: "text"
        }
      ],
      note: "Cypher text; parameters (the second argument, or `parameters` of a query object) are bound"
    }
  ],
  actions: [
    {
      api: "driver().executeQuery",
      kind: "db-raw",
      statement: 0
    },
    {
      api: "driver().session().run",
      kind: "db-raw",
      statement: 0
    },
    {
      api: "driver().rxSession().run",
      kind: "db-raw",
      statement: 0
    },
    {
      api: "driver().session().beginTransaction().run",
      kind: "db-raw",
      statement: 0
    }
  ],
  inert: [
    "driver",
    "auth.basic",
    "driver().session",
    "driver().close",
    "driver().session().close",
    "driver().session().executeRead",
    "driver().session().executeWrite",
    "driver().session().beginTransaction"
  ]
};

/**
 * neo4j-driver 6. `driver.executeQuery(text, parameters)`, `session.run(text, parameters)` and `tx.run(...)` run
 * `text` as Cypher; `parameters` are bound (`$name` in the text).
 *
 * ```js
 * await session.run("MATCH (p:Person {name: $name}) RETURN p", { name }); // name is bound
 * ```
 */
export function neo4jDriver() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default neo4jDriver;
