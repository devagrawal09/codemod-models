// SQLAlchemy 2.0's submodules, to tell a module path from a name in it:
// `sa.orm.relationship` is `relationship` in `sqlalchemy.orm`, `sa.func.count` is `func.count` in `sqlalchemy`.
export const MODULES: ReadonlySet<string> = new Set(`
dialects dialects.mssql dialects.mssql.aioodbc dialects.mssql.base dialects.mssql.information_schema
dialects.mssql.json dialects.mssql.pymssql dialects.mssql.pyodbc dialects.mysql dialects.mysql.aiomysql
dialects.mysql.asyncmy dialects.mysql.base dialects.mysql.cymysql dialects.mysql.dml dialects.mysql.enumerated
dialects.mysql.expression dialects.mysql.json dialects.mysql.mariadb dialects.mysql.mariadbconnector
dialects.mysql.mysqlconnector dialects.mysql.mysqldb dialects.mysql.pymysql dialects.mysql.pyodbc
dialects.mysql.reflection dialects.mysql.reserved_words dialects.mysql.types dialects.oracle
dialects.oracle.base dialects.oracle.cx_oracle dialects.oracle.dictionary dialects.oracle.oracledb
dialects.oracle.types dialects.oracle.vector dialects.postgresql dialects.postgresql.array
dialects.postgresql.asyncpg dialects.postgresql.base dialects.postgresql.dml dialects.postgresql.ext
dialects.postgresql.hstore dialects.postgresql.json dialects.postgresql.named_types
dialects.postgresql.operators dialects.postgresql.pg8000 dialects.postgresql.pg_catalog
dialects.postgresql.psycopg dialects.postgresql.psycopg2 dialects.postgresql.psycopg2cffi
dialects.postgresql.ranges dialects.postgresql.types dialects.sqlite dialects.sqlite.aiosqlite
dialects.sqlite.base dialects.sqlite.dml dialects.sqlite.json dialects.sqlite.pysqlcipher
dialects.sqlite.pysqlite engine engine.base engine.characteristics engine.create engine.cursor engine.default
engine.events engine.interfaces engine.mock engine.processors engine.reflection engine.result engine.row
engine.strategies engine.url engine.util event event.api event.attr event.base event.legacy event.registry
events exc ext ext.associationproxy ext.asyncio ext.asyncio.base ext.asyncio.engine ext.asyncio.exc
ext.asyncio.result ext.asyncio.scoping ext.asyncio.session ext.automap ext.baked ext.compiler ext.declarative
ext.declarative.extensions ext.horizontal_shard ext.hybrid ext.indexable ext.instrumentation ext.mutable
ext.orderinglist ext.serializer future future.engine inspection log orm orm.attributes orm.base
orm.bulk_persistence orm.clsregistry orm.collections orm.context orm.decl_api orm.decl_base orm.dependency
orm.descriptor_props orm.dynamic orm.evaluator orm.events orm.exc orm.identity orm.instrumentation
orm.interfaces orm.loading orm.mapped_collection orm.mapper orm.path_registry orm.persistence orm.properties
orm.query orm.relationships orm.scoping orm.session orm.state orm.state_changes orm.strategies
orm.strategy_options orm.sync orm.unitofwork orm.util orm.writeonly pool pool.base pool.events pool.impl
schema sql sql.annotation sql.base sql.cache_key sql.coercions sql.compiler sql.crud sql.ddl
sql.default_comparator sql.dml sql.elements sql.events sql.expression sql.functions sql.lambdas sql.naming
sql.operators sql.roles sql.schema sql.selectable sql.sqltypes sql.traversals sql.type_api sql.util
sql.visitors types util util.compat util.concurrency util.deprecations util.langhelpers util.preloaded
util.queue util.tool_support util.topological util.typing
`.split(/\s+/).filter(Boolean).map((m) => `sqlalchemy.${m}`).concat(["sqlalchemy"]));
