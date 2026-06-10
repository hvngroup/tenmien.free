import type { FeedRow } from '../db/queries';
import type { CachedAnalysis } from '../db/analysis';

const SITE = 'https://tenmienfree.vn';

export interface DigestItem {
  row: FeedRow;
  analysis: CachedAnalysis | null;
}

/** Email digest HTML (inline-style, cartoon đỏ-vàng) — mỗi domain kèm phân tích AI. */
export function digestEmailHtml(label: string, items: DigestItem[]): string {
  const cards = items
    .map(({ row, analysis }, i) => {
      const b = row.aiBrandability ?? row.score;
      const a = analysis;
      const meta = a
        ? `<div style="font-size:13px;color:#3a2614;line-height:1.55;margin-top:6px">${a.meaning}</div>
           <div style="font-size:12px;color:#a07a4c;margin-top:6px">
             <b style="color:#e4002b">Brandability ${a.brandability}</b> ·
             <b>Giá trị:</b> ${a.valueEstimate}${a.industries?.length ? ` · <b>Ngành:</b> ${a.industries.join(', ')}` : ''}
           </div>
           <div style="font-size:12px;color:#3a2614;margin-top:5px;font-style:italic">${a.verdict}</div>`
        : `<div style="font-size:12px;color:#a07a4c;margin-top:6px">Điểm AI ${b}</div>`;
      return `<div style="background:#fff;border:1px solid #f1dbb0;border-radius:14px;padding:14px 16px;margin-bottom:12px;box-shadow:0 2px 8px rgba(180,90,30,.10)">
        <div style="display:flex;justify-content:space-between;align-items:baseline">
          <a href="${SITE}/check?d=${encodeURIComponent(row.name)}" style="font-size:17px;font-weight:800;color:#3a2614;text-decoration:none">${i + 1}. ${row.name}</a>
          <span style="color:#e4002b;font-weight:800;font-size:17px">${b}<span style="color:#f5a300">&#10022;</span></span>
        </div>
        <div style="font-size:12px;color:#c9a878">${row.ageYears} năm tuổi</div>
        ${meta}
      </div>`;
    })
    .join('');

  return `<div style="max-width:580px;margin:0 auto;font-family:system-ui,-apple-system,'Segoe UI',sans-serif;background:#fff5e1;padding:24px">
    <div style="font-size:26px;font-weight:900;margin-bottom:2px"><span style="color:#e4002b">tênmiền</span><span style="color:#f5a300">.free</span></div>
    <div style="color:#a07a4c;font-size:13px;margin-bottom:18px">Tên miền .vn vừa giải phóng free</div>
    <div style="font-weight:700;color:#3a2614;margin-bottom:12px">&#127381; ${items.length} tên miền cho watchlist &ldquo;${label}&rdquo;</div>
    ${cards}
    <div style="text-align:center;margin-top:8px">
      <a href="${SITE}/watchlist" style="display:inline-block;background:#e4002b;color:#fff;text-decoration:none;font-weight:700;padding:11px 22px;border-radius:11px">Xem trên tênmiền.free &rarr;</a>
    </div>
    <div style="color:#a07a4c;font-size:11px;text-align:center;margin-top:14px">Bạn nhận email này vì đã chọn watchlist &ldquo;${label}&rdquo;. Mỗi domain chỉ gửi 1 lần / 30 ngày.</div>
  </div>`;
}
