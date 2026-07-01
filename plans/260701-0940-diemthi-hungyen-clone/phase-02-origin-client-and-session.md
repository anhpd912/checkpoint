# Phase 02 — Origin Client + Session Cookie Relay

## Context Links
- Overview: [plan.md](plan.md)
- Depends on: phase 1 (package.json, `ORIGIN_BASE_URL`). Blocks: phase 4 (routes call this).
- This is the heart of the proxy — the captcha/lookup session-cookie invariant lives here.

## Overview
- Priority: P1 (core proxy logic)
- Status: pending
- Module `src/origin-client.js`: talk server-to-server to `diemthi.hungyen.edu.vn`, obtain +
  carry the `ASP.NET_SessionId` cookie so the captcha shown == captcha validated at submit.

## Key Insights (from verified research)
- `GET /TraCuu/GetCaptcha?time=<ts>&choose=1` returns `image/png` but ONLY with a valid prior
  `ASP.NET_SessionId` cookie (set by first hitting `/`). Captcha answer stored server-side in session.
- `POST /TraCuu/TraCuu` body `SOBAODANH=..&ConfirmCode=..` (form-encoded) MUST reuse the SAME
  session cookie that produced the captcha, else validation fails.
- Origin sends no ACAO → this MUST be server-side (that's the whole reason the module exists).
- The captcha answer↔session binding is a hard invariant: if the lookup uses a different origin
  session than the captcha fetch, every lookup fails with "invalid captcha". Session identity is
  the load-bearing contract passed in/out of this module.

## Data Flow (per function)
```
establishSession()      : GET origin `/`  ─► parse Set-Cookie ─► return { cookie: "ASP.NET_SessionId=..." }
fetchCaptcha(cookie)    : GET origin `/TraCuu/GetCaptcha?time=<now>&choose=1` with Cookie header
                          ─► return { pngBuffer, cookie }  (cookie may be refreshed by Set-Cookie)
submitLookup(cookie,sbd,code): POST origin `/TraCuu/TraCuu` form body + Cookie header
                          ─► parse response body ─► return { ok, data }  (data = full parsed object)
```
Session cookie ENTERS as a string arg and EXITS (possibly refreshed) — the ROUTE layer (phase 4)
owns persisting it per browser. This module is stateless (pure relay) → testable, KISS.

## Requirements
- Functional: given no cookie, `establishSession` yields a usable one; `fetchCaptcha` returns real
  PNG bytes; `submitLookup` returns origin's parsed JSON (or raw text fallback).
- Non-functional: every origin call wrapped in `AbortController` timeout (e.g. 10s) + try/catch;
  never throw raw — return `{ ok:false, error }` so routes render graceful messages.

## Architecture / Component Interactions
- Exported functions: `establishSession()`, `fetchCaptcha(cookie)`, `submitLookup(cookie, soBaoDanh, confirmCode)`.
- Cookie handling: read `Set-Cookie` from origin response headers, extract the `ASP.NET_SessionId=...`
  pair only (drop attributes like `path`/`HttpOnly`), keep as a plain `Cookie:` header value.
- Response parsing: origin lookup likely returns JSON; do `res.json()` inside try, on failure fall
  back to `res.text()` and wrap as `{ Message: <text> }` so callers always get an object.
- Keep file < 200 LOC; if cookie-parsing grows, extract `src/cookie-utils.js`.

## Related Code Files
- Create: `src/origin-client.js`. Possibly `src/cookie-utils.js` (only if origin-client > 200 LOC).
- Read for context: `.env` (`ORIGIN_BASE_URL`). Modify/Delete: none.

## Implementation Steps
1. Read `ORIGIN_BASE_URL` from `process.env` (fallback to the http URL for local dev).
2. `establishSession()`: `fetch(base + '/')`, read `res.headers.getSetCookie()` (Node 18.14+;
   else `res.headers.get('set-cookie')`), extract `ASP.NET_SessionId=...`, return that cookie string.
3. `fetchCaptcha(cookie)`: build url `/TraCuu/GetCaptcha?time=${Date.now()}&choose=1`, send with
   `headers:{ Cookie: cookie }`. Verify `content-type` starts `image/`. Return
   `{ pngBuffer: Buffer.from(await res.arrayBuffer()), cookie: refreshedOrSame }`.
4. `submitLookup(cookie, sbd, code)`: `POST` `/TraCuu/TraCuu`,
   `headers:{ Cookie: cookie, 'Content-Type':'application/x-www-form-urlencoded' }`,
   body `new URLSearchParams({ SOBAODANH: sbd, ConfirmCode: code })`. Parse JSON w/ text fallback.
   Return `{ ok: res.ok, data }` where `data` is the FULL parsed object (preserve `DIEM_THI`,
   `HO_TEN`, `SOBAODANH`, `Message`, and any unexpected fields verbatim).
5. Wrap each fetch in a `withTimeout` helper (AbortController, 10s) + try/catch returning `{ ok:false, error:'origin_unreachable' }`.
6. Send a browser-like `User-Agent` + `Accept` header on origin calls (some ASP.NET sites 403 empty UA).

## Todo List
- [ ] establishSession() returns ASP.NET_SessionId cookie string
- [ ] fetchCaptcha() returns PNG buffer + cookie, validates image content-type
- [ ] submitLookup() returns full parsed origin object, JSON w/ text fallback
- [ ] AbortController timeout + try/catch on every call, never throws raw
- [ ] cookie extraction handles multiple Set-Cookie values
- [ ] file < 200 LOC (extract cookie-utils if needed)

## Success Criteria
- Manual node REPL: `establishSession()` → cookie; `fetchCaptcha(cookie)` → Buffer whose first
  bytes are PNG magic `89 50 4E 47`.
- `submitLookup` against origin returns an object (even a `Message` error is a pass — proves relay works).

## Risk Assessment
| Risk | Likelihood | Impact | Mitigation |
|------|-----------|--------|------------|
| Origin rotates/expires session between captcha & submit | Med | High | Module returns refreshed cookie each call; ROUTE re-persists it; on lookup "invalid captcha", frontend reloads captcha (phase 4/5 error path). Documented, not hand-waved. |
| Origin blocks empty/odd User-Agent (403) | Med | Med | Send realistic UA + Accept headers. |
| Origin down / slow | Low | Med | 10s AbortController timeout → `{ok:false,error}` → frontend shows retry message. |
| `getSetCookie` unavailable on older Node | Low | Med | Require Node 18+ (engines); fallback parse of `get('set-cookie')`. |
| Origin returns HTML (not JSON) on error | Med | Low | text fallback wraps into `{Message: text}` so shape is stable. |

## Security Considerations
- No secrets here. Do not log full cookie values in production logs (session hijack surface) —
  log a redacted marker only.
- Validate nothing here (relay); input validation is the route's job (phase 4) before calling this.

## Next Steps
- Phase 4 wires these into `/api/captcha` and `/api/tra-cuu` and owns per-browser cookie persistence.
