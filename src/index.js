import 'dotenv/config';
import express from 'express';
import helmet from 'helmet';
import morgan from 'morgan';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getDb } from './db.js';
import { createShortLink, resolveByCode, getInfoByCode, getStatsByCode, deleteByCode, refreshExpiry } from './shortener.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;

app.use(helmet());
app.use(express.json());
app.use(morgan('dev'));
app.use(express.static(path.join(__dirname, '..', 'public')));

// Health
app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

// API: create short link
app.post('/api/shorten', async (req, res) => {
  try {
    const { url, expiresInDays, customAlias } = req.body || {};
    const result = await createShortLink({ originalUrl: url, expiresInDays, customAlias, requestId: req.get('Idempotency-Key') });
    res.status(201).json(result);
  } catch (err) {
    if (err.code === 'VALIDATION_ERROR') {
      return res.status(400).json({ error: err.message });
    }
    if (err.code === 'CONFLICT') {
      return res.status(409).json({ error: err.message });
    }
    console.error(err);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

// API: info
app.get('/api/info/:code', (req, res) => {
  try {
    const info = getInfoByCode(req.params.code);
    if (!info) return res.status(404).json({ error: 'Not found' });
    res.json(info);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

// API: stats
app.get('/api/stats/:code', (req, res) => {
  try {
    const stats = getStatsByCode(req.params.code);
    if (!stats) return res.status(404).json({ error: 'Not found' });
    res.json(stats);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

// API: delete
app.delete('/api/:code', (req, res) => {
  try {
    const deleted = deleteByCode(req.params.code);
    if (!deleted) return res.status(404).json({ error: 'Not found' });
    res.status(204).end();
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

// API: refresh expiry
app.post('/api/refresh/:code', (req, res) => {
  try {
    const { extendDays } = req.body || {};
    const refreshed = refreshExpiry(req.params.code, extendDays);
    if (!refreshed) return res.status(404).json({ error: 'Not found' });
    res.json(refreshed);
  } catch (err) {
    if (err.code === 'VALIDATION_ERROR') {
      return res.status(400).json({ error: err.message });
    }
    console.error(err);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

// Redirect handler
app.get('/:code', async (req, res) => {
  try {
    const code = req.params.code;
    const resolution = resolveByCode(code);
    if (!resolution) return res.status(404).send('Not found');
    if (resolution.status !== 'active') return res.status(410).send('Link expired or removed');

    // Increment analytics asynchronously
    setImmediate(() => {
      try {
        const db = getDb();
        const link = db.prepare('SELECT id FROM links WHERE code = ?').get(code);
        if (link) {
          const nowIso = new Date().toISOString();
          db.prepare('UPDATE links SET click_count = click_count + 1, last_accessed_at = ? WHERE id = ?').run(nowIso, link.id);
          db.prepare('INSERT INTO clicks (link_id, clicked_at, ip, user_agent) VALUES (?, ?, ?, ?)')
            .run(link.id, nowIso, req.ip || null, req.get('user-agent') || null);
        }
      } catch (e) {
        console.error('analytics error', e);
      }
    });

    res.set('Cache-Control', 'no-store');
    // Temporary redirect preserves method with 307, but for GET 302 is fine and widely used
    res.redirect(302, resolution.original_url);
  } catch (err) {
    console.error(err);
    res.status(500).send('Internal Server Error');
  }
});

app.listen(PORT, () => {
  // Ensure DB initialized
  getDb();
  console.log(`URL shortener listening on http://localhost:${PORT}`);
});


