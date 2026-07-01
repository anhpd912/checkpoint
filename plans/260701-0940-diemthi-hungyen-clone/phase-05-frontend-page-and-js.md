# Phase 05 — Frontend Page + Vanilla JS

## Context Links
- Overview: [plan.md](plan.md)
- Depends on: phase 4 (`/api/captcha`, `/api/tra-cuu`). Blocks: phase 6 (testing).

## Overview
- Priority: P1
- Status: pending
- Single static page in `public/` that mirrors the original form UX and calls our OWN same-origin
  `/api/*`. Vanilla HTML/CSS/JS, no framework (KISS, YAGNI).

## Key Insights
- Original is a jQuery single page: form `SearchTSForm`, inputs `SOBAODANH` + `ConfirmCode`, captcha
  image, submit via `dosubmit()`, result shows `DIEM_THI`. We replicate intent, not exact CSS.
- Because we serve from the same origin, `<img src="/api/captcha">` and `fetch('/api/tra-cuu')`
  Just Work — no CORS, session cookie auto-sent.

## Data Flow
```
page load ─► <img id=captcha src="/api/captcha?t=<now>">  (cache-busted)
[Tải lại captcha] click ─► set img.src = /api/captcha?t=<now again>
submit ─► preventDefault ─► client-validate (non-empty, SBD digits)
       ─► fetch POST /api/tra-cuu {soBaoDanh, confirmCode}
       ─► render: success → show DIEM_THI (+ HO_TEN if present)
                  failure → show message; if captchaExpired → auto-reload captcha + clear code field
```

## Requirements
- Functional: load captcha, submit lookup, display result or error like the original; reload-captcha button.
- Non-functional: accessible labels, Vietnamese text, mobile-friendly simple CSS, loading state on submit.

## Architecture / Files (all in public/, each small)
- `public/index.html` — header "SỞ GIÁO DỤC VÀ ĐÀO TẠO HƯNG YÊN" / "TRA CỨU ĐIỂM THI TỐT NGHIỆP
  THPT", form: label "Số báo danh" + input, captcha `<img>` + label "Mã xác nhận" + input + "Tải lại"
  link, "Tra cứu" submit button, `<div id="result">` region (`aria-live="polite"`).
- `public/styles.css` — simple centered card, header bar, form spacing. Keep < 200 lines.
- `public/app.js` — wire captcha reload, submit handler, render logic. Keep < 200 lines.

## Related Code Files
- Create: `public/index.html`, `public/styles.css`, `public/app.js`.
- Read for context: phase-04 route response shape `{success, diemThi, hoTen, message, captchaExpired?}`.
- Modify/Delete: none.

## Implementation Steps
1. `index.html`: semantic form, `lang="vi"`, `<meta charset utf-8>` + viewport. Inputs:
   `id=soBaoDanh` (inputmode numeric), `id=confirmCode`. Captcha `<img id=captcha alt="Mã xác nhận">`
   + `<button type=button id=reloadCaptcha>Tải lại</button>`. Submit `<button type=submit>Tra cứu</button>`.
   `<div id=result aria-live=polite>`. Link app.js + styles.css.
2. `app.js`:
   - `loadCaptcha()`: `captcha.src = '/api/captcha?t=' + Date.now()` (cache-bust). Call on load + reload click.
   - form `submit` handler: `preventDefault`; trim values; client validate (SBD `^[0-9]{1,15}$`,
     code non-empty) → inline error if invalid; disable button + show "Đang tra cứu...".
   - `fetch('/api/tra-cuu', {method:'POST', headers:{'content-type':'application/json'},
     body: JSON.stringify({soBaoDanh, confirmCode})})`; parse JSON.
   - render: if `success` → result HTML showing `DIEM_THI` (and `HO_TEN` if present); else show
     `message` (fallback generic VN error). If `captchaExpired` → `loadCaptcha()` + clear code field
     + focus code input.
   - always re-enable button in `finally`.
3. `styles.css`: centered card layout, header band, readable Vietnamese typography, responsive width,
   distinct success vs error result styling (green/red border).

## Todo List
- [ ] index.html mirrors original labels/structure, lang=vi, utf-8
- [ ] captcha <img> loads /api/captcha with cache-bust
- [ ] reload-captcha button re-fetches captcha
- [ ] submit handler: validate → fetch → render, loading state, finally re-enable
- [ ] captchaExpired → auto reload captcha + clear code + focus
- [ ] success shows DIEM_THI (+ HO_TEN if present); error shows message
- [ ] styles.css < 200 lines, responsive, success/error styling

## Success Criteria
- Visiting `/` shows the form + a real captcha image.
- Wrong captcha → error message + captcha reloads.
- Correct SBD + captcha → real DIEM_THI rendered; a Supabase row is written.
- Layout readable on mobile width (360px).

## Risk Assessment
| Risk | Likelihood | Impact | Mitigation |
|------|-----------|--------|------------|
| Captcha cached by browser → stale/expired | Med | Med | Cache-bust query param + server `no-store`. |
| User double-submits | Low | Low | Disable submit button during in-flight request. |
| Origin returns unexpected field names | Low | Low | Backend passes through; frontend renders `diemThi`/`hoTen` defensively (optional chaining). |
| XSS via origin-returned string injected as innerHTML | Low | Med | Render result via `textContent` (or escape) not raw `innerHTML`. |

## Security Considerations
- Render origin-provided strings with `textContent`/escaping to prevent injected-HTML XSS.
- No secrets in frontend; only same-origin `/api/*` calls.

## Next Steps
- Phase 6 validates end-to-end (captcha requires human read of PNG — manual step).
