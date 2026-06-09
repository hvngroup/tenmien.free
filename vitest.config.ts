import { defineConfig } from 'vitest/config';

// Test dùng DB RIÊNG (vndrop_test) để không xóa data dev (vndrop). Override bằng
// TEST_DATABASE_URL nếu cần (CI...). Đặt trước khi getDb() đọc env.
process.env.DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? 'postgres://postgres:vndrop@localhost:5433/vndrop_test';

export default defineConfig({
  test: {
    // Các file integration dùng chung 1 Postgres → chạy tuần tự để truncate không đè nhau.
    fileParallelism: false,
  },
});
