import { getCurrentUser, isBuyOwner } from '../../src/lib/auth';
import { getActiveGiveaway, getEntries, getUserEntry, getPastGiveaways } from '../../src/db/giveaway';
import { TopNav } from '../TopNav';
import { EntryForm, OwnerCreate, OwnerEdit, PickWinnerButton, VoteButton } from '../GiveawayUI';
import { Brand } from '../Brand';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Giveaway tên miền hằng tuần — tênmiền.free' };

function mask(email: string): string {
  const at = email.indexOf('@');
  if (at < 1) return email;
  return `${email.slice(0, Math.min(3, at))}***@${email.slice(at + 1)}`;
}
function fmtDate(d: Date): string {
  const x = new Date(d);
  return `${String(x.getDate()).padStart(2, '0')}/${String(x.getMonth() + 1).padStart(2, '0')}/${x.getFullYear()}`;
}
function daysLeft(d: Date): number {
  return Math.max(0, Math.ceil((new Date(d).getTime() - Date.now()) / 86_400_000));
}

export default async function GiveawayPage() {
  const user = await getCurrentUser();
  const owner = isBuyOwner(user?.email);
  const active = await getActiveGiveaway();
  const entries = active ? await getEntries(active.id, user?.id ?? null) : [];
  const myIdea = active && user ? await getUserEntry(active.id, user.id) : null;
  const past = await getPastGiveaways();

  return (
    <div className="wrap">
      <div className="head">
        <div>
          <Brand />
          <div className="sub">Giveaway tên miền hằng tuần — viết ý tưởng, thắng domain.</div>
        </div>
        <TopNav user={user} active="giveaway" />
      </div>

      <h1 style={{ fontSize: 24, margin: '8px 0 4px', textAlign: 'center' }}>🎁 Giveaway tên miền hằng tuần</h1>
      <p className="muted" style={{ marginTop: 0, marginBottom: 18, textAlign: 'center', maxWidth: 600, marginLeft: 'auto', marginRight: 'auto' }}>
        🎉 Mỗi tuần tụi mình tặng <b>FREE</b> 1 tên miền .vn xịn! Chơi cực dễ: đăng nhập rồi kể tụi mình nghe
        bạn sẽ xây website gì với tên miền tuần này. Ý tưởng nào &ldquo;chất&rdquo; nhất là rinh domain về liền 🏆
        Biết đâu chủ nhân tiếp theo lại là bạn 😉
      </p>

      {active ? (
        <div className="gv-card">
          <div className="gv-prize">
            <span className="gv-prize-label">🎁 Tên miền tuần này</span>
            <div className="gv-domain">{active.domainName}</div>
            {active.title ? <div className="gv-ptitle">{active.title}</div> : null}
            <div className={`gv-deadline ${active.isOpen ? 'open' : 'closed'}`}>
              {active.isOpen
                ? `⏳ Còn ${daysLeft(active.endsAt)} ngày · hết hạn ${fmtDate(active.endsAt)}`
                : `⛔ Đã hết hạn ${fmtDate(active.endsAt)} · chờ công bố người thắng`}
            </div>
          </div>
          <EntryForm giveawayId={active.id} initialIdea={myIdea} loggedIn={!!user} open={active.isOpen} />
        </div>
      ) : (
        <div className="gv-card gv-empty">
          <div className="muted">Chưa có giveaway đang mở. Quay lại tuần sau nhé! 🎁</div>
        </div>
      )}

      {owner && !active ? <OwnerCreate /> : null}
      {owner && active ? (
        <OwnerEdit id={active.id} domainName={active.domainName} title={active.title} endsAtISO={active.endsAt.toISOString()} />
      ) : null}

      {active && entries.length ? (
        <div className="gv-entries">
          <div className="gv-entries-h">💡 {entries.length} ý tưởng dự thi</div>
          {entries.map((e) => (
            <div key={e.id} className="gv-entry">
              <VoteButton
                entryId={e.id}
                initialVotes={e.votes}
                initialVoted={e.youVoted}
                loggedIn={!!user}
                isOwn={!!user && user.id === e.userId}
                open={active.isOpen}
              />
              <div className="gv-entry-body">
                <div className="gv-entry-top">
                  <span className="gv-who">{mask(e.email)}</span>
                  {owner ? <PickWinnerButton giveawayId={active.id} userId={e.userId} /> : null}
                </div>
                <div className="gv-entry-idea">{e.idea}</div>
              </div>
            </div>
          ))}
        </div>
      ) : active ? (
        <div className="muted" style={{ marginTop: 16 }}>Chưa có ai dự thi — là người đầu tiên!</div>
      ) : null}

      {past.length ? (
        <div className="gv-past">
          <div className="gv-past-h">🏆 Người thắng các tuần trước</div>
          <div className="gv-past-list">
            {past.map((p) => (
              <div key={p.id} className="gv-past-row">
                <div className="gv-past-dom">{p.domainName}</div>
                <div className="gv-past-meta">
                  <b>{p.winnerEmail ? mask(p.winnerEmail) : '—'}</b> thắng · {p.entryCount} bài · {fmtDate(p.endsAt)}
                </div>
                {p.winnerIdea ? <div className="gv-past-idea">&ldquo;{p.winnerIdea}&rdquo;</div> : null}
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
