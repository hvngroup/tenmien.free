import { ensureUser } from '../db/watchlist';
import { getSupabaseServer, supabaseConfigured } from './supabase/server';

export interface CurrentUser {
  id: string;
  email: string;
}

/**
 * User hiện tại (server-side).
 * - Prod: lấy từ Supabase Auth session.
 * - Dev (chưa cấu hình Supabase): dùng DEV_USER_ID để test watchlist UI local.
 * Đồng bộ vào public.users (ensureUser) để subscriptions tham chiếu được.
 */
/**
 * Email được phép MUA domain (trừ tiền tài khoản BKNS chung). CHỈ owner.
 * Mặc định rhumphan@gmail.com; override qua BUY_OWNER_EMAILS (phẩy ngăn cách).
 */
export function isBuyOwner(email?: string | null): boolean {
  if (!email) return false;
  const list = (process.env.BUY_OWNER_EMAILS ?? 'rhumphan@gmail.com')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return list.includes(email.toLowerCase());
}

export async function getCurrentUser(): Promise<CurrentUser | null> {
  // Dev bypass: nếu DEV_USER_ID được set (chỉ ở local), dùng user giả để test —
  // KHÔNG set biến này ở prod (prod dùng Supabase Auth thật).
  const devId = process.env.DEV_USER_ID;
  if (devId) {
    const u = { id: devId, email: `${devId}@local.dev` };
    await ensureUser(u.id, u.email);
    return u;
  }
  if (supabaseConfigured()) {
    const sb = await getSupabaseServer();
    const { data } = await sb.auth.getUser();
    if (!data.user?.email) return null;
    const u = { id: data.user.id, email: data.user.email };
    await ensureUser(u.id, u.email);
    return u;
  }
  return null;
}
