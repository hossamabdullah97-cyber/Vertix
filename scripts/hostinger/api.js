// Hostinger's entry file for the API (built by build.mjs api). As the Docker
// image does, pending database migrations go first: a failed one keeps the
// API from starting on a schema its code does not match. The database is asked
// which it has, so Prisma's command-line tool runs only when there is one to
// apply: a start with nothing to apply does not depend on that tool working.
//
// When it cannot start, it does not just stop: Hostinger then answers a bare
// 503 that says nothing. It answers 503 itself, naming the stage and the error
// code (never an address, a name or a password), and tries again by itself.
const { spawn, spawnSync } = require('node:child_process');
const { chmodSync, copyFileSync, mkdtempSync, readdirSync } = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');

require('./env.cjs').loadRootEnv();

const root = path.join(__dirname, '../..');
const db = path.join(root, 'packages/db');
const startedAt = Date.now();

/** Whether the database already has every migration in the repository; throws when it cannot be asked. */
async function upToDate() {
  const { PrismaClient } = require(require.resolve('@prisma/client', { paths: [db] }));
  const client = new PrismaClient({ log: [] });
  try {
    const rows = await client.$queryRawUnsafe('SELECT migration_name FROM _prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL');
    const has = new Set(rows.map((r) => r.migration_name));
    const all = readdirSync(path.join(db, 'prisma/migrations'), { withFileTypes: true }).filter((d) => d.isDirectory());
    return all.length > 0 && all.every((d) => has.has(d.name));
  } finally {
    await client.$disconnect().catch(() => undefined);
  }
}

/** What stopped the migrations, or null when the database is ready. */
async function migrate() {
  let asked = '';
  try {
    if (await upToDate()) return null;
  } catch (e) {
    // A new database has no list yet: the tool makes it.
    console.error(e);
    asked = `, asked: ${codeOf(e)}`;
  }
  const failed = await runTool(['migrate', 'deploy']);
  return failed && `${failed}${asked}`;
}

/**
 * Prisma's tool hands the work to a program of its own, which Hostinger has
 * been seen to keep without its permission to run (EACCES). The tool names the
 * file; it is given the permission back or, where files may not run at all,
 * run from a copy elsewhere. Says how it was put right, or null.
 */
function repair(said) {
  const file = /(\/[^\s"'\\]*schema-engine-[\w.-]+)/.exec(said)?.[1];
  if (!file) return null;
  const runs = (f) => spawnSync(f, ['--version'], { stdio: 'ignore' }).status === 0;
  try {
    chmodSync(file, 0o755);
    if (runs(file)) return 'permission given back';
  } catch {
    // Not ours to change: a copy is.
  }
  for (const place of [os.tmpdir(), os.homedir(), root]) {
    try {
      const copy = path.join(mkdtempSync(path.join(place, '.prisma-')), 'schema-engine');
      copyFileSync(file, copy);
      chmodSync(copy, 0o755);
      if (!runs(copy)) continue;
      process.env.PRISMA_SCHEMA_ENGINE_BINARY = copy;
      return 'run from a copy';
    } catch {
      // The next place.
    }
  }
  return null;
}
let repaired = null;

function runTool(command) {
  return new Promise((done) => {
    let said = '';
    let child;
    try {
      const prisma = require.resolve('prisma/build/index.js', { paths: [db] });
      child = spawn(process.execPath, [prisma, ...command, '--schema', path.join(db, 'prisma/schema.prisma')], { cwd: db, stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (e) {
      return done(codeOf(e));
    }
    for (const [from, to] of [[child.stdout, process.stdout], [child.stderr, process.stderr]]) {
      from.on('data', (d) => {
        said = (said + d).slice(-20_000);
        to.write(d);
      });
    }
    child.on('error', (e) => done(codeOf(e)));
    // P1001 and its like say which failure it was; a signal means it was killed (out of memory, too many processes).
    child.on('close', (code, signal) => {
      if (code === 0) return done(null);
      if (!repaired && /EACCES/.test(said) && (repaired = repair(said))) {
        console.error(`Prisma's engine could not run: ${repaired}. Trying again.`);
        return done(runTool(command));
      }
      done(/\bP\d{4}\b/.exec(said)?.[0] ?? signal ?? `exit ${code}: ${firstError(said)}`);
    });
  });
}

/** What the tool said of its own failure (it never reached the database), without addresses or folders. */
const firstError = (said) =>
  (said.split('\n').filter((l) => l.trim() && !/deprecated|pris\.ly|Prisma schema loaded|^Datasource/i.test(l)).slice(0, 4).join(' | ') || 'no message')
    .replace(/\u001b\[[0-9;]*m/g, '')
    .replace(/\w+:\/\/\S+/g, '<address>')
    .replace(/(?:\/[^\s/:'"`]+)+\//g, '')
    .replace(/\S+@\S+/g, '<…>')
    .trim()
    .slice(0, 300);

/** Its code, and the settings it names (JWT_SECRET): names only, as the rest may hold values. */
const codeOf = (e) => {
  const code = String(e?.code ?? e?.errorCode ?? e?.name ?? 'unknown').replace(/[^\w .-]/g, '').slice(0, 60);
  const names = [...new Set(String(e?.message ?? '').match(/\b(?:DATABASE|JWT|APP|API|CORS|TRUST|INTEGRATION|NODE|S3|RESEND|EMAIL|VAPID|GOOGLE)_[A-Z_]{2,30}\b/g) ?? [])];
  return [code, ...names.slice(0, 6)].join(' ');
};

let why = null;
/** Answers in the API's place, so what went wrong can be read from outside. */
function standIn(stage, code) {
  const first = !why;
  why = { stage, code };
  console.error(`The API is not started: ${stage}, ${code} (see above).`);
  if (!first) return;
  http
    .createServer((_req, res) => {
      res.writeHead(503, { 'content-type': 'application/json', 'retry-after': '30', 'cache-control': 'no-store' });
      res.end(JSON.stringify({ status: 'down', ...why, for: Math.round((Date.now() - startedAt) / 1000) }));
    })
    .listen(Number(process.env.PORT) || 4000);
}

async function start() {
  for (let failed = 0; ; failed += 1) {
    const code = await migrate();
    if (!code) break;
    // One missed connection (the database waking up) is not worth standing in for.
    if (failed) standIn('migrations', code);
    await new Promise((r) => setTimeout(r, failed ? Math.min(60, 10 * failed) * 1000 : 3000));
  }
  // The place is taken by the stand-in: leave it, and the next request starts the API afresh.
  if (why) process.exit(0);

  const failed = (e) => {
    if (globalThis.vertexApiListening) {
      console.error(e);
      process.exit(1);
    }
    console.error(e);
    standIn('start', codeOf(e));
    setTimeout(() => process.exit(1), 120_000);
  };
  process.on('uncaughtException', failed);
  process.on('unhandledRejection', failed);
  try {
    require(path.join(root, 'apps/api/dist/main.js'));
  } catch (e) {
    return failed(e);
  }
  // Whether the tool works, known before a migration needs it: /api/health says it.
  setTimeout(() => void runTool(['migrate', 'status']).then((bad) => (globalThis.vertexMigrations = bad ?? (repaired ? `ok, ${repaired}` : 'ok'))), 20_000).unref();
  // The website, so it stays awake; it pings this API back (keep-awake.cjs).
  require('./keep-awake.cjs').keepAwake(`${(process.env.APP_PUBLIC_URL || '').replace(/\/$/, '')}/healthz`, 'the website');
}
void start();
