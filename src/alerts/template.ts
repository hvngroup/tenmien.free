import type { FeedRow } from '../db/queries';

const SITE = 'https://tenmienfree.vn';

/** Email digest HTML (inline-style, tone cartoon đỏ-vàng VN). */
export function digestEmailHtml(label: string, rows: FeedRow[]): string {
  const items = rows
    .map((r, i) => {
      const b = r.aiBrandability ?? r.score;
      return `<tr>
        <td style="padding:10px 14px;border-bottom:1px solid #f0dbb0;font-size:15px">
          <span style="color:#c9a878">${i + 1}.</span>
          <a href="${SITE}/check?d=${encodeURIComponent(r.name)}" style="color:#3a2614;text-decoration:none;font-weight:700">${r.name}</a>
          <span style="color:#a07a4c;font-size:12px"> · ${r.ageYears} năm tuổi</span>
        </td>
        <td style="padding:10px 14px;border-bottom:1px solid #f0dbb0;text-align:right;white-space:nowrap">
          <span style="color:#e4002b;font-weight:800;font-size:16px">${b}</span>${r.aiBrandability != null ? ' <span style="color:#f5a300">&#10022;</span>' : ''}
        </td>
      </tr>`;
    })
    .join('');

  return `<div style="max-width:560px;margin:0 auto;font-family:system-ui,-apple-system,'Segoe UI',sans-serif;background:#fff5e1;padding:24px;border-radius:18px">
    <div style="font-size:26px;font-weight:900;margin-bottom:2px"><span style="color:#e4002b">tênmiền</span><span style="color:#f5a300">.free</span></div>
    <div style="color:#a07a4c;font-size:13px;margin-bottom:18px">Tên miền .vn vừa giải phóng free</div>
    <div style="background:#fff;border-radius:14px;overflow:hidden;box-shadow:0 3px 10px rgba(180,90,30,.12)">
      <div style="padding:13px 14px;font-weight:700;color:#3a2614;border-bottom:2px solid #f1dbb0">&#127381; ${rows.length} tên miền mới &middot; watchlist &ldquo;${label}&rdquo;</div>
      <table style="width:100%;border-collapse:collapse">${items}</table>
    </div>
    <div style="text-align:center;margin-top:18px">
      <a href="${SITE}/watchlist" style="display:inline-block;background:#e4002b;color:#fff;text-decoration:none;font-weight:700;padding:11px 22px;border-radius:11px">Xem trên tênmiền.free &rarr;</a>
    </div>
    <div style="color:#a07a4c;font-size:11px;text-align:center;margin-top:14px">Bạn nhận email này vì đã chọn watchlist &ldquo;${label}&rdquo; nhận thông báo. Vào trang Watchlist để đổi.</div>
  </div>`;
}
