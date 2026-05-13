'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Show, SignInButton, SignUpButton, UserButton } from '@clerk/nextjs';
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";

type Exercise = 'squat' | 'pushup';
type RepMode = 'preset' | 'custom';

const REP_OPTIONS = [10, 15, 20];

export default function HomePage() {
  const router = useRouter();
  const [exercise, setExercise] = useState<Exercise>('squat');
  const [repTarget, setRepTarget] = useState<number>(15);
  const [repMode, setRepMode] = useState<RepMode>('preset');
  const [customRepInput, setCustomRepInput] = useState<string>('');

  const customRepValue = Number(customRepInput);
  const isCustomRepValid = Number.isInteger(customRepValue) && customRepValue > 0;
  const isStartDisabled = repMode === 'custom' && !isCustomRepValid;
  const selectedRepTarget = repMode === 'custom' && isCustomRepValid ? customRepValue : repTarget;

  const startSession = () => {
    if (repMode === 'custom' && !isCustomRepValid) {
      return;
    }

    router.push(`/session?exercise=${exercise}&repCount=${selectedRepTarget}`);
  };

  return (
    <>
      <nav className="bg-[#0c0e12]/60 backdrop-blur-lg sticky top-0 z-50 flex justify-between items-center w-full px-8 py-5 max-w-screen-2xl mx-auto">
        <div className="text-2xl font-black italic tracking-tighter text-emerald-400">RepIQ</div>

        <ul className="hidden md:flex items-center gap-8 font-headline text-sm font-semibold tracking-wide uppercase">
          <li>
            <a className="text-slate-400 hover:text-emerald-200 transition-colors" href="#how-it-works">
              How it Works
            </a>
          </li>
          <li>
            <a className="text-slate-400 hover:text-emerald-200 transition-colors" href="#features">
              Features
            </a>
          </li>
          <li>
            <a className="text-slate-400 hover:text-emerald-200 transition-colors" href="#final-cta">
              Pricing
            </a>
          </li>
          <li>
            <a className="text-slate-400 hover:text-emerald-200 transition-colors" href="#final-cta">
              Community
            </a>
          </li>
        </ul>

        <div className="flex items-center gap-3">
          <Show when="signed-out">
            <SignInButton mode="modal">
              <button className="h-10 px-4 rounded-full border border-outline-variant/40 text-on-surface-variant hover:text-on-surface hover:border-primary/40 transition-colors text-sm font-semibold">
                Sign In
              </button>
            </SignInButton>
            <SignUpButton mode="modal">
              <button className="h-10 px-4 rounded-full bg-primary text-primary-foreground hover:opacity-90 transition-opacity text-sm font-semibold">
                Sign Up
              </button>
            </SignUpButton>
          </Show>
          <Show when="signed-in">
            <UserButton
              appearance={{
                elements: {
                  userButtonPopoverCard: 'bg-surface-container-low border border-outline-variant/40',
                  userButtonPopoverActionButton: 'text-on-surface hover:bg-surface-container-high',
                  userButtonPopoverFooter: 'border-t border-outline-variant/30',
                },
              }}
            />
          </Show>
        </div>

      </nav>

      <main className="flex-grow">
        <section className="relative w-full max-w-screen-2xl mx-auto px-8 pt-24 pb-32 flex flex-col lg:flex-row items-center gap-16">
          <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-primary/10 rounded-full blur-[100px] pointer-events-none"></div>

          <div className="flex-1 flex flex-col items-start z-10">
            <span className="font-label text-xs uppercase tracking-[0.2em] text-primary mb-6 font-bold">
              Precision Motion Intelligence
            </span>

            <h1 className="font-headline text-5xl md:text-7xl font-extrabold tracking-tight text-on-surface leading-[1.1] mb-8">
              Master Every Rep with <br />
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-primary to-tertiary">AI Precision.</span>
            </h1>

            <p className="font-body text-lg md:text-xl text-on-surface-variant max-w-xl mb-10 leading-relaxed">
              Real-time form correction that talks you through every set. No uploads, just results.
            </p>


            <div className="mt-16 flex flex-wrap gap-3">
              <div className="bg-surface-container rounded-full px-4 py-2 font-label text-xs text-on-surface-variant flex items-center gap-2 border border-outline-variant/20">
                <span className="material-symbols-outlined text-[16px] text-primary">videocam_off</span>
                No video upload
              </div>
              <div className="bg-surface-container rounded-full px-4 py-2 font-label text-xs text-on-surface-variant flex items-center gap-2 border border-outline-variant/20">
                <span className="material-symbols-outlined text-[16px] text-primary">data_usage</span>
                Rep-by-rep feedback
              </div>
              <div className="bg-surface-container rounded-full px-4 py-2 font-label text-xs text-on-surface-variant flex items-center gap-2 border border-outline-variant/20">
                <span className="material-symbols-outlined text-[16px] text-primary">graphic_eq</span>
                Voice cues
              </div>
              <div className="bg-surface-container rounded-full px-4 py-2 font-label text-xs text-on-surface-variant flex items-center gap-2 border border-outline-variant/20">
                <span className="material-symbols-outlined text-[16px] text-primary">sentiment_satisfied</span>
                Beginner-friendly
              </div>
            </div>
          </div>

          <div className="flex-1 w-full max-w-md relative z-10">
            <div className="absolute -inset-1 bg-gradient-to-b from-primary/20 to-surface-container-lowest blur-2xl -z-10 rounded-[2rem]"></div>

            <div className="bg-surface-container-low rounded-[2rem] p-8 border border-outline-variant/10 shadow-2xl relative overflow-hidden">
              <div className="absolute -top-10 -right-10 w-32 h-32 bg-primary/10 rounded-full blur-2xl"></div>

              <div className="flex items-center justify-between mb-8 relative z-10">
                <h3 className="font-headline text-xl font-bold text-on-surface">Quick Setup</h3>
                <div className="flex items-center gap-1 text-primary">
                  <span className="relative flex h-3 w-3">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-3 w-3 bg-primary"></span>
                  </span>
                  <span className="font-label text-xs font-bold uppercase tracking-wider ml-2">AI Ready</span>
                </div>
              </div>

              <div className="bg-surface-container-highest p-1 rounded-full flex mb-8 relative z-10">
                <Button
                  variant={exercise === 'squat' ? 'default' : 'ghost'}
                  onClick={() => setExercise('squat')}
                  className={`flex-1 py-6 rounded-full font-headline text-sm ${exercise !== 'squat' && 'text-on-surface-variant hover:text-on-surface'}`}
                >
                  Squat
                </Button>
                <Button
                  variant={exercise === 'pushup' ? 'default' : 'ghost'}
                  onClick={() => setExercise('pushup')}
                  className={`flex-1 py-6 rounded-full font-headline text-sm ${exercise !== 'pushup' && 'text-on-surface-variant hover:text-on-surface'}`}
                >
                  Push-up
                </Button>
              </div>

              <div className="mb-10 relative z-10">
                <label className="font-label text-xs text-on-surface-variant uppercase tracking-wider block mb-4">
                  Target Reps
                </label>
                <div className="grid grid-cols-4 gap-3">
                  {REP_OPTIONS.map((rep) => {
                    const selected = repMode === 'preset' && repTarget === rep;
                    return (
                      <Button
                        key={rep}
                        variant={selected ? 'outline' : 'secondary'}
                        onClick={() => {
                          setRepMode('preset');
                          setRepTarget(rep);
                        }}
                        className={`aspect-square h-auto rounded-2xl font-headline text-2xl font-bold ${
                          selected
                            ? 'border-primary/50 text-primary shadow-[0_0_15px_rgba(105,246,184,0.15)]'
                            : 'text-on-surface-variant hover:text-primary'
                        }`}
                      >
                        {rep}
                      </Button>
                    );
                  })}

                  <Button
                    variant={repMode === 'custom' ? 'outline' : 'secondary'}
                    onClick={() => setRepMode('custom')}
                    className={`aspect-square h-auto rounded-2xl font-headline text-sm font-bold flex-col gap-1 ${
                      repMode === 'custom'
                        ? 'border-primary/50 text-primary shadow-[0_0_15px_rgba(105,246,184,0.15)]'
                        : 'text-on-surface-variant hover:text-primary'
                    }`}
                  >
                    <span className="material-symbols-outlined text-lg">tune</span>
                    Custom
                  </Button>
                </div>

                {repMode === 'custom' ? (
                  <div className="mt-4">
                    <label
                      htmlFor="custom-reps"
                      className="font-label text-[11px] text-on-surface-variant uppercase tracking-wider block mb-2"
                    >
                      Enter Custom Reps
                    </label>
                    <Input
                      id="custom-reps"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      placeholder="e.g. 12"
                      value={customRepInput}
                      onChange={(event) => setCustomRepInput(event.target.value.replace(/\D/g, ''))}
                      className="w-full rounded-xl border-outline-variant/30 bg-surface-container-highest px-4 py-6 font-body text-base text-on-surface placeholder:text-on-surface-variant/60 focus-visible:ring-primary/40 focus-visible:border-primary/40"
                    />
                    {customRepInput.length > 0 && !isCustomRepValid ? (
                      <p className="mt-2 font-body text-xs text-tertiary">Please enter a whole number above 0.</p>
                    ) : null}
                  </div>
                ) : null}
              </div>

              <Show when="signed-in">
                <Button
                  onClick={startSession}
                  disabled={isStartDisabled}
                  size="lg"
                  className="w-full bg-gradient-to-r from-primary to-primary-container text-on-primary-container font-headline font-bold text-lg h-14 rounded-xl transition-all relative z-10 hover:opacity-90 disabled:opacity-50"
                >
                  Begin Session
                  <span className="material-symbols-outlined">arrow_forward</span>
                </Button>
              </Show>
              <Show when="signed-out">
                <SignInButton mode="modal">
                  <Button
                    size="lg"
                    className="w-full bg-gradient-to-r from-primary to-primary-container text-on-primary-container font-headline font-bold text-lg h-14 rounded-xl transition-all relative z-10 hover:opacity-90"
                  >
                    Sign In to Start
                    <span className="material-symbols-outlined">arrow_forward</span>
                  </Button>
                </SignInButton>
              </Show>
            </div>
          </div>
        </section>

        <section id="how-it-works" className="bg-surface-container-lowest py-32 px-8 relative">
          <div className="max-w-screen-xl mx-auto">
            <div className="text-center mb-20">
              <h2 className="font-headline text-3xl md:text-5xl font-extrabold text-on-surface mb-4">Frictionless Performance</h2>
              <p className="font-body text-on-surface-variant text-lg">From zero to perfect reps in seconds.</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-8 lg:gap-16 relative">
              <div className="relative pt-12">
                <div className="absolute top-0 left-0 text-[10rem] font-headline font-black text-surface-container-high leading-none select-none -z-10">
                  1
                </div>
                <div className="bg-surface-container p-4 inline-flex rounded-2xl mb-6">
                  <span className="material-symbols-outlined text-primary text-3xl">photo_camera</span>
                </div>
                <h3 className="font-headline text-2xl font-bold text-on-surface mb-3">Position Camera</h3>
                <p className="font-body text-on-surface-variant text-sm leading-relaxed">
                  Prop your phone against a wall or water bottle. Ensure your full body is in the frame. The AI
                  calibrates instantly.
                </p>
              </div>

              <div className="relative pt-12 mt-12 md:mt-0">
                <div className="absolute top-0 left-0 text-[10rem] font-headline font-black text-surface-container-high leading-none select-none -z-10">
                  2
                </div>
                <div className="bg-surface-container p-4 inline-flex rounded-2xl mb-6">
                  <span className="material-symbols-outlined text-primary text-3xl">fitness_center</span>
                </div>
                <h3 className="font-headline text-2xl font-bold text-on-surface mb-3">Perform Exercise</h3>
                <p className="font-body text-on-surface-variant text-sm leading-relaxed">
                  Start moving. RepIQ tracks your skeletal alignment at 60fps, providing live audio cues if your form
                  breaks down.
                </p>
              </div>

              <div className="relative pt-12 mt-12 md:mt-0">
                <div className="absolute top-0 left-0 text-[10rem] font-headline font-black text-surface-container-high leading-none select-none -z-10">
                  3
                </div>
                <div className="bg-surface-container p-4 inline-flex rounded-2xl mb-6">
                  <span className="material-symbols-outlined text-primary text-3xl">insights</span>
                </div>
                <h3 className="font-headline text-2xl font-bold text-on-surface mb-3">Review Insights</h3>
                <p className="font-body text-on-surface-variant text-sm leading-relaxed">
                  Finish your set and instantly see a breakdown of depth, tempo, and asymmetry to perfect your next
                  round.
                </p>
              </div>
            </div>
          </div>
        </section>

        <section id="features" className="py-32 px-8 max-w-screen-xl mx-auto">
          <div className="mb-16">
            <h2 className="font-headline text-4xl font-extrabold text-on-surface mb-4">Intelligence built for movement.</h2>
            <p className="font-body text-on-surface-variant max-w-2xl text-lg">
              Not just counting reps. Analyzing the biomechanics of every single one.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-surface-container-low rounded-[2rem] p-10 group hover:bg-surface-container transition-colors duration-500 relative overflow-hidden flex flex-col justify-between min-h-[320px]">
              <div className="absolute -right-20 -bottom-20 w-64 h-64 bg-primary/5 rounded-full blur-3xl group-hover:bg-primary/10 transition-all duration-700"></div>
              <div className="mb-8">
                <div className="bg-surface-container-high w-14 h-14 rounded-2xl flex items-center justify-center mb-6">
                  <span className="material-symbols-outlined text-primary text-2xl">accessibility_new</span>
                </div>
                <h3 className="font-headline text-2xl font-bold text-on-surface mb-3">Pose Tracking</h3>
                <p className="font-body text-on-surface-variant text-sm leading-relaxed max-w-sm">
                  Advanced AI maps 33 skeletal points on your body at 60fps, capturing even the most subtle deviations
                  in your form.
                </p>
              </div>
            </div>

            <div className="bg-surface-container-low rounded-[2rem] p-10 group hover:bg-surface-container transition-colors duration-500 relative overflow-hidden flex flex-col justify-between min-h-[320px]">
              <div className="absolute -right-20 -bottom-20 w-64 h-64 bg-tertiary/5 rounded-full blur-3xl group-hover:bg-tertiary/10 transition-all duration-700"></div>
              <div className="mb-8">
                <div className="bg-surface-container-high w-14 h-14 rounded-2xl flex items-center justify-center mb-6">
                  <span className="material-symbols-outlined text-tertiary text-2xl">score</span>
                </div>
                <h3 className="font-headline text-2xl font-bold text-on-surface mb-3">Per-Rep Scoring</h3>
                <p className="font-body text-on-surface-variant text-sm leading-relaxed max-w-sm">
                  Immediate quantitative feedback on depth, alignment, and tempo. Know exactly which rep was your best,
                  and why.
                </p>
              </div>
            </div>

            <div className="bg-surface-container-low rounded-[2rem] p-10 group hover:bg-surface-container transition-colors duration-500 relative overflow-hidden flex flex-col justify-between min-h-[320px]">
              <div className="absolute -right-20 -bottom-20 w-64 h-64 bg-primary/5 rounded-full blur-3xl group-hover:bg-primary/10 transition-all duration-700"></div>
              <div className="mb-8">
                <div className="bg-surface-container-high w-14 h-14 rounded-2xl flex items-center justify-center mb-6">
                  <span className="material-symbols-outlined text-primary text-2xl">record_voice_over</span>
                </div>
                <h3 className="font-headline text-2xl font-bold text-on-surface mb-3">Voice Coaching</h3>
                <p className="font-body text-on-surface-variant text-sm leading-relaxed max-w-sm">
                  Real-time audio cues alert you mid-rep if your knees cave or you miss depth, allowing you to correct
                  before injury occurs.
                </p>
              </div>
            </div>

            <div className="bg-surface-container-low rounded-[2rem] p-10 group hover:bg-surface-container transition-colors duration-500 relative overflow-hidden flex flex-col justify-between min-h-[320px]">
              <div className="absolute -right-20 -bottom-20 w-64 h-64 bg-secondary/5 rounded-full blur-3xl group-hover:bg-secondary/10 transition-all duration-700"></div>
              <div className="mb-8">
                <div className="bg-surface-container-high w-14 h-14 rounded-2xl flex items-center justify-center mb-6">
                  <span className="material-symbols-outlined text-secondary text-2xl">analytics</span>
                </div>
                <h3 className="font-headline text-2xl font-bold text-on-surface mb-3">Session Insights</h3>
                <p className="font-body text-on-surface-variant text-sm leading-relaxed max-w-sm">
                  Detailed post-workout analytics highlight your fatigue drop-off points and suggest targeted mobility
                  work based on your specific movement flaws.
                </p>
              </div>
            </div>
          </div>
        </section>

        <section id="final-cta" className="py-24 px-8 mb-16">
          <div className="max-w-screen-xl mx-auto bg-surface-container rounded-[3rem] p-16 md:p-24 text-center relative overflow-hidden flex flex-col items-center border border-outline-variant/10 shadow-2xl">
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[400px] bg-primary/10 blur-[120px] rounded-full pointer-events-none"></div>
            <h2 className="font-headline text-4xl md:text-6xl font-extrabold text-on-surface mb-8 relative z-10">
              Ready to break your plateau?
            </h2>
            <p className="font-body text-on-surface-variant text-lg md:text-xl max-w-2xl mb-12 relative z-10">
              Stop guessing if your form is right. Let AI guide you to better movement and faster results.
            </p>
            <Show when="signed-in">
              <Button
                size="lg"
                onClick={startSession}
                className="bg-gradient-to-r from-primary to-primary-container text-on-primary-container font-headline font-bold text-xl px-12 h-16 rounded-full hover:shadow-[0_0_40px_rgba(105,246,184,0.5)] transition-all duration-300 relative z-10"
              >
                Start Live Session
                <span className="material-symbols-outlined font-bold">arrow_forward</span>
              </Button>
            </Show>
            <Show when="signed-out">
              <SignInButton mode="modal">
                <Button
                  size="lg"
                  className="bg-gradient-to-r from-primary to-primary-container text-on-primary-container font-headline font-bold text-xl px-12 h-16 rounded-full hover:shadow-[0_0_40px_rgba(105,246,184,0.5)] transition-all duration-300 relative z-10"
                >
                  Sign In to Start
                  <span className="material-symbols-outlined font-bold">arrow_forward</span>
                </Button>
              </SignInButton>
            </Show>
          </div>
        </section>
      </main>

      <footer className="w-full py-12 px-8 flex flex-col md:flex-row justify-between items-center border-t border-slate-800/30 bg-[#000000]">
        <div className="text-xl font-bold text-slate-100 mb-6 md:mb-0">RepIQ</div>

        <div className="font-body text-xs text-slate-500 mb-6 md:mb-0 order-3 md:order-2">
          © 2024 RepIQ AI. Precision Motion Intelligence.
        </div>

        <ul className="flex items-center gap-6 font-body text-xs text-slate-500 order-2 md:order-3 mb-6 md:mb-0">
          <li>
            <a className="text-slate-500 hover:text-emerald-400 transition-colors" href="#">
              Privacy
            </a>
          </li>
          <li>
            <a className="text-slate-500 hover:text-emerald-400 transition-colors" href="#">
              Terms
            </a>
          </li>
          <li>
            <a className="text-slate-500 hover:text-emerald-400 transition-colors" href="#">
              Twitter
            </a>
          </li>
          <li>
            <a className="text-slate-500 hover:text-emerald-400 transition-colors" href="#">
              LinkedIn
            </a>
          </li>
        </ul>
      </footer>
    </>
  );
}
