import { customAlphabet } from 'nanoid';
import { getDb } from './db.js';

const base62 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const nanoid = customAlphabet(base62, 7);

function isValidHttpUrl(value) {
  try {
    const u = new URL(value);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

function isValidAlias(value) {
  if (typeof value !== 'string') return false;
  if (value.length < 3 || value.length > 32) return false;
  return /^[A-Za-z0-9_-]+$/.test(value);
}

function computeExpiry(expiresInDays) {
  if (!expiresInDays) return null;
  const days = Number(expiresInDays);
  if (!Number.isFinite(days) || days <= 0 || days > 3650) {
    const err = new Error('expiresInDays must be between 1 and 3650');
    err.code = 'VALIDATION_ERROR';
    throw err;
  }
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + Math.floor(days));
  return d.toISOString();
}

export async function createShortLink({ originalUrl, expiresInDays, customAlias, requestId }) {
  if (!isValidHttpUrl(originalUrl)) {
    const err = new Error('Invalid URL. Only http/https are allowed.');
    err.code = 'VALIDATION_ERROR';
    throw err;
  }
  if (customAlias && !isValidAlias(customAlias)) {
    const err = new Error('Invalid custom alias. Use 3-32 chars A-Za-z0-9_-');
    err.code = 'VALIDATION_ERROR';
    throw err;
  }
  const db = getDb();
  const expiresAt = computeExpiry(expiresInDays);
  const nowIso = new Date().toISOString();

  const createOrReturnExisting = () => {
    // Idempotency: return existing active record for same original_url if not expired
    const existing = db.prepare("SELECT * FROM links WHERE original_url = ? AND status = 'active' AND (expires_at IS NULL OR expires_at > ?) ORDER BY id DESC LIMIT 1").get(originalUrl, nowIso);
    if (existing && !customAlias) return existing;

    const insert = db.prepare('INSERT INTO links (code, original_url, created_at, expires_at, status, custom_alias) VALUES (?, ?, ?, ?, ?, ?)');
    while (true) {
      const code = customAlias ? customAlias : nanoid();
      try {
        insert.run(code, originalUrl, nowIso, expiresAt, 'active', customAlias || null);
        return db.prepare('SELECT * FROM links WHERE code = ?').get(code);
      } catch (e) {
        if (String(e.message || '').includes('UNIQUE') && !customAlias) {
          // collision on generated code, retry
          continue;
        }
        if (String(e.message || '').includes('UNIQUE') && customAlias) {
          const err = new Error('Custom alias already in use');
          err.code = 'CONFLICT';
          throw err;
        }
        throw e;
      }
    }
  };

  const row = db.transaction(createOrReturnExisting)();
  return shapeLink(row);
}

export function resolveByCode(code) {
  const db = getDb();
  const link = db.prepare('SELECT * FROM links WHERE code = ?').get(code);
  if (!link) return null;
  if (link.expires_at && new Date(link.expires_at) <= new Date()) {
    // expire and mark
    db.prepare("UPDATE links SET status = 'expired' WHERE id = ?").run(link.id);
    link.status = 'expired';
  }
  return link;
}

export function getInfoByCode(code) {
  const db = getDb();
  const link = db.prepare('SELECT * FROM links WHERE code = ?').get(code);
  if (!link) return null;
  return shapeLink(link);
}

export function getStatsByCode(code) {
  const db = getDb();
  const link = db.prepare('SELECT id FROM links WHERE code = ?').get(code);
  if (!link) return null;
  const clicks = db.prepare('SELECT clicked_at, ip, user_agent FROM clicks WHERE link_id = ? ORDER BY id DESC LIMIT 200').all(link.id);
  return { code, clicks };
}

export function deleteByCode(code) {
  const db = getDb();
  const link = db.prepare('SELECT id FROM links WHERE code = ?').get(code);
  if (!link) return false;
  db.prepare('DELETE FROM clicks WHERE link_id = ?').run(link.id);
  db.prepare('DELETE FROM links WHERE id = ?').run(link.id);
  return true;
}

export function refreshExpiry(code, extendDays) {
  const db = getDb();
  const link = db.prepare('SELECT * FROM links WHERE code = ?').get(code);
  if (!link) return null;
  const days = Number(extendDays);
  if (!Number.isFinite(days) || days <= 0 || days > 3650) {
    const err = new Error('extendDays must be between 1 and 3650');
    err.code = 'VALIDATION_ERROR';
    throw err;
  }
  const newExpiry = new Date(link.expires_at || new Date()).toISOString();
  const d = new Date(newExpiry);
  d.setUTCDate(d.getUTCDate() + Math.floor(days));
  db.prepare("UPDATE links SET expires_at = ?, status = 'active' WHERE id = ?").run(d.toISOString(), link.id);
  const updated = db.prepare('SELECT * FROM links WHERE id = ?').get(link.id);
  return shapeLink(updated);
}

function shapeLink(row) {
  return {
    code: row.code,
    original_url: row.original_url,
    created_at: row.created_at,
    expires_at: row.expires_at,
    status: row.status,
    click_count: row.click_count,
    last_accessed_at: row.last_accessed_at,
    custom_alias: row.custom_alias || undefined
  };
}


