import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { execFile } from 'node:child_process';

const [app, ...stages] = process.argv.slice(2);
if (!['workout-cool', 'nodejs-org'].includes(app) ||
    stages.some(stage => !['next', 'start'].includes(stage))) {
  throw new Error('Usage: node tools/write-paths/replay.mjs workout-cool|nodejs-org [next start]');
}
const env = { ...process.env, WRITE_PATHS_APP: app, RUNTIME_REPLAY_LABEL: 'write-paths' };
env.WRITE_PATHS_TOOL_DIR = resolve(env.WRITE_PATHS_TOOL_DIR || '_battle/write-tools');
env.NEXT_STANDALONE_STORE_PREFIX = 'write-paths-next';
env.npm_config_cache = resolve('_battle/write-paths-npm-cache');
const pinned = '960055dc09a2';
const source = resolve('_battle/apps/workout-cool-next');
const sh = promisify(execFile);
const sql = async file => (await sh('git', ['-C', source, 'show', `${pinned}:${file}`])).stdout;
let db, dbDir, child;
const stop = () => child?.kill('SIGTERM');
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
try {
  if (app === 'workout-cool') {
    const { stdout } = await sh('df', ['-g', '/']);
    if (Number(stdout.split('\n')[1].trim().split(/\s+/)[3]) < 22) throw new Error('Less than 22 GiB available');
    const require = createRequire(resolve(env.WRITE_PATHS_TOOL_DIR || '_battle/write-tools', 'package.json'));
    const { default: EmbeddedPostgres } = await import(require.resolve('embedded-postgres'));
    const socket = createServer();
    await new Promise((ok, fail) => socket.once('error', fail).listen(0, '127.0.0.1', ok));
    const { port } = socket.address();
    await new Promise(ok => socket.close(ok));
    const password = randomBytes(24).toString('hex');
    dbDir = await mkdtemp(join(tmpdir(), 'write-paths-db-'));
    db = new EmbeddedPostgres({
      databaseDir: dbDir, port, user: 'replay', password, autoRehydrateSymlinks: true,
      postgresFlags: ['-c', 'listen_addresses=127.0.0.1', '-c', 'unix_socket_directories='],
      onLog: () => {},
    });
    await db.initialise();
    await db.start();
    await db.createDatabase('write_replay');
    env.WRITE_PATHS_DATABASE_URL = `postgresql://replay:${password}@127.0.0.1:${port}/write_replay`;
    env.WRITE_PATHS_RUN = randomBytes(5).toString('hex');
    const client = db.getPgClient('write_replay', '127.0.0.1');
    await client.connect();
    try {
      const { stdout: files } = await sh('git', ['-C', source, 'ls-tree', '-r', '--name-only', pinned, 'prisma/migrations']);
      for (const file of files.trim().split('\n').filter(p => p.endsWith('/migration.sql')).sort()) {
        await client.query(await sql(file));
      }
    } finally {
      await client.end();
    }
  }
  for (const stage of stages.length ? stages : ['next', 'start']) {
    const script = stage === 'next' ? '_battle/next-standalone.sh' : '_battle/trace-app-replay.sh';
    if (app === 'nodejs-org') env.RUNTIME_TREES_OVERRIDE = env.RUNTIME_DOCKER_CONTROL = '1';
    child = spawn('bash', [script, app], { stdio: 'inherit', env });
    const [code, signal] = await new Promise((ok, fail) => {
      child.once('exit', (...args) => ok(args)).once('error', fail);
    });
    child = undefined;
    if (stage === 'next') await rm(`_battle/write-paths-next-${app === 'workout-cool' ? 'workout' : 'node'}-store`,
      { force: true, recursive: true });
    if (code !== 0) throw new Error(`${stage} replay exited ${code ?? signal}`);
  }
} finally {
  if (db) await db.stop().catch(error => console.error('Postgres stop:', error.message));
  if (dbDir) await rm(dbDir, { recursive: true, force: true });
  await rm(env.npm_config_cache, { recursive: true, force: true });
}
