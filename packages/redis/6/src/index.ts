import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "redis",
    ecosystem: "npm",
    modules: [
      "redis",
      "@redis/client"
    ],
    modeledFor: "6.x"
  },
  types: {
    "createClient()": [
      "RedisClientType"
    ],
    "createCluster()": [
      "RedisClusterType"
    ],
    "createClientPool()": [
      "RedisClientPoolType"
    ],
    "createSentinel()": [
      "RedisSentinelType"
    ]
  },
  actions: [
    {
      api: "createClient().set",
      kind: "db-write"
    },
    {
      api: "createClient().setEx",
      kind: "db-write"
    },
    {
      api: "createClient().setNX",
      kind: "db-write"
    },
    {
      api: "createClient().mSet",
      kind: "db-write"
    },
    {
      api: "createClient().append",
      kind: "db-write"
    },
    {
      api: "createClient().incr",
      kind: "db-write"
    },
    {
      api: "createClient().incrBy",
      kind: "db-write"
    },
    {
      api: "createClient().decr",
      kind: "db-write"
    },
    {
      api: "createClient().decrBy",
      kind: "db-write"
    },
    {
      api: "createClient().hSet",
      kind: "db-write"
    },
    {
      api: "createClient().hIncrBy",
      kind: "db-write"
    },
    {
      api: "createClient().lPush",
      kind: "db-write"
    },
    {
      api: "createClient().rPush",
      kind: "db-write"
    },
    {
      api: "createClient().lSet",
      kind: "db-write"
    },
    {
      api: "createClient().sAdd",
      kind: "db-write"
    },
    {
      api: "createClient().zAdd",
      kind: "db-write"
    },
    {
      api: "createClient().zIncrBy",
      kind: "db-write"
    },
    {
      api: "createClient().expire",
      kind: "db-write"
    },
    {
      api: "createClient().pExpire",
      kind: "db-write"
    },
    {
      api: "createClient().persist",
      kind: "db-write"
    },
    {
      api: "createClient().rename",
      kind: "db-write"
    },
    {
      api: "createClient().publish",
      kind: "db-write"
    },
    {
      api: "createClient().xAdd",
      kind: "db-write"
    },
    {
      api: "createClient().getSet",
      kind: "db-write"
    },
    {
      api: "createClient().json.set",
      kind: "db-write"
    },
    {
      api: "createClient().json.merge",
      kind: "db-write"
    },
    {
      api: "createClient().json.mSet",
      kind: "db-write"
    },
    {
      api: "createClient().del",
      kind: "db-delete"
    },
    {
      api: "createClient().unlink",
      kind: "db-delete"
    },
    {
      api: "createClient().hDel",
      kind: "db-delete"
    },
    {
      api: "createClient().sRem",
      kind: "db-delete"
    },
    {
      api: "createClient().zRem",
      kind: "db-delete"
    },
    {
      api: "createClient().lPop",
      kind: "db-delete"
    },
    {
      api: "createClient().rPop",
      kind: "db-delete"
    },
    {
      api: "createClient().lRem",
      kind: "db-delete"
    },
    {
      api: "createClient().flushDb",
      kind: "db-delete"
    },
    {
      api: "createClient().flushAll",
      kind: "db-delete"
    },
    {
      api: "createClient().getDel",
      kind: "db-delete"
    },
    {
      api: "createClient().json.del",
      kind: "db-delete"
    },
    {
      api: "createClient().json.forget",
      kind: "db-delete"
    },
    {
      api: "createClient().json.clear",
      kind: "db-delete"
    },
    {
      api: "createCluster().set",
      kind: "db-write"
    },
    {
      api: "createCluster().setEx",
      kind: "db-write"
    },
    {
      api: "createCluster().setNX",
      kind: "db-write"
    },
    {
      api: "createCluster().mSet",
      kind: "db-write"
    },
    {
      api: "createCluster().append",
      kind: "db-write"
    },
    {
      api: "createCluster().incr",
      kind: "db-write"
    },
    {
      api: "createCluster().incrBy",
      kind: "db-write"
    },
    {
      api: "createCluster().decr",
      kind: "db-write"
    },
    {
      api: "createCluster().decrBy",
      kind: "db-write"
    },
    {
      api: "createCluster().hSet",
      kind: "db-write"
    },
    {
      api: "createCluster().hIncrBy",
      kind: "db-write"
    },
    {
      api: "createCluster().lPush",
      kind: "db-write"
    },
    {
      api: "createCluster().rPush",
      kind: "db-write"
    },
    {
      api: "createCluster().lSet",
      kind: "db-write"
    },
    {
      api: "createCluster().sAdd",
      kind: "db-write"
    },
    {
      api: "createCluster().zAdd",
      kind: "db-write"
    },
    {
      api: "createCluster().zIncrBy",
      kind: "db-write"
    },
    {
      api: "createCluster().expire",
      kind: "db-write"
    },
    {
      api: "createCluster().pExpire",
      kind: "db-write"
    },
    {
      api: "createCluster().persist",
      kind: "db-write"
    },
    {
      api: "createCluster().rename",
      kind: "db-write"
    },
    {
      api: "createCluster().publish",
      kind: "db-write"
    },
    {
      api: "createCluster().xAdd",
      kind: "db-write"
    },
    {
      api: "createCluster().getSet",
      kind: "db-write"
    },
    {
      api: "createCluster().json.set",
      kind: "db-write"
    },
    {
      api: "createCluster().json.merge",
      kind: "db-write"
    },
    {
      api: "createCluster().json.mSet",
      kind: "db-write"
    },
    {
      api: "createCluster().del",
      kind: "db-delete"
    },
    {
      api: "createCluster().unlink",
      kind: "db-delete"
    },
    {
      api: "createCluster().hDel",
      kind: "db-delete"
    },
    {
      api: "createCluster().sRem",
      kind: "db-delete"
    },
    {
      api: "createCluster().zRem",
      kind: "db-delete"
    },
    {
      api: "createCluster().lPop",
      kind: "db-delete"
    },
    {
      api: "createCluster().rPop",
      kind: "db-delete"
    },
    {
      api: "createCluster().lRem",
      kind: "db-delete"
    },
    {
      api: "createCluster().flushDb",
      kind: "db-delete"
    },
    {
      api: "createCluster().flushAll",
      kind: "db-delete"
    },
    {
      api: "createCluster().getDel",
      kind: "db-delete"
    },
    {
      api: "createCluster().json.del",
      kind: "db-delete"
    },
    {
      api: "createCluster().json.forget",
      kind: "db-delete"
    },
    {
      api: "createCluster().json.clear",
      kind: "db-delete"
    },
    {
      api: "createClient().multi().set",
      kind: "db-write"
    },
    {
      api: "createClient().multi().setEx",
      kind: "db-write"
    },
    {
      api: "createClient().multi().setNX",
      kind: "db-write"
    },
    {
      api: "createClient().multi().mSet",
      kind: "db-write"
    },
    {
      api: "createClient().multi().append",
      kind: "db-write"
    },
    {
      api: "createClient().multi().incr",
      kind: "db-write"
    },
    {
      api: "createClient().multi().incrBy",
      kind: "db-write"
    },
    {
      api: "createClient().multi().decr",
      kind: "db-write"
    },
    {
      api: "createClient().multi().decrBy",
      kind: "db-write"
    },
    {
      api: "createClient().multi().hSet",
      kind: "db-write"
    },
    {
      api: "createClient().multi().hIncrBy",
      kind: "db-write"
    },
    {
      api: "createClient().multi().lPush",
      kind: "db-write"
    },
    {
      api: "createClient().multi().rPush",
      kind: "db-write"
    },
    {
      api: "createClient().multi().lSet",
      kind: "db-write"
    },
    {
      api: "createClient().multi().sAdd",
      kind: "db-write"
    },
    {
      api: "createClient().multi().zAdd",
      kind: "db-write"
    },
    {
      api: "createClient().multi().zIncrBy",
      kind: "db-write"
    },
    {
      api: "createClient().multi().expire",
      kind: "db-write"
    },
    {
      api: "createClient().multi().pExpire",
      kind: "db-write"
    },
    {
      api: "createClient().multi().persist",
      kind: "db-write"
    },
    {
      api: "createClient().multi().rename",
      kind: "db-write"
    },
    {
      api: "createClient().multi().publish",
      kind: "db-write"
    },
    {
      api: "createClient().multi().xAdd",
      kind: "db-write"
    },
    {
      api: "createClient().multi().getSet",
      kind: "db-write"
    },
    {
      api: "createClient().multi().json.set",
      kind: "db-write"
    },
    {
      api: "createClient().multi().json.merge",
      kind: "db-write"
    },
    {
      api: "createClient().multi().json.mSet",
      kind: "db-write"
    },
    {
      api: "createClient().multi().del",
      kind: "db-delete"
    },
    {
      api: "createClient().multi().unlink",
      kind: "db-delete"
    },
    {
      api: "createClient().multi().hDel",
      kind: "db-delete"
    },
    {
      api: "createClient().multi().sRem",
      kind: "db-delete"
    },
    {
      api: "createClient().multi().zRem",
      kind: "db-delete"
    },
    {
      api: "createClient().multi().lPop",
      kind: "db-delete"
    },
    {
      api: "createClient().multi().rPop",
      kind: "db-delete"
    },
    {
      api: "createClient().multi().lRem",
      kind: "db-delete"
    },
    {
      api: "createClient().multi().flushDb",
      kind: "db-delete"
    },
    {
      api: "createClient().multi().flushAll",
      kind: "db-delete"
    },
    {
      api: "createClient().multi().getDel",
      kind: "db-delete"
    },
    {
      api: "createClient().multi().json.del",
      kind: "db-delete"
    },
    {
      api: "createClient().multi().json.forget",
      kind: "db-delete"
    },
    {
      api: "createClient().multi().json.clear",
      kind: "db-delete"
    },
    {
      api: "createClientPool().set",
      kind: "db-write"
    },
    {
      api: "createClientPool().setEx",
      kind: "db-write"
    },
    {
      api: "createClientPool().setNX",
      kind: "db-write"
    },
    {
      api: "createClientPool().mSet",
      kind: "db-write"
    },
    {
      api: "createClientPool().append",
      kind: "db-write"
    },
    {
      api: "createClientPool().incr",
      kind: "db-write"
    },
    {
      api: "createClientPool().incrBy",
      kind: "db-write"
    },
    {
      api: "createClientPool().decr",
      kind: "db-write"
    },
    {
      api: "createClientPool().decrBy",
      kind: "db-write"
    },
    {
      api: "createClientPool().hSet",
      kind: "db-write"
    },
    {
      api: "createClientPool().hIncrBy",
      kind: "db-write"
    },
    {
      api: "createClientPool().lPush",
      kind: "db-write"
    },
    {
      api: "createClientPool().rPush",
      kind: "db-write"
    },
    {
      api: "createClientPool().lSet",
      kind: "db-write"
    },
    {
      api: "createClientPool().sAdd",
      kind: "db-write"
    },
    {
      api: "createClientPool().zAdd",
      kind: "db-write"
    },
    {
      api: "createClientPool().zIncrBy",
      kind: "db-write"
    },
    {
      api: "createClientPool().expire",
      kind: "db-write"
    },
    {
      api: "createClientPool().pExpire",
      kind: "db-write"
    },
    {
      api: "createClientPool().persist",
      kind: "db-write"
    },
    {
      api: "createClientPool().rename",
      kind: "db-write"
    },
    {
      api: "createClientPool().publish",
      kind: "db-write"
    },
    {
      api: "createClientPool().xAdd",
      kind: "db-write"
    },
    {
      api: "createClientPool().getSet",
      kind: "db-write"
    },
    {
      api: "createClientPool().json.set",
      kind: "db-write"
    },
    {
      api: "createClientPool().json.merge",
      kind: "db-write"
    },
    {
      api: "createClientPool().json.mSet",
      kind: "db-write"
    },
    {
      api: "createClientPool().del",
      kind: "db-delete"
    },
    {
      api: "createClientPool().unlink",
      kind: "db-delete"
    },
    {
      api: "createClientPool().hDel",
      kind: "db-delete"
    },
    {
      api: "createClientPool().sRem",
      kind: "db-delete"
    },
    {
      api: "createClientPool().zRem",
      kind: "db-delete"
    },
    {
      api: "createClientPool().lPop",
      kind: "db-delete"
    },
    {
      api: "createClientPool().rPop",
      kind: "db-delete"
    },
    {
      api: "createClientPool().lRem",
      kind: "db-delete"
    },
    {
      api: "createClientPool().flushDb",
      kind: "db-delete"
    },
    {
      api: "createClientPool().flushAll",
      kind: "db-delete"
    },
    {
      api: "createClientPool().getDel",
      kind: "db-delete"
    },
    {
      api: "createClientPool().json.del",
      kind: "db-delete"
    },
    {
      api: "createClientPool().json.forget",
      kind: "db-delete"
    },
    {
      api: "createClientPool().json.clear",
      kind: "db-delete"
    },
    {
      api: "createSentinel().set",
      kind: "db-write"
    },
    {
      api: "createSentinel().setEx",
      kind: "db-write"
    },
    {
      api: "createSentinel().setNX",
      kind: "db-write"
    },
    {
      api: "createSentinel().mSet",
      kind: "db-write"
    },
    {
      api: "createSentinel().append",
      kind: "db-write"
    },
    {
      api: "createSentinel().incr",
      kind: "db-write"
    },
    {
      api: "createSentinel().incrBy",
      kind: "db-write"
    },
    {
      api: "createSentinel().decr",
      kind: "db-write"
    },
    {
      api: "createSentinel().decrBy",
      kind: "db-write"
    },
    {
      api: "createSentinel().hSet",
      kind: "db-write"
    },
    {
      api: "createSentinel().hIncrBy",
      kind: "db-write"
    },
    {
      api: "createSentinel().lPush",
      kind: "db-write"
    },
    {
      api: "createSentinel().rPush",
      kind: "db-write"
    },
    {
      api: "createSentinel().lSet",
      kind: "db-write"
    },
    {
      api: "createSentinel().sAdd",
      kind: "db-write"
    },
    {
      api: "createSentinel().zAdd",
      kind: "db-write"
    },
    {
      api: "createSentinel().zIncrBy",
      kind: "db-write"
    },
    {
      api: "createSentinel().expire",
      kind: "db-write"
    },
    {
      api: "createSentinel().pExpire",
      kind: "db-write"
    },
    {
      api: "createSentinel().persist",
      kind: "db-write"
    },
    {
      api: "createSentinel().rename",
      kind: "db-write"
    },
    {
      api: "createSentinel().publish",
      kind: "db-write"
    },
    {
      api: "createSentinel().xAdd",
      kind: "db-write"
    },
    {
      api: "createSentinel().getSet",
      kind: "db-write"
    },
    {
      api: "createSentinel().json.set",
      kind: "db-write"
    },
    {
      api: "createSentinel().json.merge",
      kind: "db-write"
    },
    {
      api: "createSentinel().json.mSet",
      kind: "db-write"
    },
    {
      api: "createSentinel().del",
      kind: "db-delete"
    },
    {
      api: "createSentinel().unlink",
      kind: "db-delete"
    },
    {
      api: "createSentinel().hDel",
      kind: "db-delete"
    },
    {
      api: "createSentinel().sRem",
      kind: "db-delete"
    },
    {
      api: "createSentinel().zRem",
      kind: "db-delete"
    },
    {
      api: "createSentinel().lPop",
      kind: "db-delete"
    },
    {
      api: "createSentinel().rPop",
      kind: "db-delete"
    },
    {
      api: "createSentinel().lRem",
      kind: "db-delete"
    },
    {
      api: "createSentinel().flushDb",
      kind: "db-delete"
    },
    {
      api: "createSentinel().flushAll",
      kind: "db-delete"
    },
    {
      api: "createSentinel().getDel",
      kind: "db-delete"
    },
    {
      api: "createSentinel().json.del",
      kind: "db-delete"
    },
    {
      api: "createSentinel().json.forget",
      kind: "db-delete"
    },
    {
      api: "createSentinel().json.clear",
      kind: "db-delete"
    }
  ],
  sinks: [
    {
      api: "createClient().eval",
      kind: "code",
      args: [
        0
      ]
    },
    {
      api: "createClient().sendCommand",
      kind: "code",
      args: [
        0
      ],
      note: "the array's first element names the command"
    }
  ],
  inert: [
    "createClient",
    "createCluster",
    "createClientPool",
    "createSentinel",
    "createClient().connect",
    "createClient().on",
    "createClient().quit",
    "createClient().close",
    "createClient().destroy"
  ]
};

/**
 * node-redis. Commands are camel-case methods of a client from `createClient()`, `createCluster()`,
 * `createClientPool()` or `createSentinel()`. `set`, `hSet`, `lPush`, `sAdd`, `zAdd` and their relatives write;
 * `del`, `unlink`, `hDel`, `sRem`, `flushDb` delete.
 */
export function redis() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default redis;
