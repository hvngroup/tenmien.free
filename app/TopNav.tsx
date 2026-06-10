/** Nav top đồng bộ cho mọi trang. Component thuần (dùng được cả server & client). */
export function TopNav({ user, active }: { user?: { email: string } | null; active?: 'feed' | 'check' | 'watchlist' | 'giveaway' }) {
  return (
    <div className="headcta">
      <a className={`btn${active === 'giveaway' ? ' on' : ''}`} href="/giveaway">🎁 Tặng tên miền</a>
      <a className={`btn${active === 'check' ? ' on' : ''}`} href="/check">⌕ Kiểm tra</a>
      <a className={`btn${active === 'watchlist' ? ' on' : ''}`} href="/watchlist">🔖 Theo dõi</a>
      {user ? (
        <>
          <a className="btn" href="/admin" title={`${user.email} · trang quản trị`}>👤 {user.email.split('@')[0]}</a>
          <form action="/auth/signout" method="post" className="logout-form">
            <button className="btn" type="submit" title="Đăng xuất">↪ Đăng xuất</button>
          </form>
        </>
      ) : (
        <a className="btn primary" href="/login">Đăng nhập</a>
      )}
    </div>
  );
}
