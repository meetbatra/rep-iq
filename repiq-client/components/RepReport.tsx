'use client';

import { type RepResult } from '@/lib/api';

interface RepReportProps {
  rep: RepResult;
}

export default function RepReport({ rep }: RepReportProps) {
  const isCorrect = rep.prediction === 'correct';

  return (
    <div className={`rep-card ${isCorrect ? 'rep-card--correct' : 'rep-card--incorrect'}`}>
      <div className="rep-card__left-border" aria-hidden />
      
      <div className="rep-card__inner">
        {/* Header row */}
        <div className="rep-card__header">
          <span className="rep-card__label">Rep {rep.rep_number}</span>
          <span className="rep-card__badge">
            {isCorrect ? (
              <><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg> Correct</>
            ) : (
              <><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg> Incorrect</>
            )}
          </span>
        </div>

        {/* Confidence progress */}
        <div className="rep-card__confidence">
          <div className="rep-card__confidence-main">
            <span className="rep-card__confidence-label">Confidence</span>
            <span className="rep-card__confidence-value">{rep.confidence}%</span>
          </div>
          <div className="rep-card__progress-track" aria-hidden>
            <div 
              className="rep-card__progress-bar"
              style={{ width: `${rep.confidence}%` }}
            />
          </div>
        </div>

        {/* Suggestion (only for incorrect reps) */}
        {!isCorrect && rep.suggestion && (
          <p className="rep-card__suggestion">{rep.suggestion}</p>
        )}
      </div>
    </div>
  );
}
