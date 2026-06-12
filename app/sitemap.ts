import type { MetadataRoute } from 'next';
import { allVisibleNames, recentFreedDates, visibleTlds } from '../src/db/seo-pages';

/**
 * Sitemap động (programmatic SEO): trang tĩnh + 15k trang /d/ + trang ngày + trang đuôi.
 * <50k URL nên 1 sitemap là đủ. Refresh 1h cùng nhịp ISR.
 */
export const revalidate = 3600;

const BASE = 'https://tenmien.free';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [names, dates, tlds] = await Promise.all([allVisibleNames(), recentFreedDates(), visibleTlds()]);
  return [
    { url: `${BASE}/`, changeFrequency: 'hourly', priority: 1 },
    { url: `${BASE}/check`, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${BASE}/giveaway`, changeFrequency: 'weekly', priority: 0.7 },
    ...dates.map((d) => ({
      url: `${BASE}/ngay/${d}`,
      changeFrequency: 'daily' as const,
      priority: 0.7,
    })),
    ...tlds.map((t) => ({
      url: `${BASE}/duoi/${t}`,
      changeFrequency: 'daily' as const,
      priority: 0.6,
    })),
    ...names.map((n) => ({
      url: `${BASE}/d/${encodeURIComponent(n.name)}`,
      lastModified: n.freedAt ?? undefined,
      changeFrequency: 'weekly' as const,
      priority: 0.5,
    })),
  ];
}
