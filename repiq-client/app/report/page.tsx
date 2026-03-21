'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { type AnalysisReport } from '@/lib/api';
import FullReport from '@/components/FullReport';

const STORAGE_KEY = 'repiq_report';

export default function ReportPage() {
  const router = useRouter();
  const [report, setReport] = useState<AnalysisReport | null>(null);

  useEffect(() => {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      router.replace('/');
      return;
    }
    try {
      setReport(JSON.parse(raw) as AnalysisReport);
    } catch {
      router.replace('/');
    }
  }, [router]);

  if (!report) {
    return (
      <main className="report-loading">
        <span className="spinner spinner--lg" />
      </main>
    );
  }

  return (
    <main className="report-page">
      <div className="report-page__inner">
        <FullReport report={report} />

        <button
          id="btn-analyse-another"
          className="back-btn"
          onClick={() => router.push('/')}
        >
          ← Analyse Another Video
        </button>
      </div>
    </main>
  );
}
