// SQLAlchemy 1.4's submodules, to tell a module path from a name in it:
// `sa.orm.relationship` is `relationship` in `sqlalchemy.orm`, `sa.func.count` is `func.count` in `sqlalchemy`.
export const MODULES: ReadonlySet<string> = new Set(`
cimmutabledict cprocessors cresultproxy databases dialects dialects.firebird dialects.firebird.base
dialects.firebird.fdb dialects.firebird.kinterbasdb dialects.mssql dialects.mssql.base
dialects.mssql.information_schema dialects.mssql.json dialects.mssql.mxodbc dialects.mssql.pymssql
dialects.mssql.pyodbc dialects.mysql dialects.mysql.aiomysql dialects.mysql.asyncmy dialects.mysql.base
dialects.mysql.cymysql dialects.mysql.dml dialects.mysql.enumerated dialects.mysql.expression
dialects.mysql.json dialects.mysql.mariadb dialects.mysql.mariadbconnector dialects.mysql.mysqlconnector
dialects.mysql.mysqldb dialects.mysql.oursql dialects.mysql.pymysql dialects.mysql.pyodbc
dialects.mysql.reflection dialects.mysql.reserved_words dialects.mysql.types dialects.oracle
dialects.oracle.base dialects.oracle.cx_oracle dialects.postgresql dialects.postgresql.array
dialects.postgresql.asyncpg dialects.postgresql.base dialects.postgresql.dml dialects.postgresql.ext
dialects.postgresql.hstore dialects.postgresql.json dialects.postgresql.pg8000 dialects.postgresql.psycopg2
dialects.postgresql.psycopg2cffi dialects.postgresql.pygresql dialects.postgresql.pypostgresql
dialects.postgresql.ranges dialects.sqlite dialects.sqlite.aiosqlite dialects.sqlite.base dialects.sqlite.dml
dialects.sqlite.json dialects.sqlite.pysqlcipher dialects.sqlite.pysqlite dialects.sybase dialects.sybase.base
dialects.sybase.mxodbc dialects.sybase.pyodbc dialects.sybase.pysybase engine engine.base
engine.characteristics engine.create engine.cursor engine.default engine.events engine.interfaces engine.mock
engine.reflection engine.result engine.row engine.strategies engine.url engine.util event event.api event.attr
event.base event.legacy event.registry events exc ext ext.associationproxy ext.asyncio ext.asyncio.base
ext.asyncio.engine ext.asyncio.events ext.asyncio.exc ext.asyncio.result ext.asyncio.scoping
ext.asyncio.session ext.automap ext.baked ext.compiler ext.declarative ext.declarative.extensions
ext.horizontal_shard ext.hybrid ext.indexable ext.instrumentation ext.mutable ext.orderinglist ext.serializer
future future.engine future.orm inspection log orm orm.attributes orm.base orm.clsregistry orm.collections
orm.context orm.decl_api orm.decl_base orm.dependency orm.descriptor_props orm.dynamic orm.evaluator
orm.events orm.exc orm.identity orm.instrumentation orm.interfaces orm.loading orm.mapper orm.path_registry
orm.persistence orm.properties orm.query orm.relationships orm.scoping orm.session orm.state orm.strategies
orm.strategy_options orm.sync orm.unitofwork orm.util pool pool.base pool.dbapi_proxy pool.events pool.impl
processors schema sql sql.annotation sql.base sql.coercions sql.compiler sql.crud sql.ddl
sql.default_comparator sql.dml sql.elements sql.events sql.expression sql.functions sql.lambdas sql.naming
sql.operators sql.roles sql.schema sql.selectable sql.sqltypes sql.traversals sql.type_api sql.util
sql.visitors types util util.compat util.concurrency util.deprecations util.langhelpers util.queue
util.tool_support util.topological
`.split(/\s+/).filter(Boolean).map((m) => `sqlalchemy.${m}`).concat(["sqlalchemy"]));
