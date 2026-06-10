import type { ReactNode } from 'react';
import './globals.css';

export const metadata = {
  title: 'tenmienfree.vn — tên miền .vn vừa giải phóng',
  description:
    'Theo dõi tên miền .vn được giải phóng từ VNNIC, đã chấm điểm và lọc theo đuôi & độ dài.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="vi">
      <body>{children}</body>
    </html>
  );
}
