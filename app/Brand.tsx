/** Logo tênmiền.free — bấm về Danh Sách (/). h1 cho trang feed (SEO), <a> cho các trang khác. */
export function Brand({ h1 = false }: { h1?: boolean }) {
  const inner = (
    <>
      tênmiền<span className="dot">.free</span>
    </>
  );
  return h1 ? (
    <h1 className="brand">
      <a href="/">{inner}</a>
    </h1>
  ) : (
    <a className="brand" href="/">
      {inner}
    </a>
  );
}
