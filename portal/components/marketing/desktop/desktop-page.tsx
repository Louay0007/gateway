'use client';

import dynamic from 'next/dynamic';

// The sections read `window` while rendering, so they cannot be prerendered.
export const DesktopPage = dynamic(() => import('./sections.jsx'), { ssr: false });
