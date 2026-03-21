'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { analyzeVideo } from '@/lib/api';

const MAX_FILE_SIZE_BYTES = 50 * 1024 * 1024; // 50 MB

type Exercise = 'squat' | 'pushup';

function formatFileSize(bytes: number) {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

export default function ExerciseSelector() {
  const router = useRouter();

  const [exercise, setExercise] = useState<Exercise | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  function handleExerciseSelect(ex: Exercise) {
    setExercise(ex);
    setError(null);
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const selected = e.target.files?.[0] ?? null;
    setFile(selected);
    setError(null);
  }

  function handleDragOver(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    if (!exercise || loading) return;
    setIsDragging(true);
  }

  function handleDragLeave(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setIsDragging(false);
  }

  function handleDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setIsDragging(false);
    if (!exercise || loading) return;

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      setFile(e.dataTransfer.files[0]);
      setError(null);
      e.dataTransfer.clearData();
    }
  }

  async function handleAnalyse() {
    if (!exercise) {
      setError('Please select an exercise');
      return;
    }
    if (!file) {
      setError('Please upload a video');
      return;
    }
    if (file.size > MAX_FILE_SIZE_BYTES) {
      setError('Video too large, please upload a shorter video');
      return;
    }

    setError(null);
    setLoading(true);

    try {
      const report = await analyzeVideo(exercise, file);
      localStorage.setItem('repiq_report', JSON.stringify(report));
      router.push('/report');
    } catch {
      setError('Something went wrong, please try again');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="selector">
      {/* ── Exercise buttons ── */}
      <div className="selector__exercises">
        <button
          id="btn-squat"
          className={`exercise-btn ${exercise === 'squat' ? 'exercise-btn--active' : ''}`}
          onClick={() => handleExerciseSelect('squat')}
          disabled={loading}
        >
          <span className="exercise-btn__icon">🏋️</span> Squat
        </button>
        <button
          id="btn-pushup"
          className={`exercise-btn ${exercise === 'pushup' ? 'exercise-btn--active' : ''}`}
          onClick={() => handleExerciseSelect('pushup')}
          disabled={loading}
        >
          <span className="exercise-btn__icon">💪</span> Push-up
        </button>
      </div>

      {/* ── File upload Dropzone ── */}
      <div className={`selector__upload-wrapper ${!exercise ? 'selector__upload-wrapper--hidden' : ''}`}>
        <div
          className={`dropzone ${isDragging ? 'dropzone--dragging' : ''} ${file ? 'dropzone--has-file' : ''}`}
          onClick={() => exercise && !loading && fileInputRef.current?.click()}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
        >
          <input
            ref={fileInputRef}
            id="video-upload"
            type="file"
            accept="video/*"
            style={{ display: 'none' }}
            onChange={handleFileChange}
            disabled={loading || !exercise}
          />
          
          {!file ? (
            <div className="dropzone__empty">
              <svg className="dropzone__icon" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="17 8 12 3 7 8" />
                <line x1="12" y1="3" x2="12" y2="15" />
              </svg>
              <p className="dropzone__text">
                <span className="dropzone__text-bold">Click to upload</span> or drag and drop
              </p>
              <p className="dropzone__subtext">MP4, MOV, or WEBM (max. 50MB)</p>
            </div>
          ) : (
            <div className="dropzone__filled">
              <svg className="dropzone__file-icon" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                <polyline points="14 2 14 8 20 8" />
                <polygon points="12 18 15.5 13.5 13.5 13.5 13.5 9 10.5 9 10.5 13.5 8.5 13.5" />
              </svg>
              <div className="dropzone__file-info">
                <p className="dropzone__filename" title={file.name}>{file.name}</p>
                <p className="dropzone__filesize">{formatFileSize(file.size)}</p>
              </div>
            </div>
          )}
        </div>
        
        <p className="selector__hint">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>
          For best results, film your entire body from the side view.
        </p>
      </div>

      {/* ── Analyse button ── */}
      <div className={`selector__action ${!file || !exercise ? 'selector__action--hidden' : ''}`}>
        <button
          id="btn-analyse"
          className="analyse-btn"
          onClick={handleAnalyse}
          disabled={loading}
        >
          {loading ? (
            <span className="analyse-btn__loading">
              <span className="spinner" />
              Analysing your video... This may take a few seconds
            </span>
          ) : (
            'Analyse Form'
          )}
        </button>
      </div>

      {/* ── Error message ── */}
      {error && <p className="selector__error" role="alert">{error}</p>}
    </div>
  );
}
