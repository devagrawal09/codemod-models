import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "typeorm",
    ecosystem: "npm",
    modules: [
      "typeorm"
    ],
    modeledFor: "1.x"
  },
  types: {
    "DataSource()": [
      "DataSource",
      "Connection"
    ],
    "DataSource().manager": [
      "EntityManager"
    ],
    "DataSource().getRepository()": [
      "Repository",
      "MongoRepository",
      "TreeRepository"
    ],
    "DataSource().createQueryRunner()": [
      "QueryRunner"
    ],
    "DataSource().createQueryBuilder()": [
      "SelectQueryBuilder",
      "UpdateQueryBuilder",
      "DeleteQueryBuilder",
      "SoftDeleteQueryBuilder",
      "InsertQueryBuilder"
    ]
  },
  callbacks: {
    "DataSource().transaction": {
      param: 0,
      is: "DataSource().manager"
    },
    "DataSource().manager.transaction": {
      param: 0,
      is: "DataSource().manager"
    }
  },
  sinks: [
    {
      api: "DataSource().query",
      kind: "sql",
      args: [
        0
      ]
    },
    {
      api: "DataSource().manager.query",
      kind: "sql",
      args: [
        0
      ]
    },
    {
      api: "DataSource().createQueryRunner().query",
      kind: "sql",
      args: [
        0
      ]
    },
    {
      api: "DataSource().getRepository().query",
      kind: "sql",
      args: [
        0
      ]
    },
    {
      api: "DataSource().manager.getRepository().query",
      kind: "sql",
      args: [
        0
      ]
    },
    {
      api: "DataSource().createQueryBuilder().where",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "DataSource().createQueryBuilder().andWhere",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "DataSource().createQueryBuilder().orWhere",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "DataSource().createQueryBuilder().having",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "DataSource().createQueryBuilder().andHaving",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "DataSource().createQueryBuilder().orHaving",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "DataSource().createQueryBuilder().orderBy",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "DataSource().createQueryBuilder().addOrderBy",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "DataSource().createQueryBuilder().groupBy",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "DataSource().createQueryBuilder().addGroupBy",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "DataSource().createQueryBuilder().select",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "DataSource().createQueryBuilder().addSelect",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "DataSource().manager.createQueryBuilder().where",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "DataSource().manager.createQueryBuilder().andWhere",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "DataSource().manager.createQueryBuilder().orWhere",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "DataSource().manager.createQueryBuilder().having",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "DataSource().manager.createQueryBuilder().andHaving",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "DataSource().manager.createQueryBuilder().orHaving",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "DataSource().manager.createQueryBuilder().orderBy",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "DataSource().manager.createQueryBuilder().addOrderBy",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "DataSource().manager.createQueryBuilder().groupBy",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "DataSource().manager.createQueryBuilder().addGroupBy",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "DataSource().manager.createQueryBuilder().select",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "DataSource().manager.createQueryBuilder().addSelect",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "DataSource().getRepository().createQueryBuilder().where",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "DataSource().getRepository().createQueryBuilder().andWhere",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "DataSource().getRepository().createQueryBuilder().orWhere",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "DataSource().getRepository().createQueryBuilder().having",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "DataSource().getRepository().createQueryBuilder().andHaving",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "DataSource().getRepository().createQueryBuilder().orHaving",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "DataSource().getRepository().createQueryBuilder().orderBy",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "DataSource().getRepository().createQueryBuilder().addOrderBy",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "DataSource().getRepository().createQueryBuilder().groupBy",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "DataSource().getRepository().createQueryBuilder().addGroupBy",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "DataSource().getRepository().createQueryBuilder().select",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "DataSource().getRepository().createQueryBuilder().addSelect",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "Raw",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw",
      note: "a string, or the text a function returns, is put into the condition"
    }
  ],
  actions: [
    {
      api: "DataSource().query",
      kind: "db-raw",
      statement: 0
    },
    {
      api: "DataSource().manager.query",
      kind: "db-raw",
      statement: 0
    },
    {
      api: "DataSource().createQueryRunner().query",
      kind: "db-raw",
      statement: 0
    },
    {
      api: "DataSource().getRepository().query",
      kind: "db-raw",
      statement: 0
    },
    {
      api: "DataSource().manager.getRepository().query",
      kind: "db-raw",
      statement: 0
    },
    {
      api: "DataSource().sql",
      kind: "db-raw",
      statement: 0
    },
    {
      api: "DataSource().manager.sql",
      kind: "db-raw",
      statement: 0
    },
    {
      api: "DataSource().getRepository().sql",
      kind: "db-raw",
      statement: 0
    },
    {
      api: "DataSource().createQueryRunner().sql",
      kind: "db-raw",
      statement: 0
    },
    {
      api: "DataSource().getRepository().save",
      kind: "db-write"
    },
    {
      api: "DataSource().getRepository().insert",
      kind: "db-write"
    },
    {
      api: "DataSource().getRepository().update",
      kind: "db-write"
    },
    {
      api: "DataSource().getRepository().updateAll",
      kind: "db-write"
    },
    {
      api: "DataSource().getRepository().upsert",
      kind: "db-write"
    },
    {
      api: "DataSource().getRepository().increment",
      kind: "db-write"
    },
    {
      api: "DataSource().getRepository().decrement",
      kind: "db-write"
    },
    {
      api: "DataSource().getRepository().restore",
      kind: "db-write"
    },
    {
      api: "DataSource().getRepository().recover",
      kind: "db-write"
    },
    {
      api: "DataSource().getRepository().delete",
      kind: "db-delete"
    },
    {
      api: "DataSource().getRepository().deleteAll",
      kind: "db-delete"
    },
    {
      api: "DataSource().getRepository().remove",
      kind: "db-delete"
    },
    {
      api: "DataSource().getRepository().softDelete",
      kind: "db-delete"
    },
    {
      api: "DataSource().getRepository().softRemove",
      kind: "db-delete"
    },
    {
      api: "DataSource().getRepository().clear",
      kind: "db-delete"
    },
    {
      api: "DataSource().getRepository().find",
      kind: "db-read"
    },
    {
      api: "DataSource().getRepository().findBy",
      kind: "db-read"
    },
    {
      api: "DataSource().getRepository().findOne",
      kind: "db-read"
    },
    {
      api: "DataSource().getRepository().findOneBy",
      kind: "db-read"
    },
    {
      api: "DataSource().getRepository().findOneOrFail",
      kind: "db-read"
    },
    {
      api: "DataSource().getRepository().findOneByOrFail",
      kind: "db-read"
    },
    {
      api: "DataSource().getRepository().findAndCount",
      kind: "db-read"
    },
    {
      api: "DataSource().getRepository().findAndCountBy",
      kind: "db-read"
    },
    {
      api: "DataSource().getRepository().count",
      kind: "db-read"
    },
    {
      api: "DataSource().getRepository().countBy",
      kind: "db-read"
    },
    {
      api: "DataSource().getRepository().exists",
      kind: "db-read"
    },
    {
      api: "DataSource().getRepository().existsBy",
      kind: "db-read"
    },
    {
      api: "DataSource().manager.save",
      kind: "db-write"
    },
    {
      api: "DataSource().manager.insert",
      kind: "db-write"
    },
    {
      api: "DataSource().manager.update",
      kind: "db-write"
    },
    {
      api: "DataSource().manager.updateAll",
      kind: "db-write"
    },
    {
      api: "DataSource().manager.upsert",
      kind: "db-write"
    },
    {
      api: "DataSource().manager.increment",
      kind: "db-write"
    },
    {
      api: "DataSource().manager.decrement",
      kind: "db-write"
    },
    {
      api: "DataSource().manager.restore",
      kind: "db-write"
    },
    {
      api: "DataSource().manager.recover",
      kind: "db-write"
    },
    {
      api: "DataSource().manager.delete",
      kind: "db-delete"
    },
    {
      api: "DataSource().manager.deleteAll",
      kind: "db-delete"
    },
    {
      api: "DataSource().manager.remove",
      kind: "db-delete"
    },
    {
      api: "DataSource().manager.softDelete",
      kind: "db-delete"
    },
    {
      api: "DataSource().manager.softRemove",
      kind: "db-delete"
    },
    {
      api: "DataSource().manager.clear",
      kind: "db-delete"
    },
    {
      api: "DataSource().manager.find",
      kind: "db-read"
    },
    {
      api: "DataSource().manager.findBy",
      kind: "db-read"
    },
    {
      api: "DataSource().manager.findOne",
      kind: "db-read"
    },
    {
      api: "DataSource().manager.findOneBy",
      kind: "db-read"
    },
    {
      api: "DataSource().manager.findOneOrFail",
      kind: "db-read"
    },
    {
      api: "DataSource().manager.findOneByOrFail",
      kind: "db-read"
    },
    {
      api: "DataSource().manager.findAndCount",
      kind: "db-read"
    },
    {
      api: "DataSource().manager.findAndCountBy",
      kind: "db-read"
    },
    {
      api: "DataSource().manager.count",
      kind: "db-read"
    },
    {
      api: "DataSource().manager.countBy",
      kind: "db-read"
    },
    {
      api: "DataSource().manager.exists",
      kind: "db-read"
    },
    {
      api: "DataSource().manager.existsBy",
      kind: "db-read"
    },
    {
      api: "DataSource().manager.getRepository().save",
      kind: "db-write"
    },
    {
      api: "DataSource().manager.getRepository().insert",
      kind: "db-write"
    },
    {
      api: "DataSource().manager.getRepository().update",
      kind: "db-write"
    },
    {
      api: "DataSource().manager.getRepository().updateAll",
      kind: "db-write"
    },
    {
      api: "DataSource().manager.getRepository().upsert",
      kind: "db-write"
    },
    {
      api: "DataSource().manager.getRepository().increment",
      kind: "db-write"
    },
    {
      api: "DataSource().manager.getRepository().decrement",
      kind: "db-write"
    },
    {
      api: "DataSource().manager.getRepository().restore",
      kind: "db-write"
    },
    {
      api: "DataSource().manager.getRepository().recover",
      kind: "db-write"
    },
    {
      api: "DataSource().manager.getRepository().delete",
      kind: "db-delete"
    },
    {
      api: "DataSource().manager.getRepository().deleteAll",
      kind: "db-delete"
    },
    {
      api: "DataSource().manager.getRepository().remove",
      kind: "db-delete"
    },
    {
      api: "DataSource().manager.getRepository().softDelete",
      kind: "db-delete"
    },
    {
      api: "DataSource().manager.getRepository().softRemove",
      kind: "db-delete"
    },
    {
      api: "DataSource().manager.getRepository().clear",
      kind: "db-delete"
    },
    {
      api: "DataSource().manager.getRepository().find",
      kind: "db-read"
    },
    {
      api: "DataSource().manager.getRepository().findBy",
      kind: "db-read"
    },
    {
      api: "DataSource().manager.getRepository().findOne",
      kind: "db-read"
    },
    {
      api: "DataSource().manager.getRepository().findOneBy",
      kind: "db-read"
    },
    {
      api: "DataSource().manager.getRepository().findOneOrFail",
      kind: "db-read"
    },
    {
      api: "DataSource().manager.getRepository().findOneByOrFail",
      kind: "db-read"
    },
    {
      api: "DataSource().manager.getRepository().findAndCount",
      kind: "db-read"
    },
    {
      api: "DataSource().manager.getRepository().findAndCountBy",
      kind: "db-read"
    },
    {
      api: "DataSource().manager.getRepository().count",
      kind: "db-read"
    },
    {
      api: "DataSource().manager.getRepository().countBy",
      kind: "db-read"
    },
    {
      api: "DataSource().manager.getRepository().exists",
      kind: "db-read"
    },
    {
      api: "DataSource().manager.getRepository().existsBy",
      kind: "db-read"
    }
  ],
  inert: [
    "DataSource",
    "DataSource().initialize",
    "DataSource().destroy",
    "DataSource().getRepository",
    "DataSource().createQueryRunner",
    "DataSource().createQueryBuilder",
    "DataSource().manager.getRepository",
    "DataSource().manager.createQueryBuilder",
    "DataSource().getRepository().createQueryBuilder"
  ]
};

/**
 * TypeORM. `dataSource.query(text, parameters)` runs `text` and binds `parameters`; the `sql` tag binds its values.
 * Query-builder conditions (`where`, `having`, `orderBy`, ...) are SQL text; their parameters are bound.
 * Repository and entity-manager methods build their own statements.
 *
 * ```ts
 * await dataSource.query("select * from t where id = $1", [id]); // text runs, parameters are bound
 * ```
 */
export function typeorm() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default typeorm;
