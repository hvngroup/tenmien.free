import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';

/** Có cấu hình Supabase Auth không (prod)? Nếu không → dev dùng DEV_USER_ID. */
export function supabaseConfigured(): boolean {
  return !!(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
}

/** Supabase server client gắn cookie (Next.js App Router). */
export async function getSupabaseServer() {
  const cookieStore = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (toSet) => {
          try {
            for (const { name, value, options } of toSet) cookieStore.set(name, value, options);
          } catch {
            /* gọi từ Server Component — middleware lo refresh */
          }
        },
      },
    },
  );
}
