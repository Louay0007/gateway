import TeamShowcase from '@/components/ui/team-showcase';
import { getT } from '@/lib/i18n/server';

/**
 * The team, as a section on the landing page.
 *
 * The showcase itself lives in components/ui and owns the interaction (which
 * photo/name is active). This wrapper only supplies the marketing shell: the
 * light-surface type tokens the rest of the landing page uses and a heading
 * that names the group. Hovering either a photo or a name highlights the
 * matching person across both columns.
 */
export default async function TeamSection() {
  const { t } = await getT();
  return (
    <section
      aria-labelledby="team-heading"
      className="relative mx-auto max-w-[78rem] px-4 py-16 sm:px-6 lg:px-36"
    >
      <div className="max-w-[56ch]">
        <h2
          id="team-heading"
          className="font-sans text-3xl font-semibold leading-[1.1] tracking-[-0.025em] text-mkt-ink sm:text-4xl"
        >
          {t("mkt.team.title")}
          <span className="mt-1 block text-mkt-muted">{t("mkt.team.titleMuted")}</span>
        </h2>
        <p className="mt-4 text-sm leading-relaxed text-mkt-muted">
          {t("mkt.team.body")}
        </p>
      </div>

      <div className="mt-10">
        <TeamShowcase />
      </div>
    </section>
  );
}
