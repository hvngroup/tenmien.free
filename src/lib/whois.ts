/**
 * Whois .vn qua BKNS (relay chính thức VNNIC) — full record: chủ thể, registrar,
 * ngày tạo/hết hạn, nameservers, status.
 *
 * - Có `BKNS_API_KEY` (env) → dùng API chính thức /api/v1 (ổn định, partner 300/phút).
 * - Không có → dùng endpoint internal của web UI (không key) — best-effort, gọi LỊCH SỰ
 *   (chỉ cho watchlist/taken domain, có cache), tránh hammer.
 */
export interface WhoisData {
  domain: string;
  status: 'registered' | 'available' | 'unknown';
  registrant?: string;
  registrar?: string;
  nameservers?: string[];
  created?: string;
  updated?: string;
  expiry?: string;
  domainStatus?: string[];
  dnssec?: boolean;
  source?: string;
}

export async function fetchWhois(domain: string): Promise<WhoisData> {
  const key = process.env.BKNS_API_KEY;
  const url = key
    ? `https://whois.bkns.vn/api/v1/whois?domain=${encodeURIComponent(domain)}`
    : `https://whois.bkns.vn/api/internal/lookup?domain=${encodeURIComponent(domain)}`;

  const res = await fetch(url, {
    headers: {
      ...(key ? { 'X-API-Key': key } : {}),
      Accept: 'application/json',
      'User-Agent': 'Mozilla/5.0',
    },
  });
  if (!res.ok) throw new Error(`bkns whois ${res.status}`);
  const j: any = await res.json();

  const d = j.data ?? {};
  const status: WhoisData['status'] =
    j.status === 'registered' ? 'registered' : j.status === 'available' ? 'available' : 'unknown';

  return {
    domain: j.domain ?? domain,
    status,
    registrant: d.registrant?.name ?? undefined,
    registrar: d.registrar?.name ?? undefined,
    nameservers: Array.isArray(d.nameservers) ? d.nameservers : undefined,
    created: d.dates?.created ?? undefined,
    updated: d.dates?.updated ?? undefined,
    expiry: d.dates?.expiry ?? undefined,
    domainStatus: Array.isArray(d.domainStatus) ? d.domainStatus : undefined,
    dnssec: typeof d.dnssec === 'boolean' ? d.dnssec : undefined,
    source: j.source ?? undefined,
  };
}
