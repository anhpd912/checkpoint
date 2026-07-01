import { Router } from 'express';
import { fetchCaptcha } from '../origin-client.js';

const router = Router();

// GET /api/captcha — reuse this browser's origin session cookie if we have one; origin issues a
// fresh one on the first call (session is created lazily by GetCaptcha itself).
router.get('/', async (req, res) => {
  const cookie = req.session.originCookie;
  const captcha = await fetchCaptcha(cookie);
  if (!captcha.ok) {
    return res.status(502).json({ error: 'captcha_unavailable' });
  }

  req.session.originCookie = captcha.cookie;
  res.set('Cache-Control', 'no-store');
  res.type('png').send(captcha.pngBuffer);
});

export default router;
