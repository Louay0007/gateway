export function DownloadCallToAction() {
  return (
    <section className="download-cta" aria-labelledby="download-title">
      <div className="container">
        <div className="content">
          <h2 id="download-title">Try Zaino AI now.</h2>
          <div className="actions">
            <a className="button desktop" href="https://zaino-ai.com/download">
              Download for macOS<span className="button-icon download-icon" aria-hidden="true">⤓</span>
            </a>
            <a className="button mobile" href="https://zaino-ai.com/sign-in">
              Get started<span className="button-icon" aria-hidden="true">→</span>
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}

export default function App() {
  return <main><DownloadCallToAction /></main>;
}
