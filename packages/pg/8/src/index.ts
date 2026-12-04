import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const QUERY = ["Pool().query", "Client().query", "Pool().connect().query", "default.Pool().query", "default.Client().query"];

const SECURITY: LibrarySecurity = {
  library: { name: "pg", ecosystem: "npm", modules: ["pg"], modeledFor: "8.x" },
  types: { "Pool()": ["Pool"], "Client()": ["Client", "ClientBase"], "Pool().connect()": ["PoolClient"] },
  sinks: QUERY.map((api) => ({ api, kind: "sql" as const, args: [0, { arg: 0, option: "text" }], note: "the first argument, or `text` of a query config, runs as SQL; `values` are bound" })),
  sanitizers: [
    { api: "escapeLiteral", for: ["sql"] },
    { api: "escapeIdentifier", for: ["sql"] },
    { api: "Client().escapeLiteral", for: ["sql"] },
    { api: "Client().escapeIdentifier", for: ["sql"] },
    { api: "Pool().connect().escapeLiteral", for: ["sql"] },
    { api: "Pool().connect().escapeIdentifier", for: ["sql"] },
  ],
  actions: QUERY.map((api) => ({ api, kind: "db-raw" as const, statement: 0 })),
  inert: ["Pool", "Client", "Pool().connect", "Client().connect", "Pool().end", "Client().end", "Pool().on", "Client().on", "Pool().connect().release", "types.setTypeParser"],
};

/**
 * node-postgres 8. `security()` says which calls run SQL text and which arguments are bound:
 *
 * ```ts
 * pool.query("select * from t where id = $1", [id]); // text runs, values are bound
 * ```
 */
export function pg() {
  return {
    /** The library's sinks, sanitizers and sensitive actions. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default pg;
