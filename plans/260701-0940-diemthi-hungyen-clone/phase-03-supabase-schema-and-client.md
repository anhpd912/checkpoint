# Phase 03 — Supabase Schema + Logging Client

## Context Links
- Overview: [plan.md](plan.md)
- Depends on: phase 1 (deps + env). Blocks: phase 4 (route calls logger).
- Parallel-safe with phase 2 (disjoint files).

## Overview
- Priority: P1
- Status: pending
- SQL schema for `tra_cuu_logs` + a thin `src/supabase-client.js` that inserts one row per lookup
  attempt (success AND failure — every SBD the user enters is recorded).

## Key Insights
- User-confirmed: store SBD entered AND the result. Failed lookups still logged (user still "entered an SBD").
- Service-role key used server-side only → bypasses RLS safely; never shipped to browser.
- `diem_thi` stored as `text` (raw origin string incl. `*` phúc-khảo markers) — lossless, KISS.
  (jsonb parsing deferred — see plan unresolved Q2.)

## Data Flow
```
tra-cuu route ──logLookup({ soBaoDanh, data, success })──► supabase-client
   builds row { so_bao_danh, diem_thi, ho_ten, message, success } ──► supabase.from('tra_cuu_logs').insert()
   insert failure is swallowed+logged (logging must NEVER break the user's lookup response)
```

## Requirements
- Functional: one row inserted per `/api/tra-cuu` call regardless of outcome.
- Non-functional: insert errors are caught and logged server-side but do NOT fail the API response
  to the user (logging is best-effort, not on the critical path).

## Architecture
- `db/schema.sql` — table + sensible defaults + index on `so_bao_danh` (common query) + `created_at`.
- `src/supabase-client.js` — create client once from env; export `logLookup(entry)`.
  `entry` shape: `{ soBaoDanh, diemThi?, hoTen?, message?, success }` → maps to snake_case columns.
- Field extraction from origin `data` (which uses origin's ALL-CAPS keys) happens in the ROUTE
  (phase 4) — this module just takes clean args. Keeps mapping in one place, DRY.

## Schema (db/schema.sql)
```sql
create table if not exists public.tra_cuu_logs (
  id           bigint generated always as identity primary key,
  so_bao_danh  text        not null,
  diem_thi     text,               -- raw origin score string, nullable on failure
  ho_ten       text,
  message      text,               -- origin error/message when lookup failed
  success      boolean     not null default false,
  created_at   timestamptz not null default now()
);
create index if not exists tra_cuu_logs_so_bao_danh_idx on public.tra_cuu_logs (so_bao_danh);
create index if not exists tra_cuu_logs_created_at_idx  on public.tra_cuu_logs (created_at desc);
```
- RLS: leave disabled (server uses service-role key). If user later exposes reads to browser,
  enable RLS + policies — noted for future, YAGNI now.

## Related Code Files
- Create: `db/schema.sql`, `src/supabase-client.js`.
- Read for context: `.env` (`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`). Modify/Delete: none.

## Implementation Steps
1. Write `db/schema.sql` exactly as above. User runs it in Supabase SQL editor (README step).
2. `src/supabase-client.js`: `import { createClient } from '@supabase/supabase-js'`; init once with
   `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY`, `{ auth: { persistSession: false } }`.
3. Export `async function logLookup({ soBaoDanh, diemThi=null, hoTen=null, message=null, success })`:
   `insert` one row; wrap in try/catch; on error `console.error('supabase log failed', err)` and return
   (do NOT rethrow).
4. Guard: if env vars missing, log a clear warning at startup and make `logLookup` a no-op so local
   dev without Supabase still runs (frontend/proxy testable independently). Note this in README.

## Todo List
- [ ] db/schema.sql (table + 2 indexes, idempotent `if not exists`)
- [ ] supabase-client.js singleton from env (persistSession:false)
- [ ] logLookup() inserts one row, snake_case mapping
- [ ] insert errors caught, never rethrown (best-effort logging)
- [ ] missing-env guard → no-op + warning (local dev grace)

## Success Criteria
- After running schema, `select * from tra_cuu_logs` exists and is empty.
- Calling `logLookup({soBaoDanh:'TEST', success:false, message:'x'})` inserts exactly one row.
- Killing Supabase creds does NOT crash the server (no-op path).

## Risk Assessment
| Risk | Likelihood | Impact | Mitigation |
|------|-----------|--------|------------|
| Logging failure breaks user lookup | Low | High | try/catch, never rethrow; logging off critical path. |
| Service-role key leaked to client | Low | High | Key only in server module + `.env`; never imported by `public/`. |
| PII concern (names/scores in a log table) | Med | Med | Data is user-initiated self-lookup of public exam results; low volume. Note in security. |
| Schema drift if columns change later | Low | Low | `if not exists` idempotent; migrations additive. |

## Security Considerations
- Service-role key server-only. Consider enabling RLS later if any browser-facing read is added.
- Table holds SBD + names + scores → treat as low-sensitivity but real PII; restrict Supabase
  dashboard access; do not expose a public read endpoint (none planned).

## Next Steps
- Phase 4 imports `logLookup` and calls it inside `/api/tra-cuu` after `submitLookup`.
