# API Documentation

Base URL: http://localhost:3000

## POST /api/shorten
Create a short link.

Request JSON:
```json
{ "url": "https://example.com/path", "expiresInDays": 30, "customAlias": "my-link" }
```
Headers:
- Idempotency-Key: optional string to ensure idempotent creation

Response 201:
```json
{
  "code": "Ab12Cd3",
  "original_url": "https://example.com/path",
  "created_at": "2025-10-30T12:34:56.000Z",
  "expires_at": "2025-11-29T12:34:56.000Z",
  "status": "active",
  "click_count": 0
}
```

Errors:
- 400 VALIDATION_ERROR
- 409 CONFLICT (custom alias already used)

## GET /:code
Redirect to the original URL.
- 302 Found with Location header
- 404 if not found
- 410 if expired or removed

## GET /api/info/:code
Return metadata for a short link.

Response 200:
```json
{
  "code": "Ab12Cd3",
  "original_url": "https://example.com/path",
  "created_at": "2025-10-30T12:34:56.000Z",
  "expires_at": "2025-11-29T12:34:56.000Z",
  "status": "active",
  "click_count": 10,
  "last_accessed_at": "2025-10-30T13:00:01.000Z"
}
```

## GET /api/stats/:code
Return recent click events (up to 200).

Response 200:
```json
{ "code": "Ab12Cd3", "clicks": [{ "clicked_at": "...", "ip": "...", "user_agent": "..." }] }
```

## DELETE /api/:code
Delete a short link and its analytics.
- 204 No Content on success
- 404 Not found

## POST /api/refresh/:code
Extend expiry.

Request JSON:
```json
{ "extendDays": 30 }
```

Response 200: same schema as info

Errors:
- 400 VALIDATION_ERROR
- 404 Not found
