import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

const isConfigured = Boolean(SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY);

if (!isConfigured) {
  console.warn(
    '[supabase-client] SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not set — lookup logging is a no-op.'
  );
}

const client = isConfigured
  ? createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } })
  : null;

// Best-effort: never throws, never blocks the caller's response to the user.
export async function logLookup({ soBaoDanh, diemThi = null, hoTen = null, message = null, success }) {
  if (!client) return;
  try {
    const { error } = await client.from('tra_cuu_logs').insert({
      so_bao_danh: soBaoDanh,
      diem_thi: diemThi,
      ho_ten: hoTen,
      message,
      success,
    });
    if (error) console.error('[supabase-client] insert failed', error.message);
  } catch (err) {
    console.error('[supabase-client] logLookup threw', err);
  }
}
