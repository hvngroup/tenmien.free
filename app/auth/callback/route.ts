import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Magic link redirect về đây với ?code= → đổi lấy session.
 * QUAN TRỌNG: set cookie session THẲNG lên response redirect (pattern @supabase/ssr).
 * Nếu set qua cookies() từ next/headers rồi return NextResponse.redirect khác → cookie
 * không gắn vào response → session mất (đây là bug đã gặp trên prod).
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get('code');
  const next = searchParams.get('next') ?? '/watchlist';

  if (code) {
    const response = NextResponse.redirect(new URL(next, origin));
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll: () => request.cookies.getAll(),
          setAll: (toSet) => {
            for (const { name, value, options } of toSet) response.cookies.set(name, value, options);
          },
        },
      },
    );
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return response;
  }

  // lỗi / thiếu code → về login kèm cờ lỗi
  return NextResponse.redirect(new URL('/login?error=auth', origin));
}
