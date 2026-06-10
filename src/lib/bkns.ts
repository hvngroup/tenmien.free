/**
 * BKNS registrar API (my.bkns.net) — tài khoản user. AUTHORITATIVE:
 * kiểm tra còn trống / đã đăng ký + GIÁ, và (Phase 2) đăng ký domain thật.
 *
 * Auth: POST /login {username,password} → JWT token. Cache token trên globalThis,
 * tự login lại khi 401. Chỉ dùng SERVER-SIDE (creds trong env, không lộ ra client).
 */
const API = 'https://my.bkns.net/api';

const g = globalThis as unknown as { __bknsToken?: string };

async function login(): Promise<string> {
  const username = process.env.BKNS_USERNAME;
  const password = process.env.BKNS_PASSWORD;
  if (!username || !password) throw new Error('BKNS_USERNAME/PASSWORD chưa set');
  const r = await fetch(`${API}/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
  const j = await r.json();
  if (!j?.token) throw new Error('BKNS login thất bại');
  return j.token as string;
}

async function getToken(): Promise<string> {
  if (!g.__bknsToken) g.__bknsToken = await login();
  return g.__bknsToken;
}

async function call(path: string, init: RequestInit = {}, retry = true): Promise<any> {
  const t = await getToken();
  const r = await fetch(`${API}${path}`, {
    ...init,
    headers: { ...(init.headers ?? {}), Authorization: `Bearer ${t}` },
  });
  if (r.status === 401 && retry) {
    g.__bknsToken = undefined; // token hết hạn → login lại 1 lần
    return call(path, init, false);
  }
  if (!r.ok) throw new Error(`bkns ${path} ${r.status}`);
  return r.json();
}

export interface BknsLookup {
  available: boolean;
  premium: boolean;
  /** Giá đăng ký 1 năm (VND, đã làm tròn). */
  registerPrice?: number;
}

/** Phương thức thanh toán khả dụng của tài khoản BKNS: { id: tên }. */
export async function bknsPayments(): Promise<Record<string, string>> {
  const j = await call('/payment');
  return (j?.payments ?? {}) as Record<string, string>;
}

const gT = globalThis as unknown as { __bknsTlds?: Record<string, string> };
/** tld_id cho 1 domain (vd "shop.vn" → id của .vn). Cache danh sách TLD. */
export async function bknsTldId(domain: string): Promise<string | null> {
  const suffix = domain.split('.').slice(1).join('.'); // "vn" | "com.vn"
  if (!gT.__bknsTlds) {
    const j = await call('/domain/order');
    const map: Record<string, string> = {};
    for (const t of j?.tlds ?? []) map[String(t.tld).replace(/^\./, '')] = String(t.id);
    gT.__bknsTlds = map;
  }
  return gT.__bknsTlds[suffix] ?? null;
}

export interface BknsOrder {
  ok: boolean;
  orderNum?: number;
  invoiceId?: string;
  total?: string;
  error?: string;
}

/**
 * Đặt đơn ĐĂNG KÝ domain qua BKNS (TRỪ TIỀN tài khoản BKNS của chủ site).
 * Trả cả body lỗi (BKNS có thể đòi thêm contact/registrant).
 */
export async function bknsOrder(p: {
  name: string;
  years: string;
  tldId: string;
  payMethod: number;
  registrant?: Record<string, unknown>;
}): Promise<BknsOrder> {
  const t = await getToken();
  const body: Record<string, unknown> = {
    name: p.name,
    years: p.years,
    action: 'register',
    tld_id: p.tldId,
    pay_method: p.payMethod,
  };
  if (p.registrant) body.registrant = p.registrant;
  const r = await fetch(`${API}/domain/order`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const j = await r.json().catch(() => ({}) as any);
  if (!r.ok) {
    const err = Array.isArray(j?.error) ? j.error.join(', ') : j?.error || j?.message || `bkns order ${r.status}`;
    return { ok: false, error: String(err) };
  }
  return { ok: true, orderNum: j.order_num, invoiceId: j.invoice_id, total: j.total };
}

/** Kiểm tra còn trống + giá (authoritative, từ registry qua tài khoản BKNS). */
export async function bknsLookup(domain: string): Promise<BknsLookup> {
  const j = await call('/domain/lookup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: domain }),
  });
  const p1 = Array.isArray(j.periods)
    ? j.periods.find((x: any) => String(x.period) === '1') ?? j.periods[0]
    : undefined;
  return {
    available: !!j.available,
    premium: !!j.premium,
    registerPrice: p1 ? Math.round(Number(p1.register)) : undefined,
  };
}
