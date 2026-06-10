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
