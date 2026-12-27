'use client';

import Navigation from './navigation/App.jsx';
import './navigation/style.css';
import HeroAndProductPreview from './hero-and-product-preview/App.jsx';
import './hero-and-product-preview/style.css';
import CustomerLogos from './customer-logos/App.jsx';
import './customer-logos/style.css';
import MarketingOutcomesManifesto from './marketing-outcomes-manifesto/App.jsx';
import './marketing-outcomes-manifesto/style.css';
import DubLinks from './dub-links/App.jsx';
import './dub-links/style.css';
import DubLinksTestimonial from './dub-links-testimonial/App.jsx';
import './dub-links-testimonial/style.css';
import DubAnalytics from './dub-analytics/App.jsx';
import './dub-analytics/style.css';
import CtoTestimonial from './cto-testimonial/App.jsx';
import './cto-testimonial/style.css';
import Integrations from './integrations/App.jsx';
import './integrations/style.css';
import BuiltToScale from './built-to-scale/App.jsx';
import './built-to-scale/style.css';
import ClosingCallToAction from './closing-call-to-action/App.jsx';
import './closing-call-to-action/style.css';
import ZainoFooter from '../zaino-footer';

const SECTIONS = [
  ['navigation', Navigation],
  ['hero-and-product-preview', HeroAndProductPreview],
  ['customer-logos', CustomerLogos],
  ['marketing-outcomes-manifesto', MarketingOutcomesManifesto],
  ['dub-links', DubLinks],
  ['dub-links-testimonial', DubLinksTestimonial],
  ['dub-analytics', DubAnalytics],
  ['cto-testimonial', CtoTestimonial],
  ['integrations', Integrations],
  ['built-to-scale', BuiltToScale],
  ['closing-call-to-action', ClosingCallToAction],
];

export default function DesktopSections() {
  return (
    <main className="bg-white text-neutral-900">
      {SECTIONS.map(([name, Section]) => (
        <div key={name} className={`${name}-root`} style={{ isolation: 'isolate' }}>
          <Section />
        </div>
      ))}
      {/* The captured page is light-only, so the footer must not follow a dark theme. */}
      <div className="light-surface">
        <ZainoFooter onDark={false} />
      </div>
    </main>
  );
}
