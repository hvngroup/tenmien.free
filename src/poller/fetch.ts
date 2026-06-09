import { chromium, type Browser } from 'playwright';
import { TABLES, type TableKey, type FreedDomainRow } from './types';

const PAGE_URL = 'https://tenmien.vn/danh-sach-ten-mien-tu-do';

/**
 * Vì sao dùng browser thật, không phải curl/XHR-replay:
 * tenmien.vn (WebLogic + WAF) trả 302-to-home với mọi request curl, kể cả khi gửi đủ
 * JSESSIONID + cookie WAF + X-CSRF-Token + Origin/Referer (verify 2026-06-08 — gần như
 * chắc fingerprint TLS/HTTP2 JA3). Chỉ request phát ra TỪ chính trang trong browser mới
 * qua được. Nên ta điều khiển DataTable API có sẵn của trang (ajax của nó tự lo WAF + xoay
 * CSRF token) để lấy dữ liệu CÓ CẤU TRÚC, không scrape DOM thô.
 *
 *   Playwright Chromium
 *        │  goto(PAGE_URL)               ← WAF set session + render trang
 *        ▼
 *   page.evaluate  ──▶  jQuery DataTable API của trang
 *        │                 order(deletedDate desc), len 100, paginate
 *        ▼
 *   FreedDomainRow[]  (chỉ những dòng id > sinceId)
 */

export interface FetchOptions {
  /** Chỉ lấy dòng có id lớn hơn mốc này (high-water mark). 0 = lấy tất (cold-start). */
  sinceId?: number;
  /** Trần số dòng kéo về một lần, chặn cold-start kéo cả 15k vô hạn. */
  maxRows?: number;
  /** Headless hay không (debug đặt false). */
  headless?: boolean;
}

/**
 * Kéo các tên miền vừa giải phóng từ một bảng, mới hơn sinceId.
 * Trả về theo thứ tự server (deletedDate desc) — dedup/sort kỹ ở tầng DB.
 */
export async function fetchFreed(
  table: TableKey,
  opts: FetchOptions = {},
): Promise<FreedDomainRow[]> {
  const { sinceId = 0, maxRows = 2000, headless = true } = opts;
  const tableId = TABLES[table];

  let browser: Browser | undefined;
  try {
    browser = await chromium.launch({ headless });
    const ctx = await browser.newContext({
      userAgent:
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 ' +
        '(KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
      locale: 'vi-VN',
    });
    const page = await ctx.newPage();
    await page.goto(PAGE_URL, { waitUntil: 'networkidle', timeout: 60_000 });

    // Đợi DataTable của trang khởi tạo xong (jQuery + instance + đã draw lần đầu).
    await page.waitForFunction(
      (id) => {
        const w = window as any;
        return !!(w.jQuery && w.jQuery.fn?.dataTable?.isDataTable('#' + id));
      },
      tableId,
      { timeout: 60_000 },
    );

    // tsx/esbuild chèn helper __name cho hàm có tên; khi page.evaluate serialize hàm
    // gửi vào browser thì helper bị mất → "__name is not defined". Shim nó trong page.
    await page.evaluate(() => {
      (globalThis as any).__name ||= (fn: unknown) => fn;
    });

    const rows = await page.evaluate(
      async ({ tableId, sinceId, maxRows }) => {
        const $ = (window as any).jQuery;
        const dt = $('#' + tableId).DataTable();
        const drawOnce = () =>
          new Promise<void>((resolve) => dt.one('draw', () => resolve()));

        // Sắp xếp theo domainName (cột 0, DUY NHẤT) → pagination ỔN ĐỊNH, không trùng/sót.
        // (deletedDate chỉ tới ngày, nhiều dòng cùng ngày → thứ tự không ổn định giữa các
        // trang → đọc trùng + thiếu. Lọc id>sinceId vẫn hoạt động sau khi đọc.)
        dt.page.len(100);
        dt.order([0, 'asc']);
        const firstDraw = drawOnce();
        dt.ajax.reload(null, true);
        await firstDraw;

        const out: any[] = [];
        const totalPages: number = dt.page.info().pages;
        for (let p = 0; p < totalPages; p++) {
          if (p > 0) {
            const d = drawOnce();
            dt.page(p).draw('page');
            await d;
          }
          const pageRows: any[] = dt.rows({ page: 'current' }).data().toArray();
          for (const row of pageRows) {
            if (row.id > sinceId) out.push(row);
          }
          // KHÔNG early-stop theo "trang không có dòng mới": deletedDate chỉ tới NGÀY nên
          // trong cùng ngày thứ tự id không đơn điệu → dòng mới có thể nằm rải ở trang sau.
          // Chặn bằng maxRows + tổng trang; tầng DB tự dedup theo id.
          if (out.length >= maxRows) break;
        }
        return out;
      },
      { tableId, sinceId, maxRows },
    );

    return rows as FreedDomainRow[];
  } finally {
    await browser?.close();
  }
}
