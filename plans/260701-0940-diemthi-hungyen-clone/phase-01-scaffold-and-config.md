# Phase 01 — Scaffold + Config

## Context Links
- Overview: [plan.md](plan.md)
- Blocks: phases 2, 3 (they need package.json + env contract).

## Overview
- Priority: P1 (foundation)
- Status: pending
- Create the Node/Express project skeleton, dependency manifest, env contract, gitignore.

## Key Insights
- Node 18+ gives native `fetch`/`undici` + `AbortController` → no extra HTTP lib, no transpile (KISS).
- Frontend is static (`public/`) served by the SAME Express app → same-origin, avoids CORS entirely.

## Requirements
- Functional: `npm install` then `npm start` boots a server (server body lands in phase 4).
- Non-functional: secrets only in `.env` (gitignored); `.env.example` documents every var.

## Architecture — final directory layout (target end state, built across phases)
```
CheckPoint/
├── package.json
├── .env.example
├── .env                  # gitignored, user fills in
├── .gitignore
├── db/
│   └── schema.sql        # phase 3
├── src/
│   ├── server.js         # phase 4
│   ├── origin-client.js  # phase 2
│   ├── supabase-client.js# phase 3
│   └── routes/
│       ├── captcha-route.js   # phase 4
│       └── tra-cuu-route.js   # phase 4
└── public/               # phase 5
    ├── index.html
    ├── styles.css
    └── app.js
```

## Related Code Files
- Create: `package.json`, `.env.example`, `.gitignore`.
- Create empty dirs (via first file written into them in later phases): `src/`, `src/routes/`, `public/`, `db/`.
- Modify: none. Delete: none.

## Implementation Steps
1. `package.json` — `"type": "module"` (ESM, matches native fetch usage), scripts:
   `"start": "node src/server.js"`, `"dev": "node --watch src/server.js"`.
   Dependencies: `express`, `express-session`, `@supabase/supabase-js`. Engines: `"node": ">=18"`.
2. `.gitignore` — MUST include: `node_modules/`, `.env`, `.env.*` (but NOT `.env.example`),
   `npm-debug.log*`, `.DS_Store`. Add `!.env.example` to force-track the example.
3. `.env.example` — document every var with placeholder + inline comment:
   ```
   PORT=3000
   ORIGIN_BASE_URL=http://diemthi.hungyen.edu.vn
   SESSION_SECRET=change-me-long-random-string
   SUPABASE_URL=https://YOUR-PROJECT.supabase.co
   SUPABASE_SERVICE_ROLE_KEY=your-service-role-key   # SERVER ONLY — never sent to browser
   ```
4. Add `README.md` (short): setup = copy `.env.example`→`.env`, fill values, run `db/schema.sql`
   in Supabase SQL editor, `npm install`, `npm start`.
5. Run `npm install` to verify manifest resolves.

## Todo List
- [ ] package.json (ESM, scripts, deps, engines)
- [ ] .gitignore (excludes .env + node_modules, keeps .env.example)
- [ ] .env.example (all 5 vars documented)
- [ ] README.md (setup steps)
- [ ] `npm install` succeeds

## Success Criteria
- `npm install` exits 0; `node -e "import('express')"` resolves.
- `git status` (once repo init'd) shows `.env` ignored, `.env.example` tracked.

## Risk Assessment
| Risk | Likelihood | Impact | Mitigation |
|------|-----------|--------|------------|
| `.env` accidentally committed with real service key | Med | High | `.gitignore` before any commit; README warns; key is rotatable in Supabase. |
| ESM/CommonJS mismatch confusion | Low | Low | Commit to ESM everywhere (`type: module`); consistent `import` syntax. |

## Security Considerations
- Service-role key lives only in `.env` (server). Never referenced in `public/`.
- `SESSION_SECRET` must be a long random string (phase 4 signs session cookie with it).

## Next Steps
- Unblocks phase 2 (origin client) and phase 3 (supabase) — can proceed in parallel.
