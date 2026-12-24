// Hostinger's entry file for the API (built by build.mjs api). As the Docker
// image does, pending database migrations go first: a failed one keeps the
// API from starting on a schema its code does not match.
//
// When it cannot start, it does not just stop: Hostinger then answers a bare
// 503 that says nothing. It answers 503 itself, naming the stage and the error
// code (never an address, a name or a password), and tries again by itself.
const { spawn } = require('node:child_process');
const http = require('node:http');
const path = require('node:path');

require('./env.cjs').loadRootEnv();

const root = path.join(__dirname, '../..');
const db = path.join(root, 'packages/db');
const startedAt = Date.now();

function migrate() {
  return new Promise((done) => {
    let said = '';
    let child;
    try {
      const prisma = require.resolve('prisma/build/index.js', { paths: [db] });
      child = spawn(process.execPath, [prisma, 'migrate', 'deploy', '--schema', path.join(db, 'prisma/schema.prisma')], { cwd: db, stdio: ['ignore', 'pipe', 'pipe'] });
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
    child.on('close', (code, signal) => done(code === 0 ? null : (/\bP\d{4}\b/.exec(said)?.[0] ?? signal ?? `exit ${code}`)));
  });
}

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
  // The website, so it stays awake; it pings this API back (keep-awake.cjs).
  require('./keep-awake.cjs').keepAwake(`${(process.env.APP_PUBLIC_URL || '').replace(/\/$/, '')}/healthz`, 'the website');
}
void start();
