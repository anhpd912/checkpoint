# Diemthi Hung Yen Score Lookup Clone

Clone of the single-page exam-score lookup at `diemthi.hungyen.edu.vn`. A thin Express proxy
relays the origin's ASP.NET session cookie so captcha + lookup hit the real origin API. Every
submitted SBD (số báo danh) and its result get logged to Supabase.

Why a proxy: the origin sends no CORS headers and its captcha answer lives in a domain-scoped
session cookie, so the browser can't call it directly. See `plans/260701-0940-diemthi-hungyen-clone/plan.md`.

## Setup

1. `cp .env.example .env` and fill in the values (`SESSION_SECRET` = any long random string).
2. Create a Supabase project, then run `db/schema.sql` in the Supabase SQL editor.
3. Fill `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` (service role, not anon) into `.env`.
4. `npm install`
5. `npm start` (or `npm run dev` for auto-restart)
6. Open `http://localhost:3000`

Without Supabase creds configured, the server still runs — logging becomes a no-op (see
`src/supabase-client.js`).
