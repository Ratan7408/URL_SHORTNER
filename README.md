# URL Shortener

Production-lean URL shortener with API, minimal web UI, analytics, expiry, and garbage collection.

## Quick Start

Requirements: Node.js 18+.

```bash
npm install
npm run migrate
npm start
# open http://localhost:3000
```

Environment variables (optional):

- PORT (default 3000)
- DATA_DIR (default ./data)
- DB_FILE (default urlshortener.sqlite)
- GC_INTERVAL_MS (default 600000)
- REACHABILITY_TIMEOUT_MS (default 5000)
- FAILURE_THRESHOLD (default 3)

## Scripts

- npm start: start server
- npm run dev: start with auto-reload
- npm run migrate: initialize database
- npm run gc: run background GC loop

## Project Structure

- src/index.js: Express server, API, redirect handler
- src/db.js: SQLite DB initialization and access
- src/shortener.js: core logic for creation, lookup, and analytics helpers
- src/gc.js: garbage collection job for expired/unreachable URLs
- public/: minimal web UI

## API Docs

See API.md.

## Design Notes

See DESIGN.md for notes on garbage collection and link resolution strategy.
