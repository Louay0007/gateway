'use server';

/**
 * Set the language cookie.
 *
 * WHY A SERVER ACTION, NOT A ROUTE. A control that posts to `/api/lang` needs
 * a handler, a redirect and a `returnTo` parameter — three places to get the
 * path wrong. An action takes the value, writes the cookie and revalidates
 * the current tree; the browser keeps the URL it was on.
 *
 * TWO CALL SHAPES, ONE IMPLEMENTATION:
 *
 *   `setLocale(formData)`  — a plain `<form action={setLocale}>`. No JS, works
 *                           before hydration.
 *   `setLocale(locale)`    — a direct call from a client click handler, which
 *                           is what the dropdown menu uses so the choice
 *                           commits on the click rather than on a submit.
 *
 * Accepting both is deliberate: the function signature has to be stable for
 * the `<form>` path (React passes FormData), and the menu path needs a plain
 * string. A union with a discriminant is cheaper than two actions.
 *
 * `lax` rather than `strict`: a visitor following a link from the docs into
 * the dashboard should arrive in the language they chose, and a strict cookie
 * is not sent on that navigation.
 */

import { cookies } from 'next/headers';
import { revalidatePath } from 'next/cache';

import {
  LOCALE_COOKIE,
  LOCALE_COOKIE_MAX_AGE,
  isLocale,
  type Locale,
} from '@/lib/i18n/config';

export async function setLocale(input: FormData | Locale | string): Promise<void> {
  const raw =
    typeof input === 'string'
      ? input
      : input instanceof FormData
        ? String(input.get('locale') ?? '')
        : '';

  // An unknown value is a no-op, not an error: a stale bookmark or a hand-
  // edited cookie should leave the page as it was, not throw at the user.
  if (!isLocale(raw)) return;

  const jar = await cookies();
  jar.set(LOCALE_COOKIE, raw, {
    path: '/',
    maxAge: LOCALE_COOKIE_MAX_AGE,
    sameSite: 'lax',
    // Readable by the client too: nothing needs it today, but a future
    // `Intl` call in a component should be able to read the choice without a
    // round trip, and this is not a secret.
    httpOnly: false,
    secure: process.env.NODE_ENV === 'production',
  });

  // Re-render the current tree in the new language. Every route reads the
  // cookie on the server, so this is the whole invalidation.
  revalidatePath('/', 'layout');
}
