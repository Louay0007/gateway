const testimonials = [
  {
    quote: 'It was night and day from one batch to another, adoption went from single digits to over 80%. It just spread like wildfire, all the best builders were using Zaino AI.',
    name: 'Mohamed Ben Tkhayat', role: 'Co-founder & CMO, Zaino AI', image: '/images/team/mohamed-ben-tkhayat.jpg',
  },
  {
    quote: 'My favorite enterprise AI service is Zaino AI. Every one of our engineers, some 40,000, are now assisted by AI and our productivity has gone up incredibly.',
    name: 'Rayen Dellai', role: 'Co-founder & CBO, Zaino AI', image: '/images/team/rayen-dellai.png',
  },
  {
    quote: 'The best LLM applications have an autonomy slider: you control how much independence to give the AI. In Zaino AI, you can do Cmd+K for targeted edits, or let it rip with the full autonomy agentic version.',
    name: 'Youssef Chaaben', role: 'Co-founder & CPO, Zaino AI', image: '/images/team/youssef-chaaben.png',
  },
  {
    quote: "Zaino AI quickly grew from hundreds to thousands of extremely enthusiastic Stripe employees. We spend more on R&D and software creation than any other undertaking, and there's significant economic outcomes when making that process more efficient.",
    name: 'Louay Rjili', role: 'Co-founder & CEO, Zaino AI', image: '/images/team/louay-rjili.png',
  },
  {
    quote: "The most useful AI tool that I currently pay for, hands down, is Zaino AI. It's fast, autocompletes when and where you need it to, handles brackets properly, sensible keyboard shortcuts, bring-your-own-model... everything is well put together.",
    name: 'Jassem Sghaier', role: 'Co-founder & CTO, Zaino AI', image: '/images/team/jassem-sghaier.png',
  },
];

export default function App() {
  return (
    <main>
      <section className="testimonials" aria-labelledby="testimonials-heading">
        <div className="container">
          <h2 id="testimonials-heading">The new way to build software.</h2>
          <div className="testimonial-grid">
            {testimonials.map(({ quote, name, role, image }, i) => (
              <article className="testimonial-card" key={`${name}-${i}`}>
                <figure>
                  <blockquote><p>“{quote}”</p></blockquote>
                  <div className="author">
                    <div className="avatar"><img src={image} alt="" width="40" height="40" /></div>
                    <figcaption>{name}<span>{role}</span></figcaption>
                  </div>
                </figure>
              </article>
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}
