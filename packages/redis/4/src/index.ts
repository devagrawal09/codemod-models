import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "redis",
    ecosystem: "npm",
    modules: [
      "redis",
      "@redis/client"
    ],
    modeledFor: "4.x"
  },
  types: {
    "createClient()": [
      "RedisClientType"
    ],
    "createCluster()": [
      "RedisClusterType"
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
      api: "createClient().SET",
      kind: "db-write"
    },
    {
      api: "createClient().SETEX",
      kind: "db-write"
    },
    {
      api: "createClient().SETNX",
      kind: "db-write"
    },
    {
      api: "createClient().MSET",
      kind: "db-write"
    },
    {
      api: "createClient().APPEND",
      kind: "db-write"
    },
    {
      api: "createClient().INCR",
      kind: "db-write"
    },
    {
      api: "createClient().INCRBY",
      kind: "db-write"
    },
    {
      api: "createClient().DECR",
      kind: "db-write"
    },
    {
      api: "createClient().DECRBY",
      kind: "db-write"
    },
    {
      api: "createClient().HSET",
      kind: "db-write"
    },
    {
      api: "createClient().HINCRBY",
      kind: "db-write"
    },
    {
      api: "createClient().LPUSH",
      kind: "db-write"
    },
    {
      api: "createClient().RPUSH",
      kind: "db-write"
    },
    {
      api: "createClient().LSET",
      kind: "db-write"
    },
    {
      api: "createClient().SADD",
      kind: "db-write"
    },
    {
      api: "createClient().ZADD",
      kind: "db-write"
    },
    {
      api: "createClient().ZINCRBY",
      kind: "db-write"
    },
    {
      api: "createClient().EXPIRE",
      kind: "db-write"
    },
    {
      api: "createClient().PEXPIRE",
      kind: "db-write"
    },
    {
      api: "createClient().PERSIST",
      kind: "db-write"
    },
    {
      api: "createClient().RENAME",
      kind: "db-write"
    },
    {
      api: "createClient().PUBLISH",
      kind: "db-write"
    },
    {
      api: "createClient().XADD",
      kind: "db-write"
    },
    {
      api: "createClient().GETSET",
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
      api: "createClient().DEL",
      kind: "db-delete"
    },
    {
      api: "createClient().UNLINK",
      kind: "db-delete"
    },
    {
      api: "createClient().HDEL",
      kind: "db-delete"
    },
    {
      api: "createClient().SREM",
      kind: "db-delete"
    },
    {
      api: "createClient().ZREM",
      kind: "db-delete"
    },
    {
      api: "createClient().LPOP",
      kind: "db-delete"
    },
    {
      api: "createClient().RPOP",
      kind: "db-delete"
    },
    {
      api: "createClient().LREM",
      kind: "db-delete"
    },
    {
      api: "createClient().FLUSHDB",
      kind: "db-delete"
    },
    {
      api: "createClient().FLUSHALL",
      kind: "db-delete"
    },
    {
      api: "createClient().GETDEL",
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
      api: "createCluster().SET",
      kind: "db-write"
    },
    {
      api: "createCluster().SETEX",
      kind: "db-write"
    },
    {
      api: "createCluster().SETNX",
      kind: "db-write"
    },
    {
      api: "createCluster().MSET",
      kind: "db-write"
    },
    {
      api: "createCluster().APPEND",
      kind: "db-write"
    },
    {
      api: "createCluster().INCR",
      kind: "db-write"
    },
    {
      api: "createCluster().INCRBY",
      kind: "db-write"
    },
    {
      api: "createCluster().DECR",
      kind: "db-write"
    },
    {
      api: "createCluster().DECRBY",
      kind: "db-write"
    },
    {
      api: "createCluster().HSET",
      kind: "db-write"
    },
    {
      api: "createCluster().HINCRBY",
      kind: "db-write"
    },
    {
      api: "createCluster().LPUSH",
      kind: "db-write"
    },
    {
      api: "createCluster().RPUSH",
      kind: "db-write"
    },
    {
      api: "createCluster().LSET",
      kind: "db-write"
    },
    {
      api: "createCluster().SADD",
      kind: "db-write"
    },
    {
      api: "createCluster().ZADD",
      kind: "db-write"
    },
    {
      api: "createCluster().ZINCRBY",
      kind: "db-write"
    },
    {
      api: "createCluster().EXPIRE",
      kind: "db-write"
    },
    {
      api: "createCluster().PEXPIRE",
      kind: "db-write"
    },
    {
      api: "createCluster().PERSIST",
      kind: "db-write"
    },
    {
      api: "createCluster().RENAME",
      kind: "db-write"
    },
    {
      api: "createCluster().PUBLISH",
      kind: "db-write"
    },
    {
      api: "createCluster().XADD",
      kind: "db-write"
    },
    {
      api: "createCluster().GETSET",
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
      api: "createCluster().DEL",
      kind: "db-delete"
    },
    {
      api: "createCluster().UNLINK",
      kind: "db-delete"
    },
    {
      api: "createCluster().HDEL",
      kind: "db-delete"
    },
    {
      api: "createCluster().SREM",
      kind: "db-delete"
    },
    {
      api: "createCluster().ZREM",
      kind: "db-delete"
    },
    {
      api: "createCluster().LPOP",
      kind: "db-delete"
    },
    {
      api: "createCluster().RPOP",
      kind: "db-delete"
    },
    {
      api: "createCluster().LREM",
      kind: "db-delete"
    },
    {
      api: "createCluster().FLUSHDB",
      kind: "db-delete"
    },
    {
      api: "createCluster().FLUSHALL",
      kind: "db-delete"
    },
    {
      api: "createCluster().GETDEL",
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
      api: "createClient().multi().SET",
      kind: "db-write"
    },
    {
      api: "createClient().multi().SETEX",
      kind: "db-write"
    },
    {
      api: "createClient().multi().SETNX",
      kind: "db-write"
    },
    {
      api: "createClient().multi().MSET",
      kind: "db-write"
    },
    {
      api: "createClient().multi().APPEND",
      kind: "db-write"
    },
    {
      api: "createClient().multi().INCR",
      kind: "db-write"
    },
    {
      api: "createClient().multi().INCRBY",
      kind: "db-write"
    },
    {
      api: "createClient().multi().DECR",
      kind: "db-write"
    },
    {
      api: "createClient().multi().DECRBY",
      kind: "db-write"
    },
    {
      api: "createClient().multi().HSET",
      kind: "db-write"
    },
    {
      api: "createClient().multi().HINCRBY",
      kind: "db-write"
    },
    {
      api: "createClient().multi().LPUSH",
      kind: "db-write"
    },
    {
      api: "createClient().multi().RPUSH",
      kind: "db-write"
    },
    {
      api: "createClient().multi().LSET",
      kind: "db-write"
    },
    {
      api: "createClient().multi().SADD",
      kind: "db-write"
    },
    {
      api: "createClient().multi().ZADD",
      kind: "db-write"
    },
    {
      api: "createClient().multi().ZINCRBY",
      kind: "db-write"
    },
    {
      api: "createClient().multi().EXPIRE",
      kind: "db-write"
    },
    {
      api: "createClient().multi().PEXPIRE",
      kind: "db-write"
    },
    {
      api: "createClient().multi().PERSIST",
      kind: "db-write"
    },
    {
      api: "createClient().multi().RENAME",
      kind: "db-write"
    },
    {
      api: "createClient().multi().PUBLISH",
      kind: "db-write"
    },
    {
      api: "createClient().multi().XADD",
      kind: "db-write"
    },
    {
      api: "createClient().multi().GETSET",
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
      api: "createClient().multi().DEL",
      kind: "db-delete"
    },
    {
      api: "createClient().multi().UNLINK",
      kind: "db-delete"
    },
    {
      api: "createClient().multi().HDEL",
      kind: "db-delete"
    },
    {
      api: "createClient().multi().SREM",
      kind: "db-delete"
    },
    {
      api: "createClient().multi().ZREM",
      kind: "db-delete"
    },
    {
      api: "createClient().multi().LPOP",
      kind: "db-delete"
    },
    {
      api: "createClient().multi().RPOP",
      kind: "db-delete"
    },
    {
      api: "createClient().multi().LREM",
      kind: "db-delete"
    },
    {
      api: "createClient().multi().FLUSHDB",
      kind: "db-delete"
    },
    {
      api: "createClient().multi().FLUSHALL",
      kind: "db-delete"
    },
    {
      api: "createClient().multi().GETDEL",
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
      api: "createClient().EVAL",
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
    "createClient().connect",
    "createClient().on",
    "createClient().quit",
    "createClient().disconnect"
  ]
};

/**
 * node-redis 4. Commands are methods of a client from `createClient()` or `createCluster()`, under their camel-case
 * names (`hSet`) and their raw names (`HSET`). `set`, `hSet`, `lPush`, `sAdd`, `zAdd` and their relatives write;
 * `del`, `unlink`, `hDel`, `sRem`, `flushDb` delete.
 */
export function redis() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default redis;
