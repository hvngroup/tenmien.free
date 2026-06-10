import { createClient } from '@supabase/supabase-js';

/**
 * Supabase admin client (service_role) — CHỈ dùng server-side (route handler).
 * Dùng để generateLink lấy mã OTP rồi tự gửi qua Resend (không phụ thuộc SMTP/template Supabase).
 * service_role key có full quyền DB → tuyệt đối không expose ra client.
 */
export function getSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('SUPABASE_SERVICE_ROLE_KEY / URL chưa set');
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}
