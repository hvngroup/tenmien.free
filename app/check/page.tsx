import { DomainChecker } from '../DomainChecker';
import { TopNav } from '../TopNav';
import { getCurrentUser, isBuyOwner } from '../../src/lib/auth';

export const metadata = { title: 'Kiểm tra tên miền .vn — tênmiền.free' };

type SP = Record<string, string | string[] | undefined>;

export const dynamic = 'force-dynamic';

export default async function CheckPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const d = typeof sp.d === 'string' ? sp.d : '';
  const user = await getCurrentUser();
  const canBuy = isBuyOwner(user?.email);
  return (
    <div className="wrap">
      <div className="head">
        <div>
          <div className="brand">tênmiền<span className="dot">.free</span></div>
          <div className="sub">Kiểm tra tên miền .vn đã được đăng ký chưa.</div>
        </div>
        <TopNav user={user} active="check" />
      </div>
      <h1 style={{ fontSize: 22, margin: '8px 0 4px', textAlign: 'center' }}>Kiểm tra tên miền</h1>
      <p className="muted" style={{ marginTop: 0, marginBottom: 16, textAlign: 'center', maxWidth: 600, marginLeft: 'auto', marginRight: 'auto' }}>
        Nhập tên hoặc cụm từ tiếng Việt — xem mọi đuôi .vn còn trống hay đã đăng ký, kèm whois + gợi ý tên brandable bằng AI.
      </p>
      <DomainChecker initial={d} canBuy={canBuy} />
    </div>
  );
}
