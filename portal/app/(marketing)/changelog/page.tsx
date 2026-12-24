import type { Metadata } from 'next';
import SiteNav from '@/components/marketing/site-nav';
import ChangelogContent from '@/components/marketing/changelog-content';
import ZainoFooter from '@/components/marketing/zaino-footer';
import { getT } from '@/lib/i18n/server';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return {
    title: t('changelog.meta.title'),
    description: t('changelog.meta.description'),
    // Advertise the feed so a reader (or a browser) discovers it without
    // being told the URL. This is the whole point of a changelog with RSS.
    alternates: {
      canonical: '/changelog',
      types: {
        'application/rss+xml': '/changelog.xml',
      },
    },
  };
}

export default function ChangelogPage() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteNav />
      <ChangelogContent />
      <ZainoFooter />
    </div>
  );
}
