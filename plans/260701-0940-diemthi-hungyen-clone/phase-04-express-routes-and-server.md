# Phase 04 — Express Routes + Server (per-browser session)

## Context Links
- Overview: [plan.md](plan.md)
- Depends on: phase 2 (`origin-client`), phase 3 (`supabase-client`). Blocks: phase 5 (frontend calls these).

## Overview
- Priority: P1
- Status: pending
- `src/server.js` (Express app, static serving, session middleware) + `src/routes/captcha-route.js`
  + `src/routes/tra-cuu-route.js`. This layer OWNS per-browser persistence of the origin session cookie.

## Key Insights — the session-binding contract (critical)
- The captcha PNG and the lookup MUST use the SAME origin `ASP.NET_SessionId`. We bind that origin
  cookie to OUR browser's `express-session` (our own signed cookie). Flow:
  - `/api/captcha`: if `req.session.originCookie` absent → `establishSession()`; then `fetchCaptcha`;
    store returned (possibly refreshed) cookie back into `req.session.originCookie`.
  - `/api/tra-cuu`: read `req.session.originCookie`, pass to `submitLookup`; store refreshed cookie back.
- Lifetime check: `express-session` default store is in-memory (MemoryStore) → one entry per browser
  session, process-scoped. Fine for single-instance local/simple deploy. Multi-instance/serverless
  would need a shared store — flagged in plan Q3. Confirmed: state is per-browser-session, not global,
  so two visitors don't collide on each other's captcha.

## Data Flow
```
GET /api/captcha:
  req.session.originCookie? ── no ─► establishSession() ─► store
                            └─ yes ─► reuse
  fetchCaptcha(cookie) ─► store refreshed cookie ─► res.type('png').send(buffer)
  set Cache-Control: no-store (captcha must never be cached)

POST /api/tra-cuu  { soBaoDanh, confirmCode }:
  validate inputs ─► submitLookup(req.session.originCookie, sbd, code)
  ─► store refreshed cookie
  ─► extract fields from origin data (DIEM_THI/HO_TEN/SOBAODANH/Message)
  ─► logLookup({...}) (best-effort)
  ─► res.json({ success, diemThi, hoTen, message })
```

## Requirements
- Functional: same-origin `/api/captcha` (image/png) + `/api/tra-cuu` (JSON); static `public/` served at `/`.
- Non-functional: input validation before any origin call; graceful JSON errors; no unhandled rejections.

## Architecture / Component Interactions
- `server.js`: `express()`, `express.json()`, `express.static('public')`, `express-session`
  (`secret: SESSION_SECRET`, `resave:false`, `saveUninitialized:true` so a session exists on first
  captcha fetch, `cookie:{ httpOnly:true, sameSite:'lax' }`). Mount both routers. Listen on `PORT`.
- Routers thin: each ~40-60 LOC → under 200 LOC rule. Field mapping origin→our-shape lives in
  `tra-cuu-route` (single place, DRY).
- Error path: if `submitLookup` returns `{ok:false}` OR data indicates invalid captcha, respond
  `{ success:false, message, captchaExpired:true? }` so frontend knows to reload captcha.

## Related Code Files
- Create: `src/server.js`, `src/routes/captcha-route.js`, `src/routes/tra-cuu-route.js`.
- Read for context: `src/origin-client.js`, `src/supabase-client.js`, `.env`.
- Modify/Delete: none.

## Implementation Steps
1. `server.js`: assemble middleware + static + session (config above) + mount routers + `app.listen`.
2. `captcha-route.js` (`GET /`): session-cookie get-or-establish, `fetchCaptcha`, persist refreshed
   cookie, set `Cache-Control:no-store`, `res.type('png').send(buffer)`. On origin failure → 502 JSON
   `{ error:'captcha_unavailable' }`.
3. `tra-cuu-route.js` (`POST /`):
   a. Validate `soBaoDanh`: required, trim, `^[0-9]{1,15}$` (digits only — SBD numeric). `confirmCode`:
      required, trim, length 1–10, alphanumeric. Reject → `400 {success:false, message:'Dữ liệu không hợp lệ'}`.
   b. If no `req.session.originCookie` → treat as expired: `{success:false, captchaExpired:true, message:'Mã xác nhận đã hết hạn, vui lòng tải lại'}`.
   c. `submitLookup(cookie, sbd, code)`; persist refreshed cookie.
   d. Interpret result: define `success` = origin returned a `DIEM_THI` (non-empty) and no error
      `Message`. Extract `diemThi = data.DIEM_THI ?? null`, `hoTen = data.HO_TEN ?? null`,
      `message = data.Message ?? null`.
   e. `await logLookup({ soBaoDanh: sbd, diemThi, hoTen, message, success })` (best-effort, awaited but non-fatal).
   f. Respond `res.json({ success, diemThi, hoTen, message })`. Include `captchaExpired:true` if origin
      message signals bad/expired captcha (frontend auto-reloads captcha then).
4. Central error handler middleware → JSON `{error:'server_error'}`, log server-side.
5. Mount `/api/captcha` and `/api/tra-cuu` prefixes in `server.js`.

## Todo List
- [ ] server.js: static + json + session + routers + listen
- [ ] captcha-route: get-or-establish cookie, stream PNG, no-store, persist refreshed cookie
- [ ] tra-cuu-route: validate → submit → map fields → logLookup → json
- [ ] input validation (SBD digits, confirmCode alnum) rejects before origin call
- [ ] captchaExpired path returned when session missing / origin says bad captcha
- [ ] central error handler, no unhandled rejections
- [ ] each router file < 200 LOC

## Success Criteria
- `curl -c jar -s localhost:3000/api/captcha -o c.png` → valid PNG; `file c.png` says PNG.
- `curl -b jar -X POST localhost:3000/api/tra-cuu -H 'content-type: application/json' -d '{"soBaoDanh":"...","confirmCode":"<read from c.png>"}'`
  → JSON with `success` + fields; a Supabase row appears.
- Two separate cookie jars get independent captchas (no cross-session bleed).

## Risk Assessment
| Risk | Likelihood | Impact | Mitigation |
|------|-----------|--------|------------|
| Origin session expires between captcha fetch and submit | Med | High | Detect via origin error/`{ok:false}` → return `captchaExpired:true`; frontend reloads captcha + clears input. Explicit, tested error path — NOT hand-waved. |
| MemoryStore lost on restart → user mid-flow gets expired captcha | Med | Low | Acceptable for scope; frontend reload recovers. Shared store deferred (plan Q3). |
| Missing input validation → junk forwarded to origin | Low | Med | Strict regex validation before `submitLookup`. |
| `saveUninitialized:true` creates sessions for bots hitting `/` | Low | Low | Low volume, self-lookup app; acceptable. Rate-limit deferred (plan Q4). |
| Session fixation | Low | Med | `express-session` rotates its own id; origin cookie is server-held, not client-settable. |

## Security Considerations
- Session cookie `httpOnly` + signed with `SESSION_SECRET`; origin cookie never exposed to browser.
- Input validation blocks injection/oversized payloads to origin.
- Do not log full origin cookie or full request bodies with PII beyond what Supabase already stores.
- Abuse note (informational, not a blocker): we proxy a government site; intended for low-volume
  self-lookups. `express-rate-limit` can be added later (plan Q4) if abuse appears.

## Next Steps
- Phase 5 frontend consumes `/api/captcha` (as `<img src>`) and `POST /api/tra-cuu` (fetch JSON).
