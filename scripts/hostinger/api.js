// Hostinger's entry file for the API (built by build.mjs api). As the Docker
// image does, pending database migrations go first: a failed one stops the
// API rather than starting it on a schema its code does not match, and the
// log says why. A database that does not answer yet (Neon waking up, another
// start still holding the migration lock) is asked again: nobody restarts an
// app that stopped, so one missed connection would leave the API down.
const { spawnSync } = require('node:child_process');
const path = require('node:path');

require('./env.cjs').loadRootEnv();

const root = path.join(__dirname, '../..');
const db = path.join(root, 'packages/db');
const prisma = require.resolve('prisma/build/index.js', { paths: [db] });
const WAITS = [3, 5, 10, 15, 20, 30, 30, 30, 30];
const NOT_YET = /\bP10(01|02|08|17)\b|advisory lock|ECONNREFUSED|ECONNRESET|ETIMEDOUT/;
for (let tries = 0; ; tries += 1) {
  const r = spawnSync(process.execPath, [prisma, 'migrate', 'deploy', '--schema', path.join(db, 'prisma/schema.prisma')], {
    cwd: db,
    stdio: ['ignore', 'pipe', 'pipe'],
    encoding: 'utf8',
  });
  process.stdout.write(r.stdout ?? '');
  process.stderr.write(r.stderr ?? '');
  if (r.status === 0) break;
  const wait = WAITS[tries];
  if (!wait || !NOT_YET.test(`${r.stdout}${r.stderr}`)) {
    console.error('The database migrations did not run (see above): the API is not started.');
    process.exit(1);
  }
  console.error(`The database does not answer yet: trying again in ${wait} s.`);
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, wait * 1000);
}
require(path.join(root, 'apps/api/dist/main.js'));

// The website, so it stays awake; it pings this API back (keep-awake.cjs).
require('./keep-awake.cjs').keepAwake(`${(process.env.APP_PUBLIC_URL || '').replace(/\/$/, '')}/healthz`, 'the website');
