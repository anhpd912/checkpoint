# Phase 06 — Testing + Validation

## Context Links
- Overview: [plan.md](plan.md)
- Depends on: phases 1–5 complete.

## Overview
- Priority: P1
- Status: pending
- Manual + curl validation of the full chain. Captcha needs a human to read the PNG (no OCR), so
  true end-to-end lookup verification is a manual step by the user.

## Key Insights
- Automated end-to-end is limited by the captcha: the correct `ConfirmCode` can only be obtained by
  a human viewing the PNG (or OCR, out of scope). So: automate everything up to the captcha wall;
  human confirms the final lookup.

## Test Matrix
| Layer | What | How | Type |
|-------|------|-----|------|
| origin-client | `establishSession` returns cookie | node REPL / small script | unit-ish (live origin) |
| origin-client | `fetchCaptcha` returns PNG magic bytes | script asserts `89504E47` | unit-ish |
| supabase-client | `logLookup` inserts a row | call with dummy data, `select` in Supabase | integration |
| supabase-client | missing-env → no-op, no crash | unset env, call logLookup | unit |
| /api/captcha | returns image/png, sets cookie | `curl -c jar -o c.png -D -` | integration |
| /api/tra-cuu | invalid input → 400 | `curl` bad body | integration |
| /api/tra-cuu | expired/missing session → captchaExpired | `curl` without jar | integration |
| /api/tra-cuu | valid lookup → success + Supabase row | manual (human reads captcha) | e2e |
| frontend | wrong captcha → error + reload | browser | e2e (manual) |
| frontend | correct lookup → DIEM_THI shown | browser | e2e (manual) |
| frontend | two browsers → independent captchas | two profiles | e2e (manual) |

## Implementation Steps
1. Start server: `npm start`. Confirm boot log + no missing-env warnings (or expected ones).
2. Captcha curl: `curl -c jar.txt -s http://localhost:3000/api/captcha -o captcha.png -D headers.txt`.
   Verify `headers.txt` has `content-type: image/png` + a `Set-Cookie` for our session; open
   `captcha.png` to read the code visually.
3. Invalid-input curl: POST `/api/tra-cuu` with empty `soBaoDanh` → expect `400` + VN message.
4. No-session curl: POST `/api/tra-cuu` with a fresh jar (no captcha fetched) → expect `captchaExpired:true`.
5. Valid lookup (manual): using `jar.txt` from step 2 + the human-read code + a real SBD, POST
   `/api/tra-cuu` → expect `{success:true, diemThi:...}`. Then `select * from tra_cuu_logs order by
   created_at desc limit 1` in Supabase → confirm the row (matches SBD + success + diem_thi).
6. Failure logging: submit a real SBD with a WRONG captcha → expect `success:false`; confirm a row is
   STILL written (`success=false`, `message` populated).
7. Browser e2e: open `/`, verify captcha renders, wrong code → error + captcha reloads, correct code
   → DIEM_THI shown. Optionally `/run` + screenshot for the user.
8. Two-session isolation: two browser profiles / two cookie jars get different captchas; a lookup in
   one does not consume the other's session.

## Todo List
- [ ] server boots clean
- [ ] /api/captcha returns PNG + Set-Cookie
- [ ] invalid input → 400 VN message
- [ ] no-session POST → captchaExpired
- [ ] valid lookup → success + Supabase row (manual captcha read)
- [ ] wrong captcha → success:false BUT row still logged
- [ ] browser e2e: render / error+reload / success render
- [ ] two-session isolation holds

## Success Criteria
- All matrix rows pass. Every `/api/tra-cuu` call (pass or fail) yields exactly one `tra_cuu_logs` row.
- No server crash across the run; no secret leaked in any client response (grep response bodies for key).

## Risk Assessment
| Risk | Likelihood | Impact | Mitigation |
|------|-----------|--------|------------|
| Origin down during test → false failure | Med | Med | Retry later; distinguish `origin_unreachable` from logic errors in logs. |
| Captcha expires before human types it | Med | Low | Reload captcha + retry; expected behavior, part of the flow. |
| Duplicate rows if route retries internally | Low | Med | Confirm `logLookup` called exactly once per request (single call site in route). |

## Security Considerations
- Grep every API response body for `SUPABASE_SERVICE_ROLE_KEY` / cookie values → must be absent.
- Confirm `.env` not staged before any commit.

## Next Steps
- Post-validation: consider adding `express-rate-limit` (plan Q4) + deploy target decision (plan Q3).
- Update `docs/` (codebase-summary, system-architecture) per project docs-management rules.
