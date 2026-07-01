// Server-to-server relay to diemthi.hungyen.edu.vn.
// Origin sends no Access-Control-Allow-Origin and binds the captcha answer to a
// domain-scoped ASP.NET_SessionId cookie, so this MUST run server-side, not in the browser.
// Stateless: cookie is passed in/out by the caller (routes own persistence).

const ORIGIN_BASE_URL = process.env.ORIGIN_BASE_URL || 'http://diemthi.hungyen.edu.vn';
const REQUEST_TIMEOUT_MS = 10_000;

const BROWSER_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
};

async function withTimeout(fn) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    return await fn(controller.signal);
  } finally {
    clearTimeout(timer);
  }
}

function extractSessionCookie(res) {
  const raw =
    typeof res.headers.getSetCookie === 'function'
      ? res.headers.getSetCookie()
      : (res.headers.get('set-cookie') ? [res.headers.get('set-cookie')] : []);
  for (const entry of raw) {
    const match = entry.match(/ASP\.NET_SessionId=[^;]+/i);
    if (match) return match[0];
  }
  return null;
}

// GET the captcha PNG. Origin creates the ASP.NET session lazily on THIS endpoint (writing the
// captcha answer into Session), not on `/` — so no separate "establish session" call is needed.
// `cookie` may be undefined on the very first call; origin issues a fresh one via Set-Cookie.
export async function fetchCaptcha(cookie) {
  try {
    return await withTimeout(async (signal) => {
      const url = `${ORIGIN_BASE_URL}/TraCuu/GetCaptcha?time=${Date.now()}&choose=1`;
      const res = await fetch(url, {
        headers: cookie ? { ...BROWSER_HEADERS, Cookie: cookie } : BROWSER_HEADERS,
        signal,
      });
      const contentType = res.headers.get('content-type') || '';
      if (!res.ok || !contentType.startsWith('image/')) {
        return { ok: false, error: 'captcha_unavailable' };
      }
      const refreshed = extractSessionCookie(res);
      const pngBuffer = Buffer.from(await res.arrayBuffer());
      return { ok: true, pngBuffer, cookie: refreshed || cookie };
    });
  } catch (err) {
    return { ok: false, error: 'origin_unreachable' };
  }
}

// POST the lookup form (SBD + captcha answer) using the same origin session cookie.
export async function submitLookup(cookie, soBaoDanh, confirmCode) {
  try {
    return await withTimeout(async (signal) => {
      const body = new URLSearchParams({ SOBAODANH: soBaoDanh, ConfirmCode: confirmCode });
      const res = await fetch(`${ORIGIN_BASE_URL}/TraCuu/TraCuu`, {
        method: 'POST',
        headers: {
          ...BROWSER_HEADERS,
          Cookie: cookie,
          'Content-Type': 'application/x-www-form-urlencoded',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body,
        signal,
      });
      const refreshed = extractSessionCookie(res);
      let data;
      try {
        data = await res.clone().json();
      } catch {
        const text = await res.text();
        data = { Message: text.slice(0, 500) };
      }
      return { ok: res.ok, data, cookie: refreshed || cookie };
    });
  } catch (err) {
    return { ok: false, error: 'origin_unreachable' };
  }
}
