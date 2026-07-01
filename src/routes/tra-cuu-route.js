import { Router } from 'express';
import { submitLookup } from '../origin-client.js';
import { logLookup } from '../supabase-client.js';

const router = Router();

const SBD_PATTERN = /^[0-9]{1,15}$/;
const CODE_PATTERN = /^[a-zA-Z0-9]{1,10}$/;

function isBadCaptchaMessage(message) {
  if (!message) return false;
  const normalized = message.toLowerCase();
  return normalized.includes('xác nhận') || normalized.includes('captcha');
}

// POST /api/tra-cuu — validate, relay to origin, log to Supabase, respond.
router.post('/', async (req, res) => {
  const soBaoDanh = String(req.body?.soBaoDanh ?? '').trim();
  const confirmCode = String(req.body?.confirmCode ?? '').trim();

  if (!SBD_PATTERN.test(soBaoDanh) || !CODE_PATTERN.test(confirmCode)) {
    return res.status(400).json({ success: false, message: 'Dữ liệu không hợp lệ' });
  }

  const cookie = req.session.originCookie;
  if (!cookie) {
    return res.json({
      success: false,
      captchaExpired: true,
      message: 'Mã xác nhận đã hết hạn, vui lòng tải lại',
    });
  }

  const result = await submitLookup(cookie, soBaoDanh, confirmCode);
  if (!result.ok && result.error) {
    return res.status(502).json({ success: false, message: 'Không thể kết nối tới hệ thống tra cứu' });
  }

  if (result.cookie) req.session.originCookie = result.cookie;

  const data = result.data || {};
  const diemThi = data.DIEM_THI ?? null;
  const hoTen = data.HO_TEN ?? null;
  const message = data.Message ?? null;
  const success = Boolean(diemThi) && !message;

  await logLookup({ soBaoDanh, diemThi, hoTen, message, success });

  res.json({
    success,
    diemThi,
    hoTen,
    message,
    captchaExpired: !success && isBadCaptchaMessage(message),
  });
});

export default router;
