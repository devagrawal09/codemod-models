import type { LibrarySecurity, SensitiveAction } from "@codemod-models/security-facts-1";

const CLIENTS = ["drizzle()"];
const each = (methods: string[], kind: SensitiveAction["kind"]): SensitiveAction[] => CLIENTS.flatMap((client) => methods.map((method) => ({ api: `${client}.${method}`, kind })));

const SECURITY: LibrarySecurity = {
  library: { name: "drizzle-orm", ecosystem: "npm", modules: ["drizzle-orm"], modeledFor: "0.x" },
  types: { "drizzle()": ["NodePgDatabase", "PostgresJsDatabase", "NeonHttpDatabase", "NeonDatabase", "MySql2Database", "BetterSQLite3Database", "LibSQLDatabase", "PgDatabase", "MySqlDatabase", "BaseSQLiteDatabase", "PgTransaction", "MySqlTransaction", "SQLiteTransaction"] },
  callbacks: { "drizzle().transaction": { param: 0, is: "drizzle()" } },
  sinks: [
    { api: "sql.raw", kind: "sql", variant: "raw", args: [0], note: "the text becomes part of the statement as it is" },
    { api: "sql.identifier", kind: "sql", variant: "identifier", args: [0] },
    { api: "drizzle().execute", kind: "sql", args: [0], note: "a string is run as SQL; a value from the `sql` tag is already bound" },
    { api: "drizzle().run", kind: "sql", args: [0] },
    { api: "drizzle().all", kind: "sql", args: [0] },
    { api: "drizzle().get", kind: "sql", args: [0] },
    { api: "drizzle().values", kind: "sql", args: [0] },
  ],
  sanitizers: [
    { api: "sql", for: ["sql"], note: "values in the tagged template are bound parameters" },
    { api: "sql.placeholder", for: ["sql"] },
    { api: "sql.join", for: ["sql"] },
    { api: "sql.param", for: ["sql"] },
    { api: "placeholder", for: ["sql"] },
    { api: "param", for: ["sql"] },
  ],
  actions: [
    ...each(["insert", "update"], "db-write"),
    ...each(["delete"], "db-delete"),
    ...each(["select", "selectDistinct", "selectDistinctOn", "query.*.findMany", "query.*.findFirst", "$count"], "db-read"),
    ...each(["execute", "run", "all", "get", "values"], "db-raw").map((action) => ({ ...action, statement: 0 })),
  ],
  inert: ["drizzle", "drizzle().transaction", "eq", "ne", "and", "or", "not", "inArray", "notInArray", "isNull", "isNotNull", "gt", "gte", "lt", "lte", "like", "ilike", "between", "asc", "desc", "count", "sum", "avg", "min", "max", "relations", "defineRelations"],
};

/** Drizzle ORM as the security models see it: the `sql` tag binds its values, `sql.raw` does not, and the client's builders write and delete. */
export function security(): LibrarySecurity[] {
  return [SECURITY];
}
