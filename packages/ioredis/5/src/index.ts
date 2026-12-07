import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "ioredis",
    ecosystem: "npm",
    modules: [
      "ioredis"
    ],
    modeledFor: "5.x"
  },
  types: {
    "default()": [
      "Redis",
      "Cluster"
    ],
    "Redis()": [
      "Redis"
    ],
    "Cluster()": [
      "Cluster"
    ]
  },
  actions: [
    {
      api: "default().set",
      kind: "db-write"
    },
    {
      api: "default().setex",
      kind: "db-write"
    },
    {
      api: "default().setnx",
      kind: "db-write"
    },
    {
      api: "default().mset",
      kind: "db-write"
    },
    {
      api: "default().append",
      kind: "db-write"
    },
    {
      api: "default().incr",
      kind: "db-write"
    },
    {
      api: "default().incrby",
      kind: "db-write"
    },
    {
      api: "default().decr",
      kind: "db-write"
    },
    {
      api: "default().decrby",
      kind: "db-write"
    },
    {
      api: "default().hset",
      kind: "db-write"
    },
    {
      api: "default().hmset",
      kind: "db-write"
    },
    {
      api: "default().hincrby",
      kind: "db-write"
    },
    {
      api: "default().lpush",
      kind: "db-write"
    },
    {
      api: "default().rpush",
      kind: "db-write"
    },
    {
      api: "default().lset",
      kind: "db-write"
    },
    {
      api: "default().sadd",
      kind: "db-write"
    },
    {
      api: "default().zadd",
      kind: "db-write"
    },
    {
      api: "default().zincrby",
      kind: "db-write"
    },
    {
      api: "default().expire",
      kind: "db-write"
    },
    {
      api: "default().pexpire",
      kind: "db-write"
    },
    {
      api: "default().persist",
      kind: "db-write"
    },
    {
      api: "default().rename",
      kind: "db-write"
    },
    {
      api: "default().publish",
      kind: "db-write"
    },
    {
      api: "default().xadd",
      kind: "db-write"
    },
    {
      api: "default().getset",
      kind: "db-write"
    },
    {
      api: "default().del",
      kind: "db-delete"
    },
    {
      api: "default().unlink",
      kind: "db-delete"
    },
    {
      api: "default().hdel",
      kind: "db-delete"
    },
    {
      api: "default().srem",
      kind: "db-delete"
    },
    {
      api: "default().zrem",
      kind: "db-delete"
    },
    {
      api: "default().lpop",
      kind: "db-delete"
    },
    {
      api: "default().rpop",
      kind: "db-delete"
    },
    {
      api: "default().lrem",
      kind: "db-delete"
    },
    {
      api: "default().flushdb",
      kind: "db-delete"
    },
    {
      api: "default().flushall",
      kind: "db-delete"
    },
    {
      api: "default().getdel",
      kind: "db-delete"
    },
    {
      api: "Redis().set",
      kind: "db-write"
    },
    {
      api: "Redis().setex",
      kind: "db-write"
    },
    {
      api: "Redis().setnx",
      kind: "db-write"
    },
    {
      api: "Redis().mset",
      kind: "db-write"
    },
    {
      api: "Redis().append",
      kind: "db-write"
    },
    {
      api: "Redis().incr",
      kind: "db-write"
    },
    {
      api: "Redis().incrby",
      kind: "db-write"
    },
    {
      api: "Redis().decr",
      kind: "db-write"
    },
    {
      api: "Redis().decrby",
      kind: "db-write"
    },
    {
      api: "Redis().hset",
      kind: "db-write"
    },
    {
      api: "Redis().hmset",
      kind: "db-write"
    },
    {
      api: "Redis().hincrby",
      kind: "db-write"
    },
    {
      api: "Redis().lpush",
      kind: "db-write"
    },
    {
      api: "Redis().rpush",
      kind: "db-write"
    },
    {
      api: "Redis().lset",
      kind: "db-write"
    },
    {
      api: "Redis().sadd",
      kind: "db-write"
    },
    {
      api: "Redis().zadd",
      kind: "db-write"
    },
    {
      api: "Redis().zincrby",
      kind: "db-write"
    },
    {
      api: "Redis().expire",
      kind: "db-write"
    },
    {
      api: "Redis().pexpire",
      kind: "db-write"
    },
    {
      api: "Redis().persist",
      kind: "db-write"
    },
    {
      api: "Redis().rename",
      kind: "db-write"
    },
    {
      api: "Redis().publish",
      kind: "db-write"
    },
    {
      api: "Redis().xadd",
      kind: "db-write"
    },
    {
      api: "Redis().getset",
      kind: "db-write"
    },
    {
      api: "Redis().del",
      kind: "db-delete"
    },
    {
      api: "Redis().unlink",
      kind: "db-delete"
    },
    {
      api: "Redis().hdel",
      kind: "db-delete"
    },
    {
      api: "Redis().srem",
      kind: "db-delete"
    },
    {
      api: "Redis().zrem",
      kind: "db-delete"
    },
    {
      api: "Redis().lpop",
      kind: "db-delete"
    },
    {
      api: "Redis().rpop",
      kind: "db-delete"
    },
    {
      api: "Redis().lrem",
      kind: "db-delete"
    },
    {
      api: "Redis().flushdb",
      kind: "db-delete"
    },
    {
      api: "Redis().flushall",
      kind: "db-delete"
    },
    {
      api: "Redis().getdel",
      kind: "db-delete"
    },
    {
      api: "Cluster().set",
      kind: "db-write"
    },
    {
      api: "Cluster().setex",
      kind: "db-write"
    },
    {
      api: "Cluster().setnx",
      kind: "db-write"
    },
    {
      api: "Cluster().mset",
      kind: "db-write"
    },
    {
      api: "Cluster().append",
      kind: "db-write"
    },
    {
      api: "Cluster().incr",
      kind: "db-write"
    },
    {
      api: "Cluster().incrby",
      kind: "db-write"
    },
    {
      api: "Cluster().decr",
      kind: "db-write"
    },
    {
      api: "Cluster().decrby",
      kind: "db-write"
    },
    {
      api: "Cluster().hset",
      kind: "db-write"
    },
    {
      api: "Cluster().hmset",
      kind: "db-write"
    },
    {
      api: "Cluster().hincrby",
      kind: "db-write"
    },
    {
      api: "Cluster().lpush",
      kind: "db-write"
    },
    {
      api: "Cluster().rpush",
      kind: "db-write"
    },
    {
      api: "Cluster().lset",
      kind: "db-write"
    },
    {
      api: "Cluster().sadd",
      kind: "db-write"
    },
    {
      api: "Cluster().zadd",
      kind: "db-write"
    },
    {
      api: "Cluster().zincrby",
      kind: "db-write"
    },
    {
      api: "Cluster().expire",
      kind: "db-write"
    },
    {
      api: "Cluster().pexpire",
      kind: "db-write"
    },
    {
      api: "Cluster().persist",
      kind: "db-write"
    },
    {
      api: "Cluster().rename",
      kind: "db-write"
    },
    {
      api: "Cluster().publish",
      kind: "db-write"
    },
    {
      api: "Cluster().xadd",
      kind: "db-write"
    },
    {
      api: "Cluster().getset",
      kind: "db-write"
    },
    {
      api: "Cluster().del",
      kind: "db-delete"
    },
    {
      api: "Cluster().unlink",
      kind: "db-delete"
    },
    {
      api: "Cluster().hdel",
      kind: "db-delete"
    },
    {
      api: "Cluster().srem",
      kind: "db-delete"
    },
    {
      api: "Cluster().zrem",
      kind: "db-delete"
    },
    {
      api: "Cluster().lpop",
      kind: "db-delete"
    },
    {
      api: "Cluster().rpop",
      kind: "db-delete"
    },
    {
      api: "Cluster().lrem",
      kind: "db-delete"
    },
    {
      api: "Cluster().flushdb",
      kind: "db-delete"
    },
    {
      api: "Cluster().flushall",
      kind: "db-delete"
    },
    {
      api: "Cluster().getdel",
      kind: "db-delete"
    },
    {
      api: "default().pipeline().set",
      kind: "db-write"
    },
    {
      api: "default().pipeline().setex",
      kind: "db-write"
    },
    {
      api: "default().pipeline().setnx",
      kind: "db-write"
    },
    {
      api: "default().pipeline().mset",
      kind: "db-write"
    },
    {
      api: "default().pipeline().append",
      kind: "db-write"
    },
    {
      api: "default().pipeline().incr",
      kind: "db-write"
    },
    {
      api: "default().pipeline().incrby",
      kind: "db-write"
    },
    {
      api: "default().pipeline().decr",
      kind: "db-write"
    },
    {
      api: "default().pipeline().decrby",
      kind: "db-write"
    },
    {
      api: "default().pipeline().hset",
      kind: "db-write"
    },
    {
      api: "default().pipeline().hmset",
      kind: "db-write"
    },
    {
      api: "default().pipeline().hincrby",
      kind: "db-write"
    },
    {
      api: "default().pipeline().lpush",
      kind: "db-write"
    },
    {
      api: "default().pipeline().rpush",
      kind: "db-write"
    },
    {
      api: "default().pipeline().lset",
      kind: "db-write"
    },
    {
      api: "default().pipeline().sadd",
      kind: "db-write"
    },
    {
      api: "default().pipeline().zadd",
      kind: "db-write"
    },
    {
      api: "default().pipeline().zincrby",
      kind: "db-write"
    },
    {
      api: "default().pipeline().expire",
      kind: "db-write"
    },
    {
      api: "default().pipeline().pexpire",
      kind: "db-write"
    },
    {
      api: "default().pipeline().persist",
      kind: "db-write"
    },
    {
      api: "default().pipeline().rename",
      kind: "db-write"
    },
    {
      api: "default().pipeline().publish",
      kind: "db-write"
    },
    {
      api: "default().pipeline().xadd",
      kind: "db-write"
    },
    {
      api: "default().pipeline().getset",
      kind: "db-write"
    },
    {
      api: "default().pipeline().del",
      kind: "db-delete"
    },
    {
      api: "default().pipeline().unlink",
      kind: "db-delete"
    },
    {
      api: "default().pipeline().hdel",
      kind: "db-delete"
    },
    {
      api: "default().pipeline().srem",
      kind: "db-delete"
    },
    {
      api: "default().pipeline().zrem",
      kind: "db-delete"
    },
    {
      api: "default().pipeline().lpop",
      kind: "db-delete"
    },
    {
      api: "default().pipeline().rpop",
      kind: "db-delete"
    },
    {
      api: "default().pipeline().lrem",
      kind: "db-delete"
    },
    {
      api: "default().pipeline().flushdb",
      kind: "db-delete"
    },
    {
      api: "default().pipeline().flushall",
      kind: "db-delete"
    },
    {
      api: "default().pipeline().getdel",
      kind: "db-delete"
    },
    {
      api: "default().multi().set",
      kind: "db-write"
    },
    {
      api: "default().multi().setex",
      kind: "db-write"
    },
    {
      api: "default().multi().setnx",
      kind: "db-write"
    },
    {
      api: "default().multi().mset",
      kind: "db-write"
    },
    {
      api: "default().multi().append",
      kind: "db-write"
    },
    {
      api: "default().multi().incr",
      kind: "db-write"
    },
    {
      api: "default().multi().incrby",
      kind: "db-write"
    },
    {
      api: "default().multi().decr",
      kind: "db-write"
    },
    {
      api: "default().multi().decrby",
      kind: "db-write"
    },
    {
      api: "default().multi().hset",
      kind: "db-write"
    },
    {
      api: "default().multi().hmset",
      kind: "db-write"
    },
    {
      api: "default().multi().hincrby",
      kind: "db-write"
    },
    {
      api: "default().multi().lpush",
      kind: "db-write"
    },
    {
      api: "default().multi().rpush",
      kind: "db-write"
    },
    {
      api: "default().multi().lset",
      kind: "db-write"
    },
    {
      api: "default().multi().sadd",
      kind: "db-write"
    },
    {
      api: "default().multi().zadd",
      kind: "db-write"
    },
    {
      api: "default().multi().zincrby",
      kind: "db-write"
    },
    {
      api: "default().multi().expire",
      kind: "db-write"
    },
    {
      api: "default().multi().pexpire",
      kind: "db-write"
    },
    {
      api: "default().multi().persist",
      kind: "db-write"
    },
    {
      api: "default().multi().rename",
      kind: "db-write"
    },
    {
      api: "default().multi().publish",
      kind: "db-write"
    },
    {
      api: "default().multi().xadd",
      kind: "db-write"
    },
    {
      api: "default().multi().getset",
      kind: "db-write"
    },
    {
      api: "default().multi().del",
      kind: "db-delete"
    },
    {
      api: "default().multi().unlink",
      kind: "db-delete"
    },
    {
      api: "default().multi().hdel",
      kind: "db-delete"
    },
    {
      api: "default().multi().srem",
      kind: "db-delete"
    },
    {
      api: "default().multi().zrem",
      kind: "db-delete"
    },
    {
      api: "default().multi().lpop",
      kind: "db-delete"
    },
    {
      api: "default().multi().rpop",
      kind: "db-delete"
    },
    {
      api: "default().multi().lrem",
      kind: "db-delete"
    },
    {
      api: "default().multi().flushdb",
      kind: "db-delete"
    },
    {
      api: "default().multi().flushall",
      kind: "db-delete"
    },
    {
      api: "default().multi().getdel",
      kind: "db-delete"
    },
    {
      api: "Redis().pipeline().set",
      kind: "db-write"
    },
    {
      api: "Redis().pipeline().setex",
      kind: "db-write"
    },
    {
      api: "Redis().pipeline().setnx",
      kind: "db-write"
    },
    {
      api: "Redis().pipeline().mset",
      kind: "db-write"
    },
    {
      api: "Redis().pipeline().append",
      kind: "db-write"
    },
    {
      api: "Redis().pipeline().incr",
      kind: "db-write"
    },
    {
      api: "Redis().pipeline().incrby",
      kind: "db-write"
    },
    {
      api: "Redis().pipeline().decr",
      kind: "db-write"
    },
    {
      api: "Redis().pipeline().decrby",
      kind: "db-write"
    },
    {
      api: "Redis().pipeline().hset",
      kind: "db-write"
    },
    {
      api: "Redis().pipeline().hmset",
      kind: "db-write"
    },
    {
      api: "Redis().pipeline().hincrby",
      kind: "db-write"
    },
    {
      api: "Redis().pipeline().lpush",
      kind: "db-write"
    },
    {
      api: "Redis().pipeline().rpush",
      kind: "db-write"
    },
    {
      api: "Redis().pipeline().lset",
      kind: "db-write"
    },
    {
      api: "Redis().pipeline().sadd",
      kind: "db-write"
    },
    {
      api: "Redis().pipeline().zadd",
      kind: "db-write"
    },
    {
      api: "Redis().pipeline().zincrby",
      kind: "db-write"
    },
    {
      api: "Redis().pipeline().expire",
      kind: "db-write"
    },
    {
      api: "Redis().pipeline().pexpire",
      kind: "db-write"
    },
    {
      api: "Redis().pipeline().persist",
      kind: "db-write"
    },
    {
      api: "Redis().pipeline().rename",
      kind: "db-write"
    },
    {
      api: "Redis().pipeline().publish",
      kind: "db-write"
    },
    {
      api: "Redis().pipeline().xadd",
      kind: "db-write"
    },
    {
      api: "Redis().pipeline().getset",
      kind: "db-write"
    },
    {
      api: "Redis().pipeline().del",
      kind: "db-delete"
    },
    {
      api: "Redis().pipeline().unlink",
      kind: "db-delete"
    },
    {
      api: "Redis().pipeline().hdel",
      kind: "db-delete"
    },
    {
      api: "Redis().pipeline().srem",
      kind: "db-delete"
    },
    {
      api: "Redis().pipeline().zrem",
      kind: "db-delete"
    },
    {
      api: "Redis().pipeline().lpop",
      kind: "db-delete"
    },
    {
      api: "Redis().pipeline().rpop",
      kind: "db-delete"
    },
    {
      api: "Redis().pipeline().lrem",
      kind: "db-delete"
    },
    {
      api: "Redis().pipeline().flushdb",
      kind: "db-delete"
    },
    {
      api: "Redis().pipeline().flushall",
      kind: "db-delete"
    },
    {
      api: "Redis().pipeline().getdel",
      kind: "db-delete"
    },
    {
      api: "Redis().multi().set",
      kind: "db-write"
    },
    {
      api: "Redis().multi().setex",
      kind: "db-write"
    },
    {
      api: "Redis().multi().setnx",
      kind: "db-write"
    },
    {
      api: "Redis().multi().mset",
      kind: "db-write"
    },
    {
      api: "Redis().multi().append",
      kind: "db-write"
    },
    {
      api: "Redis().multi().incr",
      kind: "db-write"
    },
    {
      api: "Redis().multi().incrby",
      kind: "db-write"
    },
    {
      api: "Redis().multi().decr",
      kind: "db-write"
    },
    {
      api: "Redis().multi().decrby",
      kind: "db-write"
    },
    {
      api: "Redis().multi().hset",
      kind: "db-write"
    },
    {
      api: "Redis().multi().hmset",
      kind: "db-write"
    },
    {
      api: "Redis().multi().hincrby",
      kind: "db-write"
    },
    {
      api: "Redis().multi().lpush",
      kind: "db-write"
    },
    {
      api: "Redis().multi().rpush",
      kind: "db-write"
    },
    {
      api: "Redis().multi().lset",
      kind: "db-write"
    },
    {
      api: "Redis().multi().sadd",
      kind: "db-write"
    },
    {
      api: "Redis().multi().zadd",
      kind: "db-write"
    },
    {
      api: "Redis().multi().zincrby",
      kind: "db-write"
    },
    {
      api: "Redis().multi().expire",
      kind: "db-write"
    },
    {
      api: "Redis().multi().pexpire",
      kind: "db-write"
    },
    {
      api: "Redis().multi().persist",
      kind: "db-write"
    },
    {
      api: "Redis().multi().rename",
      kind: "db-write"
    },
    {
      api: "Redis().multi().publish",
      kind: "db-write"
    },
    {
      api: "Redis().multi().xadd",
      kind: "db-write"
    },
    {
      api: "Redis().multi().getset",
      kind: "db-write"
    },
    {
      api: "Redis().multi().del",
      kind: "db-delete"
    },
    {
      api: "Redis().multi().unlink",
      kind: "db-delete"
    },
    {
      api: "Redis().multi().hdel",
      kind: "db-delete"
    },
    {
      api: "Redis().multi().srem",
      kind: "db-delete"
    },
    {
      api: "Redis().multi().zrem",
      kind: "db-delete"
    },
    {
      api: "Redis().multi().lpop",
      kind: "db-delete"
    },
    {
      api: "Redis().multi().rpop",
      kind: "db-delete"
    },
    {
      api: "Redis().multi().lrem",
      kind: "db-delete"
    },
    {
      api: "Redis().multi().flushdb",
      kind: "db-delete"
    },
    {
      api: "Redis().multi().flushall",
      kind: "db-delete"
    },
    {
      api: "Redis().multi().getdel",
      kind: "db-delete"
    },
    {
      api: "Cluster().pipeline().set",
      kind: "db-write"
    },
    {
      api: "Cluster().pipeline().setex",
      kind: "db-write"
    },
    {
      api: "Cluster().pipeline().setnx",
      kind: "db-write"
    },
    {
      api: "Cluster().pipeline().mset",
      kind: "db-write"
    },
    {
      api: "Cluster().pipeline().append",
      kind: "db-write"
    },
    {
      api: "Cluster().pipeline().incr",
      kind: "db-write"
    },
    {
      api: "Cluster().pipeline().incrby",
      kind: "db-write"
    },
    {
      api: "Cluster().pipeline().decr",
      kind: "db-write"
    },
    {
      api: "Cluster().pipeline().decrby",
      kind: "db-write"
    },
    {
      api: "Cluster().pipeline().hset",
      kind: "db-write"
    },
    {
      api: "Cluster().pipeline().hmset",
      kind: "db-write"
    },
    {
      api: "Cluster().pipeline().hincrby",
      kind: "db-write"
    },
    {
      api: "Cluster().pipeline().lpush",
      kind: "db-write"
    },
    {
      api: "Cluster().pipeline().rpush",
      kind: "db-write"
    },
    {
      api: "Cluster().pipeline().lset",
      kind: "db-write"
    },
    {
      api: "Cluster().pipeline().sadd",
      kind: "db-write"
    },
    {
      api: "Cluster().pipeline().zadd",
      kind: "db-write"
    },
    {
      api: "Cluster().pipeline().zincrby",
      kind: "db-write"
    },
    {
      api: "Cluster().pipeline().expire",
      kind: "db-write"
    },
    {
      api: "Cluster().pipeline().pexpire",
      kind: "db-write"
    },
    {
      api: "Cluster().pipeline().persist",
      kind: "db-write"
    },
    {
      api: "Cluster().pipeline().rename",
      kind: "db-write"
    },
    {
      api: "Cluster().pipeline().publish",
      kind: "db-write"
    },
    {
      api: "Cluster().pipeline().xadd",
      kind: "db-write"
    },
    {
      api: "Cluster().pipeline().getset",
      kind: "db-write"
    },
    {
      api: "Cluster().pipeline().del",
      kind: "db-delete"
    },
    {
      api: "Cluster().pipeline().unlink",
      kind: "db-delete"
    },
    {
      api: "Cluster().pipeline().hdel",
      kind: "db-delete"
    },
    {
      api: "Cluster().pipeline().srem",
      kind: "db-delete"
    },
    {
      api: "Cluster().pipeline().zrem",
      kind: "db-delete"
    },
    {
      api: "Cluster().pipeline().lpop",
      kind: "db-delete"
    },
    {
      api: "Cluster().pipeline().rpop",
      kind: "db-delete"
    },
    {
      api: "Cluster().pipeline().lrem",
      kind: "db-delete"
    },
    {
      api: "Cluster().pipeline().flushdb",
      kind: "db-delete"
    },
    {
      api: "Cluster().pipeline().flushall",
      kind: "db-delete"
    },
    {
      api: "Cluster().pipeline().getdel",
      kind: "db-delete"
    },
    {
      api: "Cluster().multi().set",
      kind: "db-write"
    },
    {
      api: "Cluster().multi().setex",
      kind: "db-write"
    },
    {
      api: "Cluster().multi().setnx",
      kind: "db-write"
    },
    {
      api: "Cluster().multi().mset",
      kind: "db-write"
    },
    {
      api: "Cluster().multi().append",
      kind: "db-write"
    },
    {
      api: "Cluster().multi().incr",
      kind: "db-write"
    },
    {
      api: "Cluster().multi().incrby",
      kind: "db-write"
    },
    {
      api: "Cluster().multi().decr",
      kind: "db-write"
    },
    {
      api: "Cluster().multi().decrby",
      kind: "db-write"
    },
    {
      api: "Cluster().multi().hset",
      kind: "db-write"
    },
    {
      api: "Cluster().multi().hmset",
      kind: "db-write"
    },
    {
      api: "Cluster().multi().hincrby",
      kind: "db-write"
    },
    {
      api: "Cluster().multi().lpush",
      kind: "db-write"
    },
    {
      api: "Cluster().multi().rpush",
      kind: "db-write"
    },
    {
      api: "Cluster().multi().lset",
      kind: "db-write"
    },
    {
      api: "Cluster().multi().sadd",
      kind: "db-write"
    },
    {
      api: "Cluster().multi().zadd",
      kind: "db-write"
    },
    {
      api: "Cluster().multi().zincrby",
      kind: "db-write"
    },
    {
      api: "Cluster().multi().expire",
      kind: "db-write"
    },
    {
      api: "Cluster().multi().pexpire",
      kind: "db-write"
    },
    {
      api: "Cluster().multi().persist",
      kind: "db-write"
    },
    {
      api: "Cluster().multi().rename",
      kind: "db-write"
    },
    {
      api: "Cluster().multi().publish",
      kind: "db-write"
    },
    {
      api: "Cluster().multi().xadd",
      kind: "db-write"
    },
    {
      api: "Cluster().multi().getset",
      kind: "db-write"
    },
    {
      api: "Cluster().multi().del",
      kind: "db-delete"
    },
    {
      api: "Cluster().multi().unlink",
      kind: "db-delete"
    },
    {
      api: "Cluster().multi().hdel",
      kind: "db-delete"
    },
    {
      api: "Cluster().multi().srem",
      kind: "db-delete"
    },
    {
      api: "Cluster().multi().zrem",
      kind: "db-delete"
    },
    {
      api: "Cluster().multi().lpop",
      kind: "db-delete"
    },
    {
      api: "Cluster().multi().rpop",
      kind: "db-delete"
    },
    {
      api: "Cluster().multi().lrem",
      kind: "db-delete"
    },
    {
      api: "Cluster().multi().flushdb",
      kind: "db-delete"
    },
    {
      api: "Cluster().multi().flushall",
      kind: "db-delete"
    },
    {
      api: "Cluster().multi().getdel",
      kind: "db-delete"
    }
  ],
  sinks: [
    {
      api: "default().eval",
      kind: "code",
      args: [
        0
      ]
    },
    {
      api: "default().defineCommand",
      kind: "code",
      args: [
        {
          arg: 1,
          option: "lua"
        }
      ],
      note: "the Lua script of the new command"
    },
    {
      api: "Redis().eval",
      kind: "code",
      args: [
        0
      ]
    },
    {
      api: "Redis().defineCommand",
      kind: "code",
      args: [
        {
          arg: 1,
          option: "lua"
        }
      ],
      note: "the Lua script of the new command"
    },
    {
      api: "Cluster().eval",
      kind: "code",
      args: [
        0
      ]
    },
    {
      api: "Cluster().defineCommand",
      kind: "code",
      args: [
        {
          arg: 1,
          option: "lua"
        }
      ],
      note: "the Lua script of the new command"
    }
  ],
  inert: [
    "default",
    "Redis",
    "Cluster"
  ]
};

/**
 * ioredis 5 (CommonJS: the module is `Redis`, with `Redis.Cluster`). Every Redis command is a method of a client from
 * `new Redis()` or `new Cluster()`. `set`, `hset`, `lpush`, `sadd`, `zadd` and their relatives write; `del`, `unlink`,
 * `hdel`, `srem`, `flushdb` delete.
 */
export function ioredis() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default ioredis;
