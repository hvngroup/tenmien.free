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
export async function getCurrentUser(): Promise<CurrentUser | null> {
  if (supabaseConfigured()) {
    const sb = await getSupabaseServer();
    const { data } = await sb.auth.getUser();
    if (!data.user?.email) return null;
    const u = { id: data.user.id, email: data.user.email };
    await ensureUser(u.id, u.email);
    return u;
  }
  // dev fallback
  const devId = process.env.DEV_USER_ID;
  if (!devId) return null;
  const u = { id: devId, email: `${devId}@local.dev` };
  await ensureUser(u.id, u.email);
  return u;
}
