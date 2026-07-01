---
title: "Diemthi Hung Yen Score Lookup Clone"
description: "Clone of diemthi.hungyen.edu.vn with Express proxy to real API + Supabase logging"
status: pending
priority: P2
effort: 6h
branch: main
tags: [express, proxy, supabase, frontend, vanilla-js, clone]
created: 2026-07-01
---

# Diemthi Hung Yen Score Lookup Clone

Clone the single-page exam-score lookup at `http://diemthi.hungyen.edu.vn/`. Frontend mirrors
the original form UX; a thin Node/Express proxy relays the ASP.NET session cookie so captcha +
lookup hit the REAL origin API (no mock data); every submitted SBD + result is logged to Supabase.

## Why a proxy (architecture in one line)

Origin sends NO `Access-Control-Allow-Origin` and its captcha answer lives in a domain-scoped
`ASP.NET_SessionId` cookie → browser cross-origin calls are blocked. So Express talks
server-to-server, holds one origin session per visitor, and exposes same-origin `/api/*`.

## Data Flow (high level)

```
Browser ──GET /api/captcha──► Express ──(session cookie jar)──► origin / + /TraCuu/GetCaptcha
   ▲                              │  stores origin ASP.NET_SessionId keyed to browser session
   └──────── PNG stream ──────────┘
Browser ──POST /api/tra-cuu──► Express ──► origin /TraCuu/TraCuu (same session cookie)
   ▲                              │  parse JSON ─► write row to Supabase (success OR failure)
   └──────── JSON result ─────────┘
```

## Phases

| # | Phase | File | Status | Effort | Blockers |
|---|-------|------|--------|--------|----------|
| 1 | Scaffold + config | [phase-01-scaffold-and-config.md](phase-01-scaffold-and-config.md) | done | 45m | — |
| 2 | Origin client (captcha + lookup) | [phase-02-origin-client-and-session.md](phase-02-origin-client-and-session.md) | done | 1.5h | 1 |
| 3 | Supabase schema + client | [phase-03-supabase-schema-and-client.md](phase-03-supabase-schema-and-client.md) | done | 1h | 1 |
| 4 | Express routes + server | [phase-04-express-routes-and-server.md](phase-04-express-routes-and-server.md) | done | 1h | 2,3 |
| 5 | Frontend page + JS | [phase-05-frontend-page-and-js.md](phase-05-frontend-page-and-js.md) | done | 1h | 4 |
| 6 | Manual testing + validation | [phase-06-testing-and-validation.md](phase-06-testing-and-validation.md) | done | 45m | 5 |

## Post-implementation note
`establishSession()` (originally planned in phase 2) was removed: the origin sets NO cookie on
`GET /` — the ASP.NET session is created lazily by `GetCaptcha` itself (that's where it writes the
captcha answer into Session). `fetchCaptcha(cookie)` now runs standalone; first call passes no
cookie and origin issues one via `Set-Cookie`, which we persist per-browser same as before.
Verified end-to-end: real captcha PNG via `/api/captcha`, real error+`captchaExpired` relay via
`/api/tra-cuu`, one row written to Supabase `tra_cuu_logs` after schema was applied.

## Key Dependencies

- Node 18+ (native `fetch`/`undici`, `AbortController`). No transpile step (KISS).
- npm: `express`, `express-session`, `@supabase/supabase-js`. (`undici` bundled in Node 18+.)
- External: live reachability of `diemthi.hungyen.edu.vn`; a Supabase project (user creates).
- Env vars via `.env` (see phase 1): `PORT`, `ORIGIN_BASE_URL`, `SESSION_SECRET`,
  `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`.

## File Ownership (no overlap between parallel work)

- Phase 2 owns `src/origin-client.js`. Phase 3 owns `src/supabase-client.js` + `db/schema.sql`.
  Phase 2 & 3 CAN run in parallel (disjoint files). Phase 4 owns `src/routes/*` + `src/server.js`
  and only imports 2 & 3. Phase 5 owns `public/*`.

## Success Criteria (whole plan)

- `npm start` serves the page at `http://localhost:PORT/`; page visually matches original intent.
- Captcha image loads from `/api/captcha` (real origin PNG).
- Submitting a real SBD + correct captcha returns the real `DIEM_THI` from origin.
- Every submit (success or failure) creates exactly one row in Supabase `tra_cuu_logs`.
- `.env` and `node_modules` are gitignored; service-role key never reaches the browser.

## Unresolved Questions

1. Confirm final Supabase table name — plan assumes `tra_cuu_logs`. Change if user prefers.
2. Store `diem_thi` as `text` (raw origin string, incl. `*` markers) or parse to `jsonb`?
   Plan defaults to `text` (KISS, lossless). Confirm if structured querying is desired later.
3. Deploy target later: single Express host (Railway/Render/VPS) vs serverless? Serverless breaks
   in-memory session store — would need Redis/Supabase-backed session. Out of scope now; flag for later.
4. Rate-limiting: add `express-rate-limit` now or defer? Plan defers (YAGNI) but notes it in phase 4.
5. Confirm exact origin JSON success field name is `DIEM_THI` (inferred from page JS). Phase 2
   captures the FULL response object so any field-name surprise is preserved regardless.
