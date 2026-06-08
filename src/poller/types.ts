/**
 * Một dòng tên miền đã giải phóng, lấy từ DataTable của tenmien.vn (VNNIC).
 * Các field map 1-1 với JSON server trả về (đã verify 2026-06-08).
 */
export interface FreedDomainRow {
  /** ID tăng dần phía server — dùng làm high-water mark khi poll. */
  id: number;
  /** Tên miền đầy đủ, vd "thach.com.vn". */
  domainName: string;
  /** Nhãn (không có đuôi), vd "thach". Server parse sẵn → dùng cho scoring độ dài. */
  domainLabel: string;
  /** Đuôi / SLD, vd "vn", "com.vn", "io.vn". Server parse sẵn → dùng cho lọc TLD. */
  sldName: string;
  /** "ASCII" | "IDN". */
  domainType: string;
  /** Tên IDN nếu có, ngược lại null. */
  idnDomainName: string | null;
  /** Ngày thu hồi/giải phóng (YYYY-MM-DD). */
  deletedDate: string;
  /** Thời điểm bản ghi được tạo (có giờ) — mịn hơn deletedDate. */
  creationTime: string;
  /** Tuổi đời tên miền (năm). */
  domainAge: number;
}

/** Hai bảng nguồn trên tenmien.vn. */
export const TABLES = {
  /** Giải phóng trong ngày (~vài trăm dòng). */
  today: 'withdrawn-domains',
  /** Giải phóng trong 30 ngày qua (~15k dòng). */
  last30: 'withdrawn-domains-all',
} as const;

export type TableKey = keyof typeof TABLES;
