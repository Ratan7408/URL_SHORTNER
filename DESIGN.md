# Design Note (Short)

## Link Resolution Strategy
- Accept only http/https via URL parsing; reject others.
- Generate 7-char Base62 codes with `nanoid`; `links.code` is UNIQUE.
- On create: if an active, non-expired link for the same original URL exists (and no custom alias requested), return that to avoid duplicates (idempotent behavior supported via `Idempotency-Key`).
- On resolve: if `expires_at` <= now, mark link `expired` and return 410; otherwise issue 302 Found with `Cache-Control: no-store` and record click asynchronously to avoid slowing redirects.

## Garbage Collection (GC)
- Interval job (default every 10 min) or standalone process.
- Expiry cleanup: delete links (and their clicks) where `expires_at <= now`.
- Reachability: for active links not checked in 24h, perform HEAD (fallback GET, no redirect follow) with timeout; increment `failure_count` on error. If `failure_count >= FAILURE_THRESHOLD` (default 3), delete link and its clicks as unreachable.
- Tunable via env: `GC_INTERVAL_MS`, `REACHABILITY_TIMEOUT_MS`, `FAILURE_THRESHOLD`, `STALE_CHECK_WINDOW_MS`.
