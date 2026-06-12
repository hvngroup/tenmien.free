import { ImageResponse } from 'next/og';
import { getDomainPage } from '../../../../src/db/domain-page';

/**
 * OG card động cho /d/[name] (TODOS P3 — distribution): preview đẹp khi share
 * lên FB groups / Zalo / forum domainer VN. Theme đỏ-vàng đồng bộ favicon.
 */
export const runtime = 'nodejs';
export const revalidate = 3600;

export async function GET(_req: Request, ctx: { params: Promise<{ name: string }> }) {
  const { name: raw } = await ctx.params;
  const name = decodeURIComponent(raw).toLowerCase().trim();
  const d = /^[a-z0-9][a-z0-9.-]{1,80}\.vn$/.test(name) ? await getDomainPage(name) : null;

  const shown = d ? (d.aiBrandability ?? d.score) : null;
  const free = d?.dnsStatus !== 'taken';
  const label = d?.label ?? name.replace(/\.vn$/, '');
  const tld = d ? `.${d.tldType}` : '.vn';

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          alignItems: 'center',
          background: 'linear-gradient(135deg, #b91c1c 0%, #dc2626 55%, #f59e0b 130%)',
          fontFamily: 'sans-serif',
          color: '#fff',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'baseline', fontSize: 84, fontWeight: 800 }}>
          {label}
          <span style={{ color: '#fde68a' }}>{tld}</span>
        </div>
        <div style={{ display: 'flex', gap: 24, marginTop: 28, alignItems: 'center' }}>
          {shown != null ? (
            <div
              style={{
                display: 'flex',
                background: 'rgba(255,255,255,.18)',
                border: '2px solid rgba(255,255,255,.5)',
                borderRadius: 999,
                padding: '10px 28px',
                fontSize: 36,
                fontWeight: 700,
              }}
            >
              {shown}/100{d?.aiBrandability != null ? ' · AI' : ''}
            </div>
          ) : null}
          <div
            style={{
              display: 'flex',
              background: free ? '#16a34a' : 'rgba(0,0,0,.35)',
              borderRadius: 999,
              padding: '10px 28px',
              fontSize: 36,
              fontWeight: 700,
            }}
          >
            {free ? '● còn trống' : '● đã đăng ký'}
          </div>
        </div>
        <div style={{ display: 'flex', marginTop: 44, fontSize: 28, opacity: 0.92 }}>
          tên miền .vn vừa được giải phóng · tênmiền.free
        </div>
      </div>
    ),
    { width: 1200, height: 630 },
  );
}
