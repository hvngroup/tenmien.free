/**
 * Gate cho integration test: CHỈ chạy trên DB local.
 * Các test này TRUNCATE bảng (domains/scores/users...) — chạy nhầm lên remote/prod
 * là xóa sạch dữ liệu. Bun test bỏ qua .env.local (prod) nhưng guard này chặn cả
 * trường hợp env lỡ trỏ remote. Dùng: `describe.if(hasLocalDb)(...)`.
 */
export const hasLocalDb = /localhost|127\.0\.0\.1/.test(process.env.DATABASE_URL ?? '');
