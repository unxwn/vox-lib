# Contract: The Production Host

**Feature**: `specs/010-production-deployment/` | Requirements FR-001 to FR-011, FR-041 | Research R4 to R9, R19

The API serves the built frontend when `Site:Root` names a directory. This contract is what any
request to the public site gets back. Development (`Site:Root` unset) is unchanged: Vite serves the
frontend and proxies `/api`.

## 1. Pipeline order

```text
ClientAddress (R6)              when ReverseProxy:Mode is not None
ExceptionHandler, StatusCodePages
HSTS, HTTPS redirection         Production only
SecurityHeaders (section 4)     every response
RequestLog (R19)
RateLimiter, Authentication, Authorization
NoIndex for /api/ (section 5)
Site (section 2)                when Site:Root is set; not /api/, not /health
Endpoints (/health, /api/…)
```

## 2. Resolving a request (`GET` and `HEAD`, not `/api/`, not `/health`)

| Step | Condition                                                                              | Answer                                                             |
| ---- | -------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| 1    | `redirectFor(path)` has a destination                                                  | `301`, `Location: <destination><original query>`                   |
| 2    | `Root/path` is a file                                                                  | `200`, the file                                                    |
| 3    | `Root/path/index.html` exists (`Root/index.html` for `/`; a trailing slash is ignored) | `200`, that document                                               |
| 4    | `looksLikeAFile(path)`                                                                 | `404`, `Content-Type: text/plain; charset=utf-8`, body `Not found` |
| 5    | otherwise                                                                              | `200`, `Root/__spa-fallback.html`, `X-Robots-Tag: noindex`         |

Any other method on a non-API path answers `405`. Paths are matched case-sensitively, as the files
are named. A path containing `..` or a backslash never reaches the file system (`400`).

## 3. Content types, caching and compression

| What                                           | Content type                | `Cache-Control`                        | Compressed |
| ---------------------------------------------- | --------------------------- | -------------------------------------- | ---------- |
| `/assets/*` (Vite output, hashed names)        | by extension                | `public, max-age=31536000, immutable`  | text types |
| Generated documents (`index.html`), fallback   | `text/html; charset=utf-8`  | `no-cache` with `ETag`                 | yes        |
| Route data (`*.data`)                          | `text/x-script`             | `no-cache` with `ETag`                 | yes        |
| `sitemap.xml`, `robots.txt`, `site-rules.json` | by extension                | `no-cache` with `ETag`                 | yes        |
| `/fonts/*`, `favicon.svg`                      | by extension                | `public, max-age=86400`                | svg only   |
| `.webmanifest` (later)                         | `application/manifest+json` | `no-cache` with `ETag`                 | yes        |
| `/api/*`                                       | as today                    | as today (`no-store` where 005 set it) | no         |

Compression is Brotli, else gzip, for `text/*`, `application/javascript`, `application/json`,
`image/svg+xml` and `text/x-script`, and only for responses from section 2.

## 4. Security headers (every response, Production)

| Header                       | Value                                                          |
| ---------------------------- | -------------------------------------------------------------- |
| `Strict-Transport-Security`  | `max-age=31536000` (configurable, R7); HTTPS responses only    |
| `X-Content-Type-Options`     | `nosniff`                                                      |
| `Referrer-Policy`            | `strict-origin-when-cross-origin`                              |
| `X-Frame-Options`            | `DENY`                                                         |
| `Permissions-Policy`         | `camera=(), microphone=(), geolocation=(), payment=(), usb=()` |
| `Cross-Origin-Opener-Policy` | `same-origin`                                                  |
| `Content-Security-Policy`    | below                                                          |

```text
default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline';
img-src 'self' data: {covers}; media-src {audio}; font-src 'self'; connect-src 'self';
frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none';
upgrade-insecure-requests          (only when App:BaseAddress is https)
```

`{covers}` is the origin (scheme, host, port) of `Covers:PublicBaseUrl`; `{audio}` the origin of
an address signed for `Audio:ServiceUrl` (`StorageOrigin`): with path style off, as in production, the
bucket is part of the host. Both are read at start; an empty one is omitted from its directive. Development
sends no `Content-Security-Policy` and no HSTS.

## 5. Indexing

| Response                                                 | `X-Robots-Tag` |
| -------------------------------------------------------- | -------------- |
| Anything under `/api/`, including errors                 | `noindex`      |
| The fallback document (section 2 step 5)                 | `noindex`      |
| Generated documents, `sitemap.xml`, `robots.txt`, assets | `noindex` while the site is closed (2026-12-11), absent before |
| `/health`                                                | absent         |

The emitted `robots.txt` ends with `Sitemap: {VOXLIB_SITE_ORIGIN}/sitemap.xml`, absolute.

## 6. Client address and scheme

| `ReverseProxy:Mode`   | `RemoteIpAddress` becomes                                                                             | `Scheme` becomes                          |
| --------------------- | ----------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| `None`                | the connecting address                                                                                | as connected                              |
| `Fly`                 | `Fly-Client-IP`, if it parses                                                                         | `X-Forwarded-Proto`, if `http` or `https` |
| `FlyBehindCloudflare` | `CF-Connecting-IP` if `Fly-Client-IP` is inside `ReverseProxy:CloudflareRanges`, else `Fly-Client-IP` | as for `Fly`                              |

`X-Forwarded-For` is never read. A header that does not parse leaves the value as connected.
`None` is the value for a host with no proxy in front (the local production run, CI's smoke run).
Development and the test host may leave the setting unset, which means `None`; Production requires it
to be set explicitly, so a deployment behind a proxy cannot forget it and put every visitor in one
rate limit budget.

## 7. Health

```yaml
GET /health:
  200:
    application/json:
      status: "ok"
      utc: date-time
      revision: string   # the image's SOURCE_REVISION; "development" when unset
```

No database access, no authentication, no `X-Robots-Tag`. The platform's check calls it over its
private network every 30 seconds with a 5-second timeout and a 10-second grace period. That check
does not send the public host name, so `/health` is exempt from host filtering (`Hosting/HealthHost.cs`
rewrites its `Host` to the first named entry of `AllowedHosts` ahead of the filter); every other path
is refused for a host not in `AllowedHosts`. `fly.toml` needs no `Host` header, and the domain move
cannot break the check.

## 8. What a production instance refuses to do at start

| Condition                                                      | Behaviour                                                 |
| -------------------------------------------------------------- | --------------------------------------------------------- |
| A required setting is empty                                    | logs every missing name, exits `2`                        |
| `Site:Root` set but its `site-rules.json` missing or malformed | logs it, exits `2`                                        |
| Pending migrations                                             | logs `critical` naming them, exits `3`                    |
| Database unreachable for the migration check                   | logs a warning, starts; data requests fail as unavailable |
