'use client';

import { useState } from 'react';
import { track } from '@vercel/analytics';

/** Nút chia sẻ trang domain (TODOS P3 — distribution): native share trên mobile, copy link trên desktop. */
export function ShareButton({ name }: { name: string }) {
  const [copied, setCopied] = useState(false);

  async function share() {
    const url = `https://www.tenmien.free/d/${encodeURIComponent(name)}`;
    track('domain_shared', { domain: name });
    if (navigator.share) {
      await navigator.share({ title: `${name} vừa được giải phóng`, url }).catch(() => {});
      return;
    }
    await navigator.clipboard.writeText(url).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <button className="pill" onClick={share} title="Chia sẻ trang này">
      {copied ? '✓ đã copy link' : '↗ chia sẻ'}
    </button>
  );
}
