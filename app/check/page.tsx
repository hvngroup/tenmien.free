import { DomainChecker } from '../DomainChecker';

export const metadata = { title: 'Kiểm tra tên miền .vn — tenmienfree.vn' };

type SP = Record<string, string | string[] | undefined>;

export default async function CheckPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const d = typeof sp.d === 'string' ? sp.d : '';
  return (
    <div className="wrap">
      <div className="head">
        <div>
          <div className="brand">tênmiềnfree<span className="dot">.vn</span></div>
          <div className="sub">Kiểm tra tên miền .vn đã được đăng ký chưa.</div>
        </div>
        <div className="headcta">
          <a className="btn" href="/">← Feed</a>
          <a className="btn" href="/watchlist">★ Watchlist</a>
        </div>
      </div>
      <h1 style={{ fontSize: 22, margin: '8px 0 4px' }}>Kiểm tra tên miền</h1>
      <p className="muted" style={{ marginTop: 0, marginBottom: 16 }}>
        Nhập bất kỳ tên miền .vn để xem còn trống hay đã đăng ký, kèm whois đầy đủ.
      </p>
      <DomainChecker initial={d} />
    </div>
  );
}
