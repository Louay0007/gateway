import type { Metadata } from 'next';
import Download from '@/components/marketing/desktop/download/App.jsx';

export const metadata: Metadata = {
  title: 'Download the desktop app',
  alternates: { canonical: '/desktop/download' },
  robots: { index: false, follow: false },
};

export default function Page() {
  return <Download />;
}
