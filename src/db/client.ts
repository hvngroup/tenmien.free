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

let _db: ReturnType<typeof drizzle<typeof schema>> | undefined;
let _sql: ReturnType<typeof postgres> | undefined;

export function getDb() {
  if (!_db) {
    // prepare:false để an toàn với Supabase Transaction Pooler (port 6543, Vercel) — pooler
    // transaction-mode không giữ prepared statement. Vô hại với session pooler / direct.
    _sql = postgres(databaseUrl(), { max: 5, prepare: false });
    _db = drizzle(_sql, { schema });
  }
  return _db;
}

/** Đóng connection pool (dùng ở cuối script/test). */
export async function closeDb() {
  await _sql?.end();
  _sql = undefined;
  _db = undefined;
}

export { schema };
