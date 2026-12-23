"use client";

import { Translate } from "@phosphor-icons/react";

import { LanguageSwitcher } from "@/components/i18n/language-switcher";
import { SettingsSection } from "@/components/settings/settings-section";
import { useLocale, useT } from "@/lib/i18n/client";

/**
 * The language card on Settings → Profile.
 *
 * WHY HERE AND NOT A DEDICATED TAB. A language is a property of the account's
 * experience, the same kind of thing as a display name — it belongs beside
 * "who you are", not on a tab of its own for a two-item list.
 *
 * WHY A CARD AT ALL, WHEN EVERY SURFACE ALREADY HAS THE SWITCHER. The
 * switcher in the header is found by someone who already knows it is there.
 * This is the discoverable copy: a labelled row with both language names
 * spelled out, which is what a reader who is struggling in the current
 * language goes looking for.
 *
 * IT SETS A BROWSER COOKIE, NOT A PROFILE FIELD, and the note says so. The
 * text explains the actual scope rather than implying an account-wide change
 * that would not happen on another device.
 */
export function LanguageCard() {
  const t = useT();
  const locale = useLocale();

  return (
    <SettingsSection
      id="language"
      icon={<Translate />}
      title={t("settings.language")}
      description={t("settings.language.note")}
    >
      {/* SettingsSection's body has no padding — its rows carry their own.
          The field variant is a bare control, so it needs the same inset to
          keep its edge aligned with every other card on this page. */}
      <div className="px-4 py-4 sm:px-5">
        <LanguageSwitcher
          locale={locale}
          label={t("settings.language")}
          labels={{ en: t("lang.en"), fr: t("lang.fr") }}
          variant="inline"
          hideLabel
        />
      </div>
    </SettingsSection>
  );
}
