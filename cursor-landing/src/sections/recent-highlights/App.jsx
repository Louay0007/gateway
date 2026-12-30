const highlights = [
  { date: 'Dec 27, 2026', iso: '2026-12-27', category: 'Company', title: 'English and French everywhere, plus a desktop app page', author: 'Zaino AI Team', minutes: 3, avatar: '/zaino-icon.svg', href: 'https://zaino-ai.com/changelog' },
  { date: 'Dec 24, 2026', iso: '2026-12-24', category: 'Product', title: 'One free plan, no end date', author: 'Zaino AI Team', minutes: 2, avatar: '/zaino-icon.svg', href: 'https://zaino-ai.com/pricing' },
  { date: 'Dec 21, 2026', iso: '2026-12-21', category: 'Product', title: 'Clearer limits, faster answers, cleaner dashboard', author: 'Zaino AI Team', minutes: 3, avatar: '/zaino-icon.svg', href: 'https://zaino-ai.com/changelog' },
  { date: 'Dec 18, 2026', iso: '2026-12-18', category: 'Product', title: 'Chat fixes: attachments, retry and mobile', author: 'Zaino AI Team', minutes: 27, href: 'https://zaino-ai.com/changelog' },
];

export default function App() {
  return <main><section className="highlights" aria-labelledby="highlights-heading">
    <div className="container">
      <h2 id="highlights-heading">Recent highlights</h2>
      <div className="card-scroller"><div className="cards">
        {highlights.map(item => <article key={item.title}>
          <a className="card" href={item.href}>
            <div className="card-content">
              <div className="metadata"><time dateTime={item.iso}>{item.date}</time><span aria-hidden="true">·</span><span>{item.category}</span></div>
              <p>{item.title}</p>
              <div className="byline"><span className="avatar">{item.avatar ? <img src={item.avatar.startsWith('/') ? item.avatar : 'https://assets.21st.dev/42nd/studio/aa939b14c8f12f46691895406ecaa9d4c87662d3775b7bb7145822f15e431daf/assets/' + item.avatar} alt="" /> : <span aria-label={item.author}>VM</span>}</span><span className="author">{item.author}<span className="reading-time"> · {item.minutes} min read</span></span></div>
            </div>
          </a>
        </article>)}
      </div></div>
      <a className="blog-link" href="https://zaino-ai.com/changelog">View all updates →</a>
    </div>
  </section></main>;
}
