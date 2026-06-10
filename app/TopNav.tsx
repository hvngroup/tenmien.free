/** Nav top đồng bộ cho mọi trang. Component thuần (dùng được cả server & client). */
export function TopNav({ user, active }: { user?: { email: string } | null; active?: 'feed' | 'check' | 'watchlist' }) {
  return (
    <div className="headcta">
      <a className={`btn${active === 'feed' ? ' on' : ''}`} href="/">📋 Danh Sách</a>
      <a className={`btn${active === 'check' ? ' on' : ''}`} href="/check">⌕ Kiểm tra</a>
      <a className={`btn${active === 'watchlist' ? ' on' : ''}`} href="/watchlist">🔖 Theo dõi</a>
      {user ? (
        <span className="btn" title={user.email}>👤 {user.email.split('@')[0]}</span>
      ) : (
        <a className="btn primary" href="/login">Đăng nhập</a>
      )}
    </div>
  );
}
