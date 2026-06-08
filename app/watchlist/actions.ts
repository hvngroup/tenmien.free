'use server';
import { revalidatePath } from 'next/cache';
import { getCurrentUser } from '../../src/lib/auth';
import { createSubscription, deleteSubscription, setActive } from '../../src/db/watchlist';
import type { DomainFilter } from '../../src/core/filter';

function numOrU(v: FormDataEntryValue | null): number | undefined {
  const s = v == null ? '' : String(v).trim();
  return s === '' ? undefined : Number(s);
}

export async function createWatchlistAction(formData: FormData) {
  const u = await getCurrentUser();
  if (!u) throw new Error('Chưa đăng nhập');

  const tldRaw = String(formData.get('tld') ?? '').trim();
  const kwRaw = String(formData.get('keywords') ?? '').trim();
  const filter: DomainFilter = {
    tld: tldRaw ? tldRaw.split(',').map((s) => s.trim()).filter(Boolean) : undefined,
    minLen: numOrU(formData.get('minLen')),
    maxLen: numOrU(formData.get('maxLen')),
    minScore: numOrU(formData.get('minScore')),
    keywords: kwRaw ? kwRaw.split(',').map((s) => s.trim()).filter(Boolean) : undefined,
  };
  const channels = formData.getAll('channels').map(String);
  const label = String(formData.get('label') ?? '').trim() || 'Watchlist';

  await createSubscription(u.id, {
    label,
    filter,
    channels: channels.length ? channels : ['email'],
  });
  revalidatePath('/watchlist');
}

export async function deleteWatchlistAction(formData: FormData) {
  const u = await getCurrentUser();
  if (!u) throw new Error('Chưa đăng nhập');
  await deleteSubscription(u.id, Number(formData.get('id')));
  revalidatePath('/watchlist');
}

export async function toggleWatchlistAction(formData: FormData) {
  const u = await getCurrentUser();
  if (!u) throw new Error('Chưa đăng nhập');
  await setActive(u.id, Number(formData.get('id')), String(formData.get('active')) === '1');
  revalidatePath('/watchlist');
}
