import { listDomains } from '../../src/db/queries';

export const dynamic = 'force-dynamic';

function esc(s: string): string {
  return s.replace(/[<>&'"]/g, (c) =>
    ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' })[c]!,
  );
}

/**
 * RSS công khai (teaser): top tên miền .vn vừa giải phóng, đã chấm điểm.
 * Kênh tăng trưởng — domainer subscribe bằng RSS reader.
 */
export async function GET() {
  const rows = await listDomains({ sort: 'score', limit: 50, minScore: 50 });
  const now = new Date().toUTCString();
  const items = rows
    .map((r) => {
      const why = (r.reasons ?? []).filter((x) => x.points > 0).map((x) => `${x.factor}+${x.points}`).join(' ');
      return `    <item>
      <title>${esc(r.name)} — điểm ${r.score}</title>
      <description>${esc(`Tuổi ${r.ageYears} năm · ${why}`)}</description>
      <link>https://tenmien.vn/dang-ky-ten-mien</link>
      <guid isPermaLink="false">${esc(r.name)}-${r.score}</guid>
    </item>`;
    })
    .join('\n');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>tenmienfree.vn — tên miền .vn vừa giải phóng</title>
    <link>https://vndrop.vn</link>
    <description>Top tên miền .vn được giải phóng từ VNNIC, đã chấm điểm.</description>
    <lastBuildDate>${now}</lastBuildDate>
${items}
  </channel>
</rss>`;

  return new Response(xml, {
    headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' },
  });
}
