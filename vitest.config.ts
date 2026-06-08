import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Các file integration dùng chung 1 Postgres → chạy tuần tự để truncate không đè nhau.
    fileParallelism: false,
  },
});
