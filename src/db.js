import Database from 'better-sqlite3';
import path from 'node:path';
import fs from 'node:fs';

let dbInstance = null;

function ensureDir(dirPath) {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

export function getDb() {
  if (dbInstance) return dbInstance;
  const dataDir = process.env.DATA_DIR || path.join(process.cwd(), 'data');
  ensureDir(dataDir);
  const dbPath = path.join(dataDir, process.env.DB_FILE || 'urlshortener.sqlite');
  const db = new Database(dbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('synchronous = NORMAL');
  initialize(db);
  dbInstance = db;
  return dbInstance;
}

function initialize(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS links (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      original_url TEXT NOT NULL,
      created_at TEXT NOT NULL,
      expires_at TEXT,
      click_count INTEGER NOT NULL DEFAULT 0,
      last_accessed_at TEXT,
      status TEXT NOT NULL DEFAULT 'active',
      custom_alias TEXT,
      failure_count INTEGER NOT NULL DEFAULT 0,
      last_check_at TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_links_original ON links(original_url);
    CREATE INDEX IF NOT EXISTS idx_links_expires ON links(expires_at);
    CREATE TABLE IF NOT EXISTS clicks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      link_id INTEGER NOT NULL,
      clicked_at TEXT NOT NULL,
      ip TEXT,
      user_agent TEXT,
      FOREIGN KEY (link_id) REFERENCES links(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_clicks_link ON clicks(link_id);
  `);
}

if (process.argv.includes('--migrate')) {
  getDb();
  console.log('Database ready.');
}


