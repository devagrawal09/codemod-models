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
      api: "getManager().query",
      kind: "sql",
      args: [
        0
      ]
    },
    {
      api: "getConnection().query",
      kind: "sql",
      args: [
        0
      ]
    },
    {
      api: "getRepository().query",
      kind: "sql",
      args: [
        0
      ]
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
      api: "getManager().query",
      kind: "db-raw",
      statement: 0
    },
    {
      api: "getConnection().query",
      kind: "db-raw",
      statement: 0
    },
    {
      api: "getRepository().query",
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
      api: "DataSource().getRepository().delete",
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
      api: "DataSource().getRepository().findAndCount",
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
      api: "DataSource().manager.delete",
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
      api: "DataSource().manager.findAndCount",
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
      api: "getRepository().save",
      kind: "db-write"
    },
    {
      api: "getRepository().insert",
      kind: "db-write"
    },
    {
      api: "getRepository().update",
      kind: "db-write"
    },
    {
      api: "getRepository().upsert",
      kind: "db-write"
    },
    {
      api: "getRepository().increment",
      kind: "db-write"
    },
    {
      api: "getRepository().decrement",
      kind: "db-write"
    },
    {
      api: "getRepository().restore",
      kind: "db-write"
    },
    {
      api: "getRepository().delete",
      kind: "db-delete"
    },
    {
      api: "getRepository().remove",
      kind: "db-delete"
    },
    {
      api: "getRepository().softDelete",
      kind: "db-delete"
    },
    {
      api: "getRepository().softRemove",
      kind: "db-delete"
    },
    {
      api: "getRepository().clear",
      kind: "db-delete"
    },
    {
      api: "getRepository().find",
      kind: "db-read"
    },
    {
      api: "getRepository().findBy",
      kind: "db-read"
    },
    {
      api: "getRepository().findOne",
      kind: "db-read"
    },
    {
      api: "getRepository().findOneBy",
      kind: "db-read"
    },
    {
      api: "getRepository().findOneOrFail",
      kind: "db-read"
    },
    {
      api: "getRepository().findAndCount",
      kind: "db-read"
    },
    {
      api: "getRepository().count",
      kind: "db-read"
    },
    {
      api: "getRepository().countBy",
      kind: "db-read"
    },
    {
      api: "getRepository().exists",
      kind: "db-read"
    },
    {
      api: "getRepository().existsBy",
      kind: "db-read"
    },
    {
      api: "getManager().save",
      kind: "db-write"
    },
    {
      api: "getManager().insert",
      kind: "db-write"
    },
    {
      api: "getManager().update",
      kind: "db-write"
    },
    {
      api: "getManager().upsert",
      kind: "db-write"
    },
    {
      api: "getManager().increment",
      kind: "db-write"
    },
    {
      api: "getManager().decrement",
      kind: "db-write"
    },
    {
      api: "getManager().restore",
      kind: "db-write"
    },
    {
      api: "getManager().delete",
      kind: "db-delete"
    },
    {
      api: "getManager().remove",
      kind: "db-delete"
    },
    {
      api: "getManager().softDelete",
      kind: "db-delete"
    },
    {
      api: "getManager().softRemove",
      kind: "db-delete"
    },
    {
      api: "getManager().clear",
      kind: "db-delete"
    },
    {
      api: "getManager().find",
      kind: "db-read"
    },
    {
      api: "getManager().findBy",
      kind: "db-read"
    },
    {
      api: "getManager().findOne",
      kind: "db-read"
    },
    {
      api: "getManager().findOneBy",
      kind: "db-read"
    },
    {
      api: "getManager().findOneOrFail",
      kind: "db-read"
    },
    {
      api: "getManager().findAndCount",
      kind: "db-read"
    },
    {
      api: "getManager().count",
      kind: "db-read"
    },
    {
      api: "getManager().countBy",
      kind: "db-read"
    },
    {
      api: "getManager().exists",
      kind: "db-read"
    },
    {
      api: "getManager().existsBy",
      kind: "db-read"
    }
  ],
  inert: [
    "DataSource",
    "DataSource().initialize",
    "DataSource().destroy",
    "DataSource().getRepository",
    "DataSource().createQueryRunner",
    "getRepository",
    "getManager",
    "getConnection"
  ]
};

/**
 * TypeORM. `dataSource.query(text, parameters)` runs `text` and binds `parameters`. Repository and
 * entity-manager methods build their own statements.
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
