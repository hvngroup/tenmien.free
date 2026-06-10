import Link from 'next/link';
import { getCurrentUser } from '../../src/lib/auth';
import { listDomains, listByNames, type FeedRow } from '../../src/db/queries';
import { getAlert } from '../../src/db/alerts';
import { listFavorites } from '../../src/db/favorites';
import { AlertForm, DeleteAlertButton } from '../AlertForm';
import { FavButton } from '../FavButton';
import { CheckButton } from '../CheckButton';
import { WhyButton } from '../WhyButton';
import { AnalyzeButton } from '../AnalyzeButton';

export const dynamic = 'force-dynamic';

function fmtDate(d: Date | null): string {
  if (!d) return '';
  const x = new Date(d);
  return `${String(x.getDate()).padStart(2, '0')}/${String(x.getMonth() + 1).padStart(2, '0')}`;
}
function tier(s: number): 'hi' | 'mid' | 'lo' {
  return s >= 70 ? 'hi' : s >= 40 ? 'mid' : 'lo';
}

function Row({ r, i }: { r: FeedRow; i: number }) {
  const shown = r.aiBrandability ?? r.score;
  const tr = tier(shown);
  return (
    <div className="row">
      <div className="idx">{i + 1}</div>
      <div className="dom">
        <div className="name">
          {r.label}<span className="tld">.{r.tldType}</span>
          <AnalyzeButton domain={r.name} score={r.score} />
        </div>
        <div className="meta">free {fmtDate(r.freedAt)} · {r.ageYears} năm tuổi</div>
      </div>
      <div className="age">{r.ageYears}y</div>
      <div className="score">
        <div className="num">
          <span className={`t-${tr}`}>{shown}</span>
          {r.aiBrandability != null ? <span className="ai-mark">✦</span> : null}
          <WhyButton name={r.name} score={r.score} reasons={r.reasons ?? []} compact />
        </div>
        <div className="bar"><i className={`bar-${tr}`} style={{ width: `${shown}%` }} /></div>
      </div>
      <div className="act">
        <FavButton domain={r.name} initial loggedIn />
        <CheckButton domain={r.name} cached={r.dnsStatus} />
      </div>
    </div>
  );
}

function Header() {
  return (
    <div className="head">
      <div>
        <div className="brand">tênmiềnfree<span className="dot">.vn</span></div>
        <div className="sub">Cảnh báo AI + danh sách yêu thích của bạn.</div>
      </div>
      <div className="headcta">
        <a className="btn" href="/">← Feed</a>
        <a className="btn" href="/check">⌕ Kiểm tra</a>
      </div>
    </div>
  );
}

export default async function WatchlistPage() {
  const user = await getCurrentUser();
  if (!user) {
    return (
      <div className="wrap">
        <Header />
        <h1 style={{ fontSize: 22 }}>Cần đăng nhập</h1>
        <p className="muted">
          Cảnh báo AI và danh sách yêu thích chỉ dùng được sau khi <Link href="/login">đăng nhập qua email</Link>.
        </p>
      </div>
    );
  }

  const [alert, favNames] = await Promise.all([getAlert(user.id), listFavorites(user.id)]);
  const [alertTop, favRows] = await Promise.all([
    alert ? listDomains({ ...alert.filter, limit: 10 }) : Promise.resolve([] as FeedRow[]),
    listByNames(favNames),
  ]);

  return (
    <div className="wrap">
      <Header />
      <p className="muted" style={{ marginTop: -6, marginBottom: 18 }}>{user.email}</p>

      {/* ── Cảnh báo AI (1/user) ── */}
      <h2 style={{ fontSize: 18, margin: '0 0 8px' }}>🔔 Cảnh báo AI</h2>
      {alert ? (
        <>
          <div className="ai-applied" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
            <span>Đang theo dõi: <b>{alert.description}</b> · gửi top 10 qua email mỗi ngày.</span>
            <DeleteAlertButton />
          </div>
          <div className="metarow"><div>Xem trước top 10 sẽ gửi:</div></div>
          <div className="list">
            {alertTop.map((r, i) => <Row key={r.name} r={r} i={i} />)}
            {alertTop.length === 0 ? <div className="muted" style={{ padding: 20, textAlign: 'center' }}>Chưa có domain nào khớp.</div> : null}
          </div>
        </>
      ) : (
        <>
          <p className="muted" style={{ marginTop: 0 }}>Mô tả tự nhiên loại domain muốn nhận — AI tự lọc, gửi top 10 mỗi ngày qua email. (Mỗi tài khoản 1 cảnh báo.)</p>
          <AlertForm />
        </>
      )}

      {/* ── Yêu thích ── */}
      <h2 style={{ fontSize: 18, margin: '26px 0 8px' }}>★ Yêu thích ({favNames.length})</h2>
      {favRows.length ? (
        <div className="list">{favRows.map((r, i) => <Row key={r.name} r={r} i={i} />)}</div>
      ) : (
        <p className="muted">Chưa có domain yêu thích. Bấm ☆ trên <Link href="/">feed</Link> để thêm.</p>
      )}
    </div>
  );
}
