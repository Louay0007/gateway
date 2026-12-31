const releases = [
  { date: 'Dec 31, 2026', datetime: '2026-12-31', title: 'New Models Live — Sonnet 5.5, Opus 5.6, GPT 6.3 Astra and Fable 5.2', slug: 'v1-16-0' },
  { date: 'Dec 27, 2026', datetime: '2026-12-27', title: 'English and French Everywhere, Plus a Desktop App Page', slug: 'v1-15-0' },
  { date: 'Dec 24, 2026', datetime: '2026-12-24', title: 'One Free Plan, With No End Date', slug: 'v1-14-0' },
  { date: 'Dec 24, 2026', datetime: '2026-12-24', title: 'Clearer Limits, Faster Replies and a Cleaner Dashboard', slug: 'v1-13-0' },
  { date: 'Dec 23, 2026', datetime: '2026-12-23', title: 'Chat Fixes: Attachments, Retry and Mobile', slug: 'v1-12-0' },
];

export default function App() {
  return (
    <main>
      <section className="changelog" aria-labelledby="changelog-title">
        <div className="container">
          <h2 id="changelog-title">Changelog</h2>
          <div className="release-scroller">
            <div className="release-grid">
              {releases.map(release => (
                <article className="release" key={release.slug}>
                  <a className="release-card" href={`https://zaino-ai.com/changelog#${release.slug}`}>
                    <time dateTime={`${release.datetime}T00:00:00.000Z`}>{release.date}</time>
                    <p>{release.title}</p>
                  </a>
                </article>
              ))}
            </div>
          </div>
          <a className="changelog-link" href="https://zaino-ai.com/changelog">See what's new in Zaino AI →</a>
        </div>
      </section>
    </main>
  );
}
