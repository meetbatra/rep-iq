import ExerciseSelector from '@/components/ExerciseSelector';

export default function HomePage() {
  return (
    <main className="home">
      {/* ── Animated Background Glow ── */}
      <div className="home__bg-glow" aria-hidden />
      <div className="home__bg-glow home__bg-glow--secondary" aria-hidden />

      {/* ── Hero ── */}
      <div className="home__hero">
        <div className="home__logo-ring" aria-hidden>
          <svg width="64" height="64" viewBox="0 0 64 64" fill="none">
            <circle cx="32" cy="32" r="30" stroke="#00dc82" strokeWidth="2" strokeDasharray="6 4" />
            <circle cx="32" cy="32" r="20" fill="#00dc8215" stroke="#00dc82" strokeWidth="1.5" />
            <path d="M22 32 C22 26 28 22 32 22 C36 22 42 26 42 32 C42 38 36 42 32 42" stroke="#00dc82" strokeWidth="2" strokeLinecap="round" />
            <circle cx="32" cy="22" r="3" fill="#00dc82" />
          </svg>
        </div>
        <h1 className="home__title gradient-text">RepIQ</h1>
        <p className="home__subtitle">Analyse your exercise form with AI</p>
        <p className="home__description">
          Upload a video of your workout — our AI will analyse every rep
          and give you personalised form feedback.
        </p>
      </div>

      {/* ── Selector card ── */}
      <div className="home__card-wrapper">
        <div className="home__card glow-accent">
          <h2 className="home__card-title">Get Started</h2>
          <p className="home__card-hint">Select your exercise, then upload your video.</p>
          <ExerciseSelector />
        </div>
      </div>
    </main>
  );
}
