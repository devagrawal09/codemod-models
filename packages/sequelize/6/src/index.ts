import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "sequelize",
    ecosystem: "npm",
    modules: [
      "sequelize"
    ],
    modeledFor: "6.x"
  },
  types: {
    "Sequelize()": [
      "Sequelize"
    ],
    "Sequelize().define()": [
      "ModelStatic",
      "ModelCtor",
      "ModelDefined"
    ],
    "Sequelize().define().build()": [
      "Model"
    ],
    "Sequelize().getQueryInterface()": [
      "QueryInterface"
    ]
  },
  sinks: [
    {
      api: "Sequelize().query",
      kind: "sql",
      args: [
        0,
        {
          arg: 0,
          option: "query"
        }
      ],
      note: "`replacements` are escaped into the text and `bind` values are bound; the text itself runs as it is"
    },
    {
      api: "default().query",
      kind: "sql",
      args: [
        0,
        {
          arg: 0,
          option: "query"
        }
      ],
      note: "`replacements` are escaped into the text and `bind` values are bound; the text itself runs as it is"
    },
    {
      api: "literal",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw",
      note: "the text is put into the statement without escaping"
    },
    {
      api: "Sequelize.literal",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw",
      note: "the text is put into the statement without escaping"
    },
    {
      api: "Sequelize().literal",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw",
      note: "the text is put into the statement without escaping"
    },
    {
      api: "default().literal",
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
      api: "Sequelize().escape",
      for: [
        "sql"
      ]
    },
    {
      api: "default().escape",
      for: [
        "sql"
      ]
    }
  ],
  actions: [
    {
      api: "Sequelize().query",
      kind: "db-raw",
      statement: 0
    },
    {
      api: "default().query",
      kind: "db-raw",
      statement: 0
    },
    {
      api: "Sequelize().define().create",
      kind: "db-write"
    },
    {
      api: "Sequelize().define().bulkCreate",
      kind: "db-write"
    },
    {
      api: "Sequelize().define().update",
      kind: "db-write"
    },
    {
      api: "Sequelize().define().upsert",
      kind: "db-write"
    },
    {
      api: "Sequelize().define().findOrCreate",
      kind: "db-write"
    },
    {
      api: "Sequelize().define().findCreateFind",
      kind: "db-write"
    },
    {
      api: "Sequelize().define().increment",
      kind: "db-write"
    },
    {
      api: "Sequelize().define().decrement",
      kind: "db-write"
    },
    {
      api: "Sequelize().define().restore",
      kind: "db-write"
    },
    {
      api: "Sequelize().define().destroy",
      kind: "db-delete"
    },
    {
      api: "Sequelize().define().truncate",
      kind: "db-delete"
    },
    {
      api: "Sequelize().define().drop",
      kind: "db-delete"
    },
    {
      api: "Sequelize().define().findAll",
      kind: "db-read"
    },
    {
      api: "Sequelize().define().findOne",
      kind: "db-read"
    },
    {
      api: "Sequelize().define().findByPk",
      kind: "db-read"
    },
    {
      api: "Sequelize().define().findAndCountAll",
      kind: "db-read"
    },
    {
      api: "Sequelize().define().count",
      kind: "db-read"
    },
    {
      api: "Sequelize().define().max",
      kind: "db-read"
    },
    {
      api: "Sequelize().define().min",
      kind: "db-read"
    },
    {
      api: "Sequelize().define().sum",
      kind: "db-read"
    },
    {
      api: "Sequelize().define().aggregate",
      kind: "db-read"
    },
    {
      api: "Sequelize().model().create",
      kind: "db-write"
    },
    {
      api: "Sequelize().model().bulkCreate",
      kind: "db-write"
    },
    {
      api: "Sequelize().model().update",
      kind: "db-write"
    },
    {
      api: "Sequelize().model().upsert",
      kind: "db-write"
    },
    {
      api: "Sequelize().model().findOrCreate",
      kind: "db-write"
    },
    {
      api: "Sequelize().model().findCreateFind",
      kind: "db-write"
    },
    {
      api: "Sequelize().model().increment",
      kind: "db-write"
    },
    {
      api: "Sequelize().model().decrement",
      kind: "db-write"
    },
    {
      api: "Sequelize().model().restore",
      kind: "db-write"
    },
    {
      api: "Sequelize().model().destroy",
      kind: "db-delete"
    },
    {
      api: "Sequelize().model().truncate",
      kind: "db-delete"
    },
    {
      api: "Sequelize().model().drop",
      kind: "db-delete"
    },
    {
      api: "Sequelize().model().findAll",
      kind: "db-read"
    },
    {
      api: "Sequelize().model().findOne",
      kind: "db-read"
    },
    {
      api: "Sequelize().model().findByPk",
      kind: "db-read"
    },
    {
      api: "Sequelize().model().findAndCountAll",
      kind: "db-read"
    },
    {
      api: "Sequelize().model().count",
      kind: "db-read"
    },
    {
      api: "Sequelize().model().max",
      kind: "db-read"
    },
    {
      api: "Sequelize().model().min",
      kind: "db-read"
    },
    {
      api: "Sequelize().model().sum",
      kind: "db-read"
    },
    {
      api: "Sequelize().model().aggregate",
      kind: "db-read"
    },
    {
      api: "default().define().create",
      kind: "db-write"
    },
    {
      api: "default().define().bulkCreate",
      kind: "db-write"
    },
    {
      api: "default().define().update",
      kind: "db-write"
    },
    {
      api: "default().define().upsert",
      kind: "db-write"
    },
    {
      api: "default().define().findOrCreate",
      kind: "db-write"
    },
    {
      api: "default().define().findCreateFind",
      kind: "db-write"
    },
    {
      api: "default().define().increment",
      kind: "db-write"
    },
    {
      api: "default().define().decrement",
      kind: "db-write"
    },
    {
      api: "default().define().restore",
      kind: "db-write"
    },
    {
      api: "default().define().destroy",
      kind: "db-delete"
    },
    {
      api: "default().define().truncate",
      kind: "db-delete"
    },
    {
      api: "default().define().drop",
      kind: "db-delete"
    },
    {
      api: "default().define().findAll",
      kind: "db-read"
    },
    {
      api: "default().define().findOne",
      kind: "db-read"
    },
    {
      api: "default().define().findByPk",
      kind: "db-read"
    },
    {
      api: "default().define().findAndCountAll",
      kind: "db-read"
    },
    {
      api: "default().define().count",
      kind: "db-read"
    },
    {
      api: "default().define().max",
      kind: "db-read"
    },
    {
      api: "default().define().min",
      kind: "db-read"
    },
    {
      api: "default().define().sum",
      kind: "db-read"
    },
    {
      api: "default().define().aggregate",
      kind: "db-read"
    },
    {
      api: "default().model().create",
      kind: "db-write"
    },
    {
      api: "default().model().bulkCreate",
      kind: "db-write"
    },
    {
      api: "default().model().update",
      kind: "db-write"
    },
    {
      api: "default().model().upsert",
      kind: "db-write"
    },
    {
      api: "default().model().findOrCreate",
      kind: "db-write"
    },
    {
      api: "default().model().findCreateFind",
      kind: "db-write"
    },
    {
      api: "default().model().increment",
      kind: "db-write"
    },
    {
      api: "default().model().decrement",
      kind: "db-write"
    },
    {
      api: "default().model().restore",
      kind: "db-write"
    },
    {
      api: "default().model().destroy",
      kind: "db-delete"
    },
    {
      api: "default().model().truncate",
      kind: "db-delete"
    },
    {
      api: "default().model().drop",
      kind: "db-delete"
    },
    {
      api: "default().model().findAll",
      kind: "db-read"
    },
    {
      api: "default().model().findOne",
      kind: "db-read"
    },
    {
      api: "default().model().findByPk",
      kind: "db-read"
    },
    {
      api: "default().model().findAndCountAll",
      kind: "db-read"
    },
    {
      api: "default().model().count",
      kind: "db-read"
    },
    {
      api: "default().model().max",
      kind: "db-read"
    },
    {
      api: "default().model().min",
      kind: "db-read"
    },
    {
      api: "default().model().sum",
      kind: "db-read"
    },
    {
      api: "default().model().aggregate",
      kind: "db-read"
    },
    {
      api: "Sequelize().define().build().save",
      kind: "db-write"
    },
    {
      api: "Sequelize().define().build().update",
      kind: "db-write"
    },
    {
      api: "Sequelize().define().build().increment",
      kind: "db-write"
    },
    {
      api: "Sequelize().define().build().decrement",
      kind: "db-write"
    },
    {
      api: "Sequelize().define().build().restore",
      kind: "db-write"
    },
    {
      api: "Sequelize().define().build().destroy",
      kind: "db-delete"
    },
    {
      api: "default().define().build().save",
      kind: "db-write"
    },
    {
      api: "default().define().build().update",
      kind: "db-write"
    },
    {
      api: "default().define().build().increment",
      kind: "db-write"
    },
    {
      api: "default().define().build().decrement",
      kind: "db-write"
    },
    {
      api: "default().define().build().restore",
      kind: "db-write"
    },
    {
      api: "default().define().build().destroy",
      kind: "db-delete"
    },
    {
      api: "Sequelize().getQueryInterface().bulkInsert",
      kind: "db-write"
    },
    {
      api: "Sequelize().getQueryInterface().bulkUpdate",
      kind: "db-write"
    },
    {
      api: "Sequelize().getQueryInterface().insert",
      kind: "db-write"
    },
    {
      api: "Sequelize().getQueryInterface().upsert",
      kind: "db-write"
    },
    {
      api: "Sequelize().getQueryInterface().bulkDelete",
      kind: "db-delete"
    },
    {
      api: "Sequelize().getQueryInterface().delete",
      kind: "db-delete"
    },
    {
      api: "Sequelize().getQueryInterface().dropTable",
      kind: "db-delete"
    },
    {
      api: "default().getQueryInterface().bulkInsert",
      kind: "db-write"
    },
    {
      api: "default().getQueryInterface().bulkUpdate",
      kind: "db-write"
    },
    {
      api: "default().getQueryInterface().insert",
      kind: "db-write"
    },
    {
      api: "default().getQueryInterface().upsert",
      kind: "db-write"
    },
    {
      api: "default().getQueryInterface().bulkDelete",
      kind: "db-delete"
    },
    {
      api: "default().getQueryInterface().delete",
      kind: "db-delete"
    },
    {
      api: "default().getQueryInterface().dropTable",
      kind: "db-delete"
    }
  ],
  inert: [
    "Sequelize",
    "default",
    "Sequelize().define",
    "Sequelize().model",
    "Sequelize().define().build",
    "Sequelize().authenticate",
    "Sequelize().sync",
    "Sequelize().close",
    "Sequelize().transaction",
    "Sequelize().getQueryInterface",
    "default().define",
    "default().model",
    "default().define().build",
    "default().authenticate",
    "default().sync",
    "default().close",
    "default().transaction",
    "default().getQueryInterface",
    "Sequelize.col",
    "Sequelize.fn",
    "Sequelize.where",
    "col",
    "fn",
    "where",
    "Op"
  ]
};

/**
 * Sequelize 6. `sequelize.query(sql, options)` runs `sql`; `options.replacements` are escaped into it and
 * `options.bind` are bound parameters. `Sequelize.literal(text)` is put into a statement without escaping.
 *
 * ```js
 * await sequelize.query("select * from t where id = :id", { replacements: { id } }); // id is escaped
 * ```
 */
export function sequelize() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default sequelize;
