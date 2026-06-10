import type { ReactNode } from 'react';
import './globals.css';

export const metadata = {
  title: 'tenmienfree.vn — tên miền .vn vừa giải phóng free',
  description:
    'tenmienfree.vn — tên miền .vn vừa giải phóng (free) từ VNNIC, chấm điểm + brandability AI, lọc theo đuôi/độ dài/từ khóa.',
  metadataBase: new URL('https://tenmienfree.vn'),
  openGraph: {
    title: 'tenmienfree.vn — tên miền .vn vừa giải phóng free',
    description: 'Tên miền .vn vừa giải phóng, chấm điểm + brandability AI tự động.',
    url: 'https://tenmienfree.vn',
    siteName: 'tenmienfree.vn',
    locale: 'vi_VN',
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="vi">
      <body>{children}</body>
    </html>
  );
}
