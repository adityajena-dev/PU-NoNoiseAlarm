import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, CheckCircle2, Sparkles } from 'lucide-react';
import type { EnergyState } from '../types/alarm';

interface MindsetCheckInScreenProps {
  onComplete: (energy: EnergyState, dailyWin: string) => void;
}

const ENERGY_OPTIONS: EnergyState[] = ['Calm', 'Groggy', 'Focused', 'Restless'];

const PRESET_WINS = [
  'Deep work block',
  'Morning movement',
  'Ship key milestone',
  'Stay calm & present',
];

const HOLD_DURATION_MS = 5000;

export const MindsetCheckInScreen: React.FC<MindsetCheckInScreenProps> = ({
  onComplete,
}) => {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [energy, setEnergy] = useState<EnergyState>('Calm');
  const [dailyWin, setDailyWin] = useState('');
  const [holdProgress, setHoldProgress] = useState(0);
  const [isHolding, setIsHolding] = useState(false);

  const holdStartRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const completedRef = useRef(false);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  const stopHold = () => {
    if (completedRef.current) return;
    setIsHolding(false);
    holdStartRef.current = null;
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setHoldProgress(0);
  };

  const startHold = () => {
    if (completedRef.current) return;
    setIsHolding(true);
    holdStartRef.current = performance.now();

    const tick = (now: number) => {
      if (holdStartRef.current === null || completedRef.current) return;
      const elapsed = now - holdStartRef.current;
      const pct = Math.min(1, elapsed / HOLD_DURATION_MS);
      setHoldProgress(pct);

      if (pct >= 1) {
        completedRef.current = true;
        setIsHolding(false);
        onComplete(energy, dailyWin.trim() || 'Move with clarity today');
        return;
      }
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
  };

  const radius = 78;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - holdProgress);
  const secondsLeft = Math.max(0, Math.ceil((1 - holdProgress) * 5));

  return (
    <div className="fixed inset-0 z-40 bg-[#0F172A] text-[#F8FAFC] flex flex-col justify-between px-6 py-12 max-w-md mx-auto">
      {/* Progress Dots */}
      <div className="flex items-center justify-between">
        <span className="text-xs uppercase tracking-[0.18em] text-slate-400">
          Morning Check-In · {step}/3
        </span>
        <div className="flex gap-1.5">
          {[1, 2, 3].map((s) => (
            <span
              key={s}
              className={`h-1.5 rounded-full transition-all ${
                s <= step ? 'w-6 bg-[#6366F1]' : 'w-2 bg-slate-700'
              }`}
            />
          ))}
        </div>
      </div>

      {/* Step 1: Energy Check */}
      {step === 1 && (
        <div className="my-auto space-y-6">
          <div className="space-y-2">
            <h2 className="text-2xl font-light text-[#F8FAFC]">
              How is your energy right now?
            </h2>
            <p className="text-sm text-slate-400">
              Name your current state without judgment.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {ENERGY_OPTIONS.map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => {
                  setEnergy(opt);
                  setStep(2);
                }}
                className="py-5 px-4 rounded-2xl bg-slate-800/70 hover:bg-[#6366F1]/25 border border-slate-700/80 hover:border-[#6366F1] text-base font-medium text-[#F8FAFC] transition-all active:scale-[0.98]"
              >
                {opt}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Step 2: Daily Win */}
      {step === 2 && (
        <div className="my-auto space-y-6">
          <div className="space-y-2">
            <h2 className="text-2xl font-light text-[#F8FAFC]">
              What is your single most important win for today?
            </h2>
            <p className="text-sm text-slate-400">
              One clear outcome that makes today a success.
            </p>
          </div>

          <input
            type="text"
            value={dailyWin}
            onChange={(e) => setDailyWin(e.target.value)}
            placeholder="e.g., Finish the architecture proposal"
            maxLength={64}
            autoFocus
            className="w-full bg-slate-800/70 border border-slate-700 rounded-2xl px-4 py-4 text-base text-[#F8FAFC] placeholder-slate-500 focus:outline-none focus:border-[#6366F1]"
          />

          <div className="flex flex-wrap gap-2">
            {PRESET_WINS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setDailyWin(preset)}
                className={`px-3 py-1.5 rounded-full text-xs border transition-colors ${
                  dailyWin === preset
                    ? 'bg-[#6366F1]/25 border-[#6366F1] text-indigo-200'
                    : 'bg-slate-800/60 border-slate-700/70 text-slate-300 hover:border-slate-500'
                }`}
              >
                {preset}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setStep(3)}
            disabled={!dailyWin.trim()}
            className="w-full py-4 rounded-2xl bg-[#6366F1] disabled:bg-slate-800 disabled:text-slate-500 text-white font-medium flex items-center justify-center gap-2 transition-colors"
          >
            Continue
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Step 3: 5-Second Visualization Lock-In */}
      {step === 3 && (
        <div className="my-auto flex flex-col items-center text-center space-y-8">
          <div className="space-y-2">
            <h2 className="text-2xl font-light text-[#F8FAFC]">
              Picture tonight: how will it feel once that win is done?
            </h2>
            <p className="text-sm text-[#F59E0B] font-medium">
              “{dailyWin.trim()}”
            </p>
          </div>

          {/* 5-second Hold Circular Button */}
          <div className="relative w-48 h-48 flex items-center justify-center">
            <svg className="w-48 h-48 -rotate-90" viewBox="0 0 180 180">
              <circle
                cx="90"
                cy="90"
                r={radius}
                stroke="#1E293B"
                strokeWidth="8"
                fill="none"
              />
              <circle
                cx="90"
                cy="90"
                r={radius}
                stroke="#6366F1"
                strokeWidth="8"
                strokeLinecap="round"
                fill="none"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
              />
            </svg>

            <button
              type="button"
              onPointerDown={startHold}
              onPointerUp={stopHold}
              onPointerLeave={stopHold}
              onPointerCancel={stopHold}
              onContextMenu={(e) => e.preventDefault()}
              className={`absolute w-36 h-36 rounded-full flex flex-col items-center justify-center px-3 text-center transition-transform select-none touch-none ${
                isHolding
                  ? 'bg-[#6366F1] scale-95 text-white shadow-[0_0_32px_rgba(99,102,241,0.5)]'
                  : 'bg-slate-800/90 border border-slate-700 text-slate-200 hover:bg-slate-800'
              }`}
            >
              <Sparkles className="w-5 h-5 mb-1.5 text-indigo-200" />
              <span className="text-xs font-medium leading-snug">
                {isHolding
                  ? `Hold… ${secondsLeft}s`
                  : "Hold for 5s to lock in today's state"}
              </span>
            </button>
          </div>
        </div>
      )}

      <div className="text-center text-xs text-slate-500">
        Gentle pulse stops once your intention is locked in
      </div>
    </div>
  );
};

interface CompletedScreenProps {
  energy: EnergyState;
  dailyWin: string;
  onDone: () => void;
}

export const CompletedScreen: React.FC<CompletedScreenProps> = ({
  energy,
  dailyWin,
  onDone,
}) => {
  return (
    <div className="fixed inset-0 z-40 bg-[#0F172A] text-[#F8FAFC] flex flex-col items-center justify-between px-6 py-14 max-w-md mx-auto text-center">
      <div />
      <div className="space-y-6">
        <div className="w-16 h-16 rounded-full bg-emerald-500/15 border border-emerald-400/30 flex items-center justify-center mx-auto">
          <CheckCircle2 className="w-8 h-8 text-emerald-400" />
        </div>
        <div className="space-y-2">
          <p className="text-xs uppercase tracking-[0.2em] text-slate-400">
            State Locked In · {energy}
          </p>
          <h2 className="text-2xl font-light text-[#F8FAFC]">
            Today’s Win
          </h2>
          <p className="text-lg font-medium text-[#F59E0B] max-w-xs mx-auto">
            “{dailyWin}”
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={onDone}
        className="w-full py-4 rounded-2xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-medium transition-colors"
      >
        Return Home
      </button>
    </div>
  );
};
