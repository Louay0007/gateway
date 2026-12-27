import type { Metadata } from 'next';
import { DesktopPage } from '@/components/marketing/desktop/desktop-page';

export const metadata: Metadata = {
  title: 'Desktop app',
  alternates: { canonical: '/desktop' },
  // Still carries the reference design's copy, testimonials and customer logos.
  robots: { index: false, follow: false },
};

export default function Page() {
  return <DesktopPage />;
}
