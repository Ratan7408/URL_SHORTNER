import 'dotenv/config';
import { getDb } from './db.js';

const REACHABILITY_TIMEOUT_MS = Number(process.env.REACHABILITY_TIMEOUT_MS || 5000);
const FAILURE_THRESHOLD = Number(process.env.FAILURE_THRESHOLD || 3);
const CHECK_INTERVAL_MS = Number(process.env.GC_INTERVAL_MS || 10 * 60 * 1000); // 10 min
const STALE_CHECK_WINDOW_MS = Number(process.env.STALE_CHECK_WINDOW_MS || 24 * 60 * 60 * 1000);

async function isReachable(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REACHABILITY_TIMEOUT_MS);
  try {
    const res = await fetch(url, { method: 'HEAD', signal: controller.signal });
    if (res.ok) return true;
    // Some servers don't support HEAD
    const resGet = await fetch(url, { method: 'GET', redirect: 'manual', signal: controller.signal });
    return resGet.status >= 200 && resGet.status < 400;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

export async function runOnce() {
  const db = getDb();
  const now = new Date();
  const nowIso = now.toISOString();

  // Delete expired
  db.prepare("DELETE FROM clicks WHERE link_id IN (SELECT id FROM links WHERE expires_at IS NOT NULL AND expires_at <= ?)").run(nowIso);
  const del = db.prepare("DELETE FROM links WHERE expires_at IS NOT NULL AND expires_at <= ?").run(nowIso);

  // Check reachability for active links not checked recently
  const cutoff = new Date(now.getTime() - STALE_CHECK_WINDOW_MS).toISOString();
  const candidates = db.prepare("SELECT * FROM links WHERE status = 'active' AND (last_check_at IS NULL OR last_check_at < ?) LIMIT 50").all(cutoff);
  for (const link of candidates) {
    const reachable = await isReachable(link.original_url);
    const failureCount = reachable ? 0 : (link.failure_count + 1);
    db.prepare('UPDATE links SET last_check_at = ?, failure_count = ? WHERE id = ?').run(nowIso, failureCount, link.id);
    if (failureCount >= FAILURE_THRESHOLD) {
      // Unreachable: delete as garbage
      db.prepare('DELETE FROM clicks WHERE link_id = ?').run(link.id);
      db.prepare('DELETE FROM links WHERE id = ?').run(link.id);
    }
  }

  return { expiredDeleted: del.changes, checked: candidates.length };
}

export function startScheduler() {
  const interval = setInterval(() => {
    runOnce().catch((e) => console.error('GC error', e));
  }, CHECK_INTERVAL_MS);
  return interval;
}

// If executed directly, run loop
if (import.meta.url === `file://${process.argv[1]}`) {
  console.log('Starting GC loop...');
  startScheduler();
}


