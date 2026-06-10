import { redirect } from 'next/navigation';
import { desc } from 'drizzle-orm';
import { getCurrentUser, isBuyOwner } from '../../src/lib/auth';
import { getDb } from '../../src/db/client';
import { users } from '../../src/db/schema';
import { TopNav } from '../TopNav';
import { Brand } from '../Brand';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Admin — tênmiền.free' };

function fmtDate(d: Date): string {
  const x = new Date(d);
  return `${String(x.getDate()).padStart(2, '0')}/${String(x.getMonth() + 1).padStart(2, '0')}/${x.getFullYear()} ${String(x.getHours()).padStart(2, '0')}:${String(x.getMinutes()).padStart(2, '0')}`;
}

export default async function AdminPage() {
  const user = await getCurrentUser();
  if (!isBuyOwner(user?.email)) redirect('/');

  const db = getDb();
  const rows = await db
    .select({ email: users.email, createdAt: users.createdAt })
    .from(users)
    .orderBy(desc(users.createdAt));

  return (
    <div className="wrap">
      <div className="head">
        <div>
          <Brand />
          <div className="sub">Trang quản trị (chỉ owner).</div>
        </div>
        <TopNav user={user} />
      </div>

      <h1 style={{ fontSize: 22, margin: '8px 0 4px' }}>⚙ Admin · {rows.length} người đã đăng nhập</h1>
      <p className="muted" style={{ marginTop: 0, marginBottom: 16 }}>
        Danh sách email đã từng đăng nhập vào tênmiền.free (mới nhất trước).
      </p>

      <div className="admin-list">
        <div className="admin-row admin-head">
          <span className="admin-idx">#</span>
          <span className="admin-email">Email</span>
          <span className="admin-date">Đăng nhập lần đầu</span>
        </div>
        {rows.map((r, i) => (
          <div className="admin-row" key={r.email}>
            <span className="admin-idx">{i + 1}</span>
            <span className="admin-email">{r.email}</span>
            <span className="admin-date">{fmtDate(r.createdAt)}</span>
          </div>
        ))}
        {rows.length === 0 ? <div className="muted" style={{ padding: 20 }}>Chưa có ai đăng nhập.</div> : null}
      </div>
    </div>
  );
}
