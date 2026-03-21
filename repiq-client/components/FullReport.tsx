'use client';

import { type AnalysisReport } from '@/lib/api';
import RepReport from './RepReport';

interface FullReportProps {
  report: AnalysisReport;
}

export default function FullReport({ report }: FullReportProps) {
  const percent = report.overall_score;
  const isGreen = percent >= 80;
  const isYellow = percent >= 50 && percent < 80;
  
  // Choose stroke color based on threshold
  const strokeColor = isGreen
    ? 'var(--accent)'
    : isYellow
    ? 'var(--yellow)'
    : 'var(--red)';

  // SVG arc calculation (0 to 100)
  const radius = 46;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (percent / 100) * circumference;

  const exerciseLabel = report.exercise.charAt(0).toUpperCase() + report.exercise.slice(1);

  return (
    <div className="full-report fade-in-up">
      {/* ── Summary header ── */}
      <div className="full-report__summary">
        <h2 className="full-report__exercise gradient-text">{exerciseLabel} Analysis</h2>

        {/* Circular Progress Score */}
        <div className="score-ring-wrap">
          <svg className="score-ring" width="120" height="120">
            {/* Background track */}
            <circle
              className="score-ring__track"
              cx="60" cy="60" r={radius}
              strokeWidth="10"
              fill="transparent"
            />
            {/* Foreground arc */}
            <circle
              className="score-ring__arc"
              cx="60" cy="60" r={radius}
              strokeWidth="10"
              fill="transparent"
              strokeDasharray={circumference}
              strokeDashoffset={offset}
              strokeLinecap="round"
              style={{ stroke: strokeColor }}
            />
          </svg>
          <div className="score-ring__content">
            <span className="score-ring__percent" style={{ color: strokeColor }}>
              {Math.round(percent)}<span className="score-ring__sign">%</span>
            </span>
          </div>
        </div>
        <p className="full-report__score-sub">Overall Form Score</p>

        <div className="full-report__stats">
          <div className="stat-card">
            <div className="stat-card__icon stat-card__icon--neutral">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4.6 15l-1.9 1.9a1.9 1.9 0 1 0 2.7 2.7L7.3 17.7M19.4 9l1.9-1.9a1.9 1.9 0 0 0-2.7-2.7L16.7 6.3M11.8 17.1l-2.4-2.4a2.2 2.2 0 1 1 3.1-3.1l2.4 2.4a2.2 2.2 0 0 1-3.1 3.1zM5 14l2-2 3 3-2 2zM15 10l2-2 3 3-2 2zm1 3l1 1-3 3-1-1zM5 8l1 1-3 3-1-1z"/></svg>
            </div>
            <div className="stat-card__text">
              <span className="stat-card__value">{report.total_reps}</span>
              <span className="stat-card__label">Total Reps</span>
            </div>
          </div>
          
          <div className="stat-card">
            <div className="stat-card__icon stat-card__icon--correct">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
            </div>
            <div className="stat-card__text">
              <span className="stat-card__value">{report.correct_reps}</span>
              <span className="stat-card__label">Correct</span>
            </div>
          </div>
          
          <div className="stat-card">
            <div className="stat-card__icon stat-card__icon--incorrect">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
            </div>
            <div className="stat-card__text">
              <span className="stat-card__value">{report.incorrect_reps}</span>
              <span className="stat-card__label">Incorrect</span>
            </div>
          </div>
        </div>
      </div>

      <div className="divider" />

      {/* ── Coach Says (Overall suggestion) ── */}
      <div className="coach-quote">
        <svg className="coach-quote__icon" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 21c3 0 7-1 7-8V5c0-1.25-.756-2.017-2-2H4c-1.25 0-2 .75-2 1.972V11c0 1.25.75 2 2 2 1 0 1 0 1 1v1c0 1-1 2-2 2s-1 .008-1 1.031V20c0 1 0 1 1 1z"/><path d="M15 21c3 0 7-1 7-8V5c0-1.25-.757-2.017-2-2h-4c-1.25 0-2 .75-2 1.972V11c0 1.25.75 2 2 2h.75c0 2.25.25 4-2.75 4v3c0 1 0 1 1 1z"/></svg>
        <p className="coach-quote__text">{report.overall_suggestion}</p>
      </div>

      <div className="divider" />

      {/* ── Rep-by-rep breakdown ── */}
      <div className="full-report__reps">
        <h3 className="section-title">Rep Breakdown</h3>
        <div className="rep-grid">
          {report.reps.map((rep) => (
            <RepReport key={rep.rep_number} rep={rep} />
          ))}
        </div>
      </div>
    </div>
  );
}
