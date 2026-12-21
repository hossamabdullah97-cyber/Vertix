// Hostinger stops a Node.js web app that has had no requests for a while, and
// the next visitor waits ~10 seconds while it starts again (seen: the API's
// first answer after a quiet spell timed out). The website and the API ping
// each other through their public addresses, so each keeps the other awake;
// the endpoints they ping never touch the database, which may still sleep.
// KEEP_AWAKE=0 turns it off.

/** About every 4 minutes, a little apart each time so the two never fall in step. */
const EVERY_MS = Math.max(5_000, Number(process.env.KEEP_AWAKE_EVERY_MS) || 4 * 60_000);
const JITTER_MS = Math.min(30_000, EVERY_MS / 8);

function keepAwake(url, label) {
  if (process.env.KEEP_AWAKE === '0' || !/^https?:\/\//.test(url || '')) return;
  let failing = false;
  const ping = async () => {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(15_000), headers: { 'user-agent': 'vertex-keep-awake' } });
      await res.arrayBuffer();
      if (failing) console.log(`[keep-awake] ${label} answers again`);
      failing = false;
    } catch (err) {
      // Said once per spell of failures, not every four minutes.
      if (!failing) console.warn(`[keep-awake] ${label} did not answer: ${err && err.message}`);
      failing = true;
    }
  };
  const next = () => {
    const t = setTimeout(async () => {
      await ping();
      next();
    }, EVERY_MS + Math.round((Math.random() * 2 - 1) * JITTER_MS));
    // Never the reason the process stays up.
    t.unref();
  };
  next();
  console.log(`[keep-awake] pinging ${label} at ${url} about every ${Math.round(EVERY_MS / 1000)} seconds`);
}

module.exports = { keepAwake };
