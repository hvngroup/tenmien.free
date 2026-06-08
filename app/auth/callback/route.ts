import { NextResponse } from 'next/server';
import { getSupabaseServer } from '../../../src/lib/supabase/server';

/** Supabase magic link redirect về đây với ?code= → đổi lấy session → vào /watchlist. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get('code');
  if (code) {
    const sb = await getSupabaseServer();
    await sb.auth.exchangeCodeForSession(code);
  }
  return NextResponse.redirect(new URL('/watchlist', url.origin));
}
