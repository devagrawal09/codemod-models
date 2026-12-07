import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "@prisma/client",
    ecosystem: "npm",
    modules: [
      "@prisma/client"
    ],
    modeledFor: "7.x"
  },
  types: {
    "PrismaClient()": [
      "PrismaClient"
    ]
  },
  callbacks: {
    "PrismaClient().$transaction": {
      param: 0,
      is: "PrismaClient()"
    }
  },
  sinks: [
    {
      api: "PrismaClient().$queryRawUnsafe",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw"
    },
    {
      api: "PrismaClient().$executeRawUnsafe",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw"
    },
    {
      api: "Prisma.raw",
      kind: "sql",
      args: [
        0
      ],
      variant: "raw"
    },
    {
      api: "PrismaClient().$runCommandRaw",
      kind: "nosql",
      args: [
        0
      ],
      note: "MongoDB only: the command object runs as it is"
    }
  ],
  sanitizers: [
    {
      api: "Prisma.sql",
      for: [
        "sql"
      ]
    },
    {
      api: "Prisma.join",
      for: [
        "sql"
      ]
    }
  ],
  actions: [
    {
      api: "PrismaClient().*.create",
      kind: "db-write"
    },
    {
      api: "PrismaClient().*.createMany",
      kind: "db-write"
    },
    {
      api: "PrismaClient().*.createManyAndReturn",
      kind: "db-write"
    },
    {
      api: "PrismaClient().*.update",
      kind: "db-write"
    },
    {
      api: "PrismaClient().*.updateMany",
      kind: "db-write"
    },
    {
      api: "PrismaClient().*.updateManyAndReturn",
      kind: "db-write"
    },
    {
      api: "PrismaClient().*.upsert",
      kind: "db-write"
    },
    {
      api: "PrismaClient().*.delete",
      kind: "db-delete"
    },
    {
      api: "PrismaClient().*.deleteMany",
      kind: "db-delete"
    },
    {
      api: "PrismaClient().*.findMany",
      kind: "db-read"
    },
    {
      api: "PrismaClient().*.findUnique",
      kind: "db-read"
    },
    {
      api: "PrismaClient().*.findUniqueOrThrow",
      kind: "db-read"
    },
    {
      api: "PrismaClient().*.findFirst",
      kind: "db-read"
    },
    {
      api: "PrismaClient().*.findFirstOrThrow",
      kind: "db-read"
    },
    {
      api: "PrismaClient().*.count",
      kind: "db-read"
    },
    {
      api: "PrismaClient().*.aggregate",
      kind: "db-read"
    },
    {
      api: "PrismaClient().*.groupBy",
      kind: "db-read"
    },
    {
      api: "PrismaClient().$executeRawUnsafe",
      kind: "db-raw",
      statement: 0
    },
    {
      api: "PrismaClient().$executeRaw",
      kind: "db-raw",
      statement: 0
    },
    {
      api: "PrismaClient().$queryRawUnsafe",
      kind: "db-raw",
      statement: 0
    },
    {
      api: "PrismaClient().$queryRaw",
      kind: "db-raw",
      statement: 0
    },
    {
      api: "PrismaClient().$runCommandRaw",
      kind: "db-raw"
    },
    {
      api: "PrismaClient().*.findRaw",
      kind: "db-read"
    },
    {
      api: "PrismaClient().*.aggregateRaw",
      kind: "db-read"
    }
  ],
  inert: [
    "PrismaClient",
    "PrismaClient().$connect",
    "PrismaClient().$disconnect",
    "PrismaClient().$transaction",
    "PrismaClient().$extends"
  ]
};

/**
 * Prisma Client. Model queries and the `$queryRaw` / `$executeRaw` tags bind their values.
 * `$queryRawUnsafe(text)`, `$executeRawUnsafe(text)` and `Prisma.raw(text)` take text as it is.
 *
 * ```ts
 * await prisma.$queryRaw`select * from t where id = ${id}`; // bound
 * await prisma.$queryRawUnsafe(text, ...values);           // text runs as SQL, values are bound
 * ```
 */
export function prismaClient() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default prismaClient;
