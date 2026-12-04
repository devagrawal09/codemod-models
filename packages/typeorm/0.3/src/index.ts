import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "typeorm",
    ecosystem: "npm",
    modules: [
      "typeorm"
    ],
    modeledFor: "0.3.x"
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
    "Connection().transaction": {
      param: 0,
      is: "DataSource().manager"
    },
    "getConnection().transaction": {
      param: 0,
      is: "DataSource().manager"
    },
    "createConnection().transaction": {
      param: 0,
      is: "DataSource().manager"
    },
    "DataSource().manager.transaction": {
      param: 0,
      is: "DataSource().manager"
    },
    "Connection().manager.transaction": {
      param: 0,
      is: "DataSource().manager"
    },
    "getConnection().manager.transaction": {
      param: 0,
      is: "DataSource().manager"
    },
    "getManager().transaction": {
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
      api: "Connection().query",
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
      api: "createConnection().query",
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
      api: "Connection().manager.query",
      kind: "sql",
      args: [
        0
      ]
    },
    {
      api: "getConnection().manager.query",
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
      api: "DataSource().createQueryRunner().query",
      kind: "sql",
      args: [
        0
      ]
    },
    {
      api: "Connection().createQueryRunner().query",
      kind: "sql",
      args: [
        0
      ]
    },
    {
      api: "getConnection().createQueryRunner().query",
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
      api: "Connection().getRepository().query",
      kind: "sql",
      args: [
        0
      ]
    },
    {
      api: "getConnection().getRepository().query",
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
      api: "getManager().getRepository().query",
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
    },
    {
      api: "getTreeRepository().query",
      kind: "sql",
      args: [
        0
      ]
    },
    {
      api: "createQueryBuilder().where",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "createQueryBuilder().andWhere",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "createQueryBuilder().orWhere",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "createQueryBuilder().having",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "createQueryBuilder().andHaving",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "createQueryBuilder().orHaving",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "createQueryBuilder().orderBy",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "createQueryBuilder().addOrderBy",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "createQueryBuilder().groupBy",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "createQueryBuilder().addGroupBy",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "createQueryBuilder().select",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "createQueryBuilder().addSelect",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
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
      api: "Connection().createQueryBuilder().where",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "Connection().createQueryBuilder().andWhere",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "Connection().createQueryBuilder().orWhere",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "Connection().createQueryBuilder().having",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "Connection().createQueryBuilder().andHaving",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "Connection().createQueryBuilder().orHaving",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "Connection().createQueryBuilder().orderBy",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "Connection().createQueryBuilder().addOrderBy",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "Connection().createQueryBuilder().groupBy",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "Connection().createQueryBuilder().addGroupBy",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "Connection().createQueryBuilder().select",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "Connection().createQueryBuilder().addSelect",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "getConnection().createQueryBuilder().where",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "getConnection().createQueryBuilder().andWhere",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "getConnection().createQueryBuilder().orWhere",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "getConnection().createQueryBuilder().having",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "getConnection().createQueryBuilder().andHaving",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "getConnection().createQueryBuilder().orHaving",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "getConnection().createQueryBuilder().orderBy",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "getConnection().createQueryBuilder().addOrderBy",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "getConnection().createQueryBuilder().groupBy",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "getConnection().createQueryBuilder().addGroupBy",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "getConnection().createQueryBuilder().select",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "getConnection().createQueryBuilder().addSelect",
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
      api: "getManager().createQueryBuilder().where",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "getManager().createQueryBuilder().andWhere",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "getManager().createQueryBuilder().orWhere",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "getManager().createQueryBuilder().having",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "getManager().createQueryBuilder().andHaving",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "getManager().createQueryBuilder().orHaving",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "getManager().createQueryBuilder().orderBy",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "getManager().createQueryBuilder().addOrderBy",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "getManager().createQueryBuilder().groupBy",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "getManager().createQueryBuilder().addGroupBy",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "getManager().createQueryBuilder().select",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "getManager().createQueryBuilder().addSelect",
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
      api: "getRepository().createQueryBuilder().where",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "getRepository().createQueryBuilder().andWhere",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "getRepository().createQueryBuilder().orWhere",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "getRepository().createQueryBuilder().having",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "getRepository().createQueryBuilder().andHaving",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "getRepository().createQueryBuilder().orHaving",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "getRepository().createQueryBuilder().orderBy",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "getRepository().createQueryBuilder().addOrderBy",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "getRepository().createQueryBuilder().groupBy",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "getRepository().createQueryBuilder().addGroupBy",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "getRepository().createQueryBuilder().select",
      kind: "sql",
      args: [
        0
      ],
      note: "a string is SQL text; the parameters object is bound"
    },
    {
      api: "getRepository().createQueryBuilder().addSelect",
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
      api: "Connection().query",
      kind: "db-raw",
      statement: 0
    },
    {
      api: "getConnection().query",
      kind: "db-raw",
      statement: 0
    },
    {
      api: "createConnection().query",
      kind: "db-raw",
      statement: 0
    },
    {
      api: "DataSource().manager.query",
      kind: "db-raw",
      statement: 0
    },
    {
      api: "Connection().manager.query",
      kind: "db-raw",
      statement: 0
    },
    {
      api: "getConnection().manager.query",
      kind: "db-raw",
      statement: 0
    },
    {
      api: "getManager().query",
      kind: "db-raw",
      statement: 0
    },
    {
      api: "DataSource().createQueryRunner().query",
      kind: "db-raw",
      statement: 0
    },
    {
      api: "Connection().createQueryRunner().query",
      kind: "db-raw",
      statement: 0
    },
    {
      api: "getConnection().createQueryRunner().query",
      kind: "db-raw",
      statement: 0
    },
    {
      api: "DataSource().getRepository().query",
      kind: "db-raw",
      statement: 0
    },
    {
      api: "Connection().getRepository().query",
      kind: "db-raw",
      statement: 0
    },
    {
      api: "getConnection().getRepository().query",
      kind: "db-raw",
      statement: 0
    },
    {
      api: "DataSource().manager.getRepository().query",
      kind: "db-raw",
      statement: 0
    },
    {
      api: "getManager().getRepository().query",
      kind: "db-raw",
      statement: 0
    },
    {
      api: "getRepository().query",
      kind: "db-raw",
      statement: 0
    },
    {
      api: "getTreeRepository().query",
      kind: "db-raw",
      statement: 0
    },
    {
      api: "DataSource().sql",
      kind: "db-raw",
      statement: 0
    },
    {
      api: "Connection().sql",
      kind: "db-raw",
      statement: 0
    },
    {
      api: "getConnection().sql",
      kind: "db-raw",
      statement: 0
    },
    {
      api: "createConnection().sql",
      kind: "db-raw",
      statement: 0
    },
    {
      api: "DataSource().manager.sql",
      kind: "db-raw",
      statement: 0
    },
    {
      api: "Connection().manager.sql",
      kind: "db-raw",
      statement: 0
    },
    {
      api: "getConnection().manager.sql",
      kind: "db-raw",
      statement: 0
    },
    {
      api: "getManager().sql",
      kind: "db-raw",
      statement: 0
    },
    {
      api: "DataSource().createQueryRunner().sql",
      kind: "db-raw",
      statement: 0
    },
    {
      api: "Connection().createQueryRunner().sql",
      kind: "db-raw",
      statement: 0
    },
    {
      api: "getConnection().createQueryRunner().sql",
      kind: "db-raw",
      statement: 0
    },
    {
      api: "DataSource().getRepository().sql",
      kind: "db-raw",
      statement: 0
    },
    {
      api: "Connection().getRepository().sql",
      kind: "db-raw",
      statement: 0
    },
    {
      api: "getConnection().getRepository().sql",
      kind: "db-raw",
      statement: 0
    },
    {
      api: "DataSource().manager.getRepository().sql",
      kind: "db-raw",
      statement: 0
    },
    {
      api: "getManager().getRepository().sql",
      kind: "db-raw",
      statement: 0
    },
    {
      api: "getRepository().sql",
      kind: "db-raw",
      statement: 0
    },
    {
      api: "getTreeRepository().sql",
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
      api: "DataSource().getRepository().findByIds",
      kind: "db-read"
    },
    {
      api: "DataSource().getRepository().findOneById",
      kind: "db-read"
    },
    {
      api: "Connection().getRepository().save",
      kind: "db-write"
    },
    {
      api: "Connection().getRepository().insert",
      kind: "db-write"
    },
    {
      api: "Connection().getRepository().update",
      kind: "db-write"
    },
    {
      api: "Connection().getRepository().updateAll",
      kind: "db-write"
    },
    {
      api: "Connection().getRepository().upsert",
      kind: "db-write"
    },
    {
      api: "Connection().getRepository().increment",
      kind: "db-write"
    },
    {
      api: "Connection().getRepository().decrement",
      kind: "db-write"
    },
    {
      api: "Connection().getRepository().restore",
      kind: "db-write"
    },
    {
      api: "Connection().getRepository().recover",
      kind: "db-write"
    },
    {
      api: "Connection().getRepository().delete",
      kind: "db-delete"
    },
    {
      api: "Connection().getRepository().deleteAll",
      kind: "db-delete"
    },
    {
      api: "Connection().getRepository().remove",
      kind: "db-delete"
    },
    {
      api: "Connection().getRepository().softDelete",
      kind: "db-delete"
    },
    {
      api: "Connection().getRepository().softRemove",
      kind: "db-delete"
    },
    {
      api: "Connection().getRepository().clear",
      kind: "db-delete"
    },
    {
      api: "Connection().getRepository().find",
      kind: "db-read"
    },
    {
      api: "Connection().getRepository().findBy",
      kind: "db-read"
    },
    {
      api: "Connection().getRepository().findOne",
      kind: "db-read"
    },
    {
      api: "Connection().getRepository().findOneBy",
      kind: "db-read"
    },
    {
      api: "Connection().getRepository().findOneOrFail",
      kind: "db-read"
    },
    {
      api: "Connection().getRepository().findOneByOrFail",
      kind: "db-read"
    },
    {
      api: "Connection().getRepository().findAndCount",
      kind: "db-read"
    },
    {
      api: "Connection().getRepository().findAndCountBy",
      kind: "db-read"
    },
    {
      api: "Connection().getRepository().count",
      kind: "db-read"
    },
    {
      api: "Connection().getRepository().countBy",
      kind: "db-read"
    },
    {
      api: "Connection().getRepository().exists",
      kind: "db-read"
    },
    {
      api: "Connection().getRepository().existsBy",
      kind: "db-read"
    },
    {
      api: "Connection().getRepository().findByIds",
      kind: "db-read"
    },
    {
      api: "Connection().getRepository().findOneById",
      kind: "db-read"
    },
    {
      api: "getConnection().getRepository().save",
      kind: "db-write"
    },
    {
      api: "getConnection().getRepository().insert",
      kind: "db-write"
    },
    {
      api: "getConnection().getRepository().update",
      kind: "db-write"
    },
    {
      api: "getConnection().getRepository().updateAll",
      kind: "db-write"
    },
    {
      api: "getConnection().getRepository().upsert",
      kind: "db-write"
    },
    {
      api: "getConnection().getRepository().increment",
      kind: "db-write"
    },
    {
      api: "getConnection().getRepository().decrement",
      kind: "db-write"
    },
    {
      api: "getConnection().getRepository().restore",
      kind: "db-write"
    },
    {
      api: "getConnection().getRepository().recover",
      kind: "db-write"
    },
    {
      api: "getConnection().getRepository().delete",
      kind: "db-delete"
    },
    {
      api: "getConnection().getRepository().deleteAll",
      kind: "db-delete"
    },
    {
      api: "getConnection().getRepository().remove",
      kind: "db-delete"
    },
    {
      api: "getConnection().getRepository().softDelete",
      kind: "db-delete"
    },
    {
      api: "getConnection().getRepository().softRemove",
      kind: "db-delete"
    },
    {
      api: "getConnection().getRepository().clear",
      kind: "db-delete"
    },
    {
      api: "getConnection().getRepository().find",
      kind: "db-read"
    },
    {
      api: "getConnection().getRepository().findBy",
      kind: "db-read"
    },
    {
      api: "getConnection().getRepository().findOne",
      kind: "db-read"
    },
    {
      api: "getConnection().getRepository().findOneBy",
      kind: "db-read"
    },
    {
      api: "getConnection().getRepository().findOneOrFail",
      kind: "db-read"
    },
    {
      api: "getConnection().getRepository().findOneByOrFail",
      kind: "db-read"
    },
    {
      api: "getConnection().getRepository().findAndCount",
      kind: "db-read"
    },
    {
      api: "getConnection().getRepository().findAndCountBy",
      kind: "db-read"
    },
    {
      api: "getConnection().getRepository().count",
      kind: "db-read"
    },
    {
      api: "getConnection().getRepository().countBy",
      kind: "db-read"
    },
    {
      api: "getConnection().getRepository().exists",
      kind: "db-read"
    },
    {
      api: "getConnection().getRepository().existsBy",
      kind: "db-read"
    },
    {
      api: "getConnection().getRepository().findByIds",
      kind: "db-read"
    },
    {
      api: "getConnection().getRepository().findOneById",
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
    },
    {
      api: "DataSource().manager.getRepository().findByIds",
      kind: "db-read"
    },
    {
      api: "DataSource().manager.getRepository().findOneById",
      kind: "db-read"
    },
    {
      api: "getManager().getRepository().save",
      kind: "db-write"
    },
    {
      api: "getManager().getRepository().insert",
      kind: "db-write"
    },
    {
      api: "getManager().getRepository().update",
      kind: "db-write"
    },
    {
      api: "getManager().getRepository().updateAll",
      kind: "db-write"
    },
    {
      api: "getManager().getRepository().upsert",
      kind: "db-write"
    },
    {
      api: "getManager().getRepository().increment",
      kind: "db-write"
    },
    {
      api: "getManager().getRepository().decrement",
      kind: "db-write"
    },
    {
      api: "getManager().getRepository().restore",
      kind: "db-write"
    },
    {
      api: "getManager().getRepository().recover",
      kind: "db-write"
    },
    {
      api: "getManager().getRepository().delete",
      kind: "db-delete"
    },
    {
      api: "getManager().getRepository().deleteAll",
      kind: "db-delete"
    },
    {
      api: "getManager().getRepository().remove",
      kind: "db-delete"
    },
    {
      api: "getManager().getRepository().softDelete",
      kind: "db-delete"
    },
    {
      api: "getManager().getRepository().softRemove",
      kind: "db-delete"
    },
    {
      api: "getManager().getRepository().clear",
      kind: "db-delete"
    },
    {
      api: "getManager().getRepository().find",
      kind: "db-read"
    },
    {
      api: "getManager().getRepository().findBy",
      kind: "db-read"
    },
    {
      api: "getManager().getRepository().findOne",
      kind: "db-read"
    },
    {
      api: "getManager().getRepository().findOneBy",
      kind: "db-read"
    },
    {
      api: "getManager().getRepository().findOneOrFail",
      kind: "db-read"
    },
    {
      api: "getManager().getRepository().findOneByOrFail",
      kind: "db-read"
    },
    {
      api: "getManager().getRepository().findAndCount",
      kind: "db-read"
    },
    {
      api: "getManager().getRepository().findAndCountBy",
      kind: "db-read"
    },
    {
      api: "getManager().getRepository().count",
      kind: "db-read"
    },
    {
      api: "getManager().getRepository().countBy",
      kind: "db-read"
    },
    {
      api: "getManager().getRepository().exists",
      kind: "db-read"
    },
    {
      api: "getManager().getRepository().existsBy",
      kind: "db-read"
    },
    {
      api: "getManager().getRepository().findByIds",
      kind: "db-read"
    },
    {
      api: "getManager().getRepository().findOneById",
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
      api: "getRepository().updateAll",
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
      api: "getRepository().recover",
      kind: "db-write"
    },
    {
      api: "getRepository().delete",
      kind: "db-delete"
    },
    {
      api: "getRepository().deleteAll",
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
      api: "getRepository().findOneByOrFail",
      kind: "db-read"
    },
    {
      api: "getRepository().findAndCount",
      kind: "db-read"
    },
    {
      api: "getRepository().findAndCountBy",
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
      api: "getRepository().findByIds",
      kind: "db-read"
    },
    {
      api: "getRepository().findOneById",
      kind: "db-read"
    },
    {
      api: "getTreeRepository().save",
      kind: "db-write"
    },
    {
      api: "getTreeRepository().insert",
      kind: "db-write"
    },
    {
      api: "getTreeRepository().update",
      kind: "db-write"
    },
    {
      api: "getTreeRepository().updateAll",
      kind: "db-write"
    },
    {
      api: "getTreeRepository().upsert",
      kind: "db-write"
    },
    {
      api: "getTreeRepository().increment",
      kind: "db-write"
    },
    {
      api: "getTreeRepository().decrement",
      kind: "db-write"
    },
    {
      api: "getTreeRepository().restore",
      kind: "db-write"
    },
    {
      api: "getTreeRepository().recover",
      kind: "db-write"
    },
    {
      api: "getTreeRepository().delete",
      kind: "db-delete"
    },
    {
      api: "getTreeRepository().deleteAll",
      kind: "db-delete"
    },
    {
      api: "getTreeRepository().remove",
      kind: "db-delete"
    },
    {
      api: "getTreeRepository().softDelete",
      kind: "db-delete"
    },
    {
      api: "getTreeRepository().softRemove",
      kind: "db-delete"
    },
    {
      api: "getTreeRepository().clear",
      kind: "db-delete"
    },
    {
      api: "getTreeRepository().find",
      kind: "db-read"
    },
    {
      api: "getTreeRepository().findBy",
      kind: "db-read"
    },
    {
      api: "getTreeRepository().findOne",
      kind: "db-read"
    },
    {
      api: "getTreeRepository().findOneBy",
      kind: "db-read"
    },
    {
      api: "getTreeRepository().findOneOrFail",
      kind: "db-read"
    },
    {
      api: "getTreeRepository().findOneByOrFail",
      kind: "db-read"
    },
    {
      api: "getTreeRepository().findAndCount",
      kind: "db-read"
    },
    {
      api: "getTreeRepository().findAndCountBy",
      kind: "db-read"
    },
    {
      api: "getTreeRepository().count",
      kind: "db-read"
    },
    {
      api: "getTreeRepository().countBy",
      kind: "db-read"
    },
    {
      api: "getTreeRepository().exists",
      kind: "db-read"
    },
    {
      api: "getTreeRepository().existsBy",
      kind: "db-read"
    },
    {
      api: "getTreeRepository().findByIds",
      kind: "db-read"
    },
    {
      api: "getTreeRepository().findOneById",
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
      api: "DataSource().manager.findByIds",
      kind: "db-read"
    },
    {
      api: "DataSource().manager.findOneById",
      kind: "db-read"
    },
    {
      api: "Connection().manager.save",
      kind: "db-write"
    },
    {
      api: "Connection().manager.insert",
      kind: "db-write"
    },
    {
      api: "Connection().manager.update",
      kind: "db-write"
    },
    {
      api: "Connection().manager.updateAll",
      kind: "db-write"
    },
    {
      api: "Connection().manager.upsert",
      kind: "db-write"
    },
    {
      api: "Connection().manager.increment",
      kind: "db-write"
    },
    {
      api: "Connection().manager.decrement",
      kind: "db-write"
    },
    {
      api: "Connection().manager.restore",
      kind: "db-write"
    },
    {
      api: "Connection().manager.recover",
      kind: "db-write"
    },
    {
      api: "Connection().manager.delete",
      kind: "db-delete"
    },
    {
      api: "Connection().manager.deleteAll",
      kind: "db-delete"
    },
    {
      api: "Connection().manager.remove",
      kind: "db-delete"
    },
    {
      api: "Connection().manager.softDelete",
      kind: "db-delete"
    },
    {
      api: "Connection().manager.softRemove",
      kind: "db-delete"
    },
    {
      api: "Connection().manager.clear",
      kind: "db-delete"
    },
    {
      api: "Connection().manager.find",
      kind: "db-read"
    },
    {
      api: "Connection().manager.findBy",
      kind: "db-read"
    },
    {
      api: "Connection().manager.findOne",
      kind: "db-read"
    },
    {
      api: "Connection().manager.findOneBy",
      kind: "db-read"
    },
    {
      api: "Connection().manager.findOneOrFail",
      kind: "db-read"
    },
    {
      api: "Connection().manager.findOneByOrFail",
      kind: "db-read"
    },
    {
      api: "Connection().manager.findAndCount",
      kind: "db-read"
    },
    {
      api: "Connection().manager.findAndCountBy",
      kind: "db-read"
    },
    {
      api: "Connection().manager.count",
      kind: "db-read"
    },
    {
      api: "Connection().manager.countBy",
      kind: "db-read"
    },
    {
      api: "Connection().manager.exists",
      kind: "db-read"
    },
    {
      api: "Connection().manager.existsBy",
      kind: "db-read"
    },
    {
      api: "Connection().manager.findByIds",
      kind: "db-read"
    },
    {
      api: "Connection().manager.findOneById",
      kind: "db-read"
    },
    {
      api: "getConnection().manager.save",
      kind: "db-write"
    },
    {
      api: "getConnection().manager.insert",
      kind: "db-write"
    },
    {
      api: "getConnection().manager.update",
      kind: "db-write"
    },
    {
      api: "getConnection().manager.updateAll",
      kind: "db-write"
    },
    {
      api: "getConnection().manager.upsert",
      kind: "db-write"
    },
    {
      api: "getConnection().manager.increment",
      kind: "db-write"
    },
    {
      api: "getConnection().manager.decrement",
      kind: "db-write"
    },
    {
      api: "getConnection().manager.restore",
      kind: "db-write"
    },
    {
      api: "getConnection().manager.recover",
      kind: "db-write"
    },
    {
      api: "getConnection().manager.delete",
      kind: "db-delete"
    },
    {
      api: "getConnection().manager.deleteAll",
      kind: "db-delete"
    },
    {
      api: "getConnection().manager.remove",
      kind: "db-delete"
    },
    {
      api: "getConnection().manager.softDelete",
      kind: "db-delete"
    },
    {
      api: "getConnection().manager.softRemove",
      kind: "db-delete"
    },
    {
      api: "getConnection().manager.clear",
      kind: "db-delete"
    },
    {
      api: "getConnection().manager.find",
      kind: "db-read"
    },
    {
      api: "getConnection().manager.findBy",
      kind: "db-read"
    },
    {
      api: "getConnection().manager.findOne",
      kind: "db-read"
    },
    {
      api: "getConnection().manager.findOneBy",
      kind: "db-read"
    },
    {
      api: "getConnection().manager.findOneOrFail",
      kind: "db-read"
    },
    {
      api: "getConnection().manager.findOneByOrFail",
      kind: "db-read"
    },
    {
      api: "getConnection().manager.findAndCount",
      kind: "db-read"
    },
    {
      api: "getConnection().manager.findAndCountBy",
      kind: "db-read"
    },
    {
      api: "getConnection().manager.count",
      kind: "db-read"
    },
    {
      api: "getConnection().manager.countBy",
      kind: "db-read"
    },
    {
      api: "getConnection().manager.exists",
      kind: "db-read"
    },
    {
      api: "getConnection().manager.existsBy",
      kind: "db-read"
    },
    {
      api: "getConnection().manager.findByIds",
      kind: "db-read"
    },
    {
      api: "getConnection().manager.findOneById",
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
      api: "getManager().updateAll",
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
      api: "getManager().recover",
      kind: "db-write"
    },
    {
      api: "getManager().delete",
      kind: "db-delete"
    },
    {
      api: "getManager().deleteAll",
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
      api: "getManager().findOneByOrFail",
      kind: "db-read"
    },
    {
      api: "getManager().findAndCount",
      kind: "db-read"
    },
    {
      api: "getManager().findAndCountBy",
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
    },
    {
      api: "getManager().findByIds",
      kind: "db-read"
    },
    {
      api: "getManager().findOneById",
      kind: "db-read"
    }
  ],
  inert: [
    "DataSource",
    "Connection",
    "getConnection",
    "getManager",
    "getRepository",
    "getTreeRepository",
    "createConnection",
    "createQueryBuilder",
    "getConnectionManager",
    "getMetadataArgsStorage",
    "DataSource().initialize",
    "DataSource().destroy",
    "Connection().connect",
    "Connection().close",
    "DataSource().getRepository",
    "DataSource().createQueryBuilder",
    "Connection().getRepository",
    "Connection().createQueryBuilder",
    "getConnection().getRepository",
    "getConnection().createQueryBuilder",
    "DataSource().manager.getRepository",
    "DataSource().manager.createQueryBuilder",
    "getManager().getRepository",
    "getManager().createQueryBuilder",
    "Connection().manager.getRepository",
    "Connection().manager.createQueryBuilder",
    "getConnection().manager.getRepository",
    "getConnection().manager.createQueryBuilder",
    "DataSource().createQueryRunner",
    "Connection().createQueryRunner",
    "getConnection().createQueryRunner",
    "DataSource().getRepository().createQueryBuilder",
    "getRepository().createQueryBuilder"
  ]
};

/**
 * TypeORM 0.3. `dataSource.query(text, parameters)` runs `text` and binds `parameters`; the `sql` tag binds its values.
 * Query-builder conditions (`where`, `having`, `orderBy`, ...) are SQL text; their parameters are bound. A `Connection` is a
 * `DataSource`, and the deprecated globals `getConnection()`, `getManager()`, `getRepository(Entity)`, `createConnection()`
 * and `createQueryBuilder()` reach the default connection.
 *
 * ```ts
 * await getManager().query("select * from t where id = $1", [id]); // text runs, parameters are bound
 * ```
 */
export function typeorm() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default typeorm;
