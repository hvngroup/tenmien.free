import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema';

/**
 * Đọc DATABASE_URL qua HÀM (không phải const lúc load module) — prior learning
 * env-at-module-load: const lúc import khiến test/dev hot-reload không override được env.
 * Supabase prod chỉ cần đổi DATABASE_URL, code không đổi.
 */
function databaseUrl(): string {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      'DATABASE_URL chưa set. Local dev: postgres://postgres:vndrop@localhost:5433/vndrop · Prod: Supabase connection string.',
    );
  }
  return url;
}

// Cache pool trên globalThis: Next.js dev HMR nạp lại module liên tục → nếu giữ pool ở
// module-scope sẽ tạo pool mới mỗi lần → rò connection → cạn pooler. globalThis sống qua HMR.
const g = globalThis as unknown as {
  __vndropSql?: ReturnType<typeof postgres>;
  __vndropDb?: ReturnType<typeof drizzle<typeof schema>>;
};

export function getDb() {
  if (!g.__vndropDb) {
    // prepare:false để an toàn với Supabase Transaction Pooler (port 6543, dùng cho web/Vercel)
    // — transaction-mode không giữ prepared statement. Vô hại với session pooler / direct.
    g.__vndropSql = postgres(databaseUrl(), { max: 3, prepare: false });
    g.__vndropDb = drizzle(g.__vndropSql, { schema });
  }
  return g.__vndropDb;
}

/** Đóng connection pool (dùng ở cuối script/test). */
export async function closeDb() {
  await g.__vndropSql?.end();
  g.__vndropSql = undefined;
  g.__vndropDb = undefined;
}

export { schema };
