import React, { useEffect, useRef, useState } from 'react';
import { Headphones, Sun, Volume2, Vibrate } from 'lucide-react';
import type { Alarm } from '../types/alarm';
import { formatTime12, interpolateSunriseColor } from '../utils/alarmUtils';

interface ActiveAlarmScreenProps {
  alarm: Alarm;
  phase: 'sunrise' | 'ringing';
  sunriseProgress: number; // 0 to 1
  earphoneFallbackActive: boolean;
  onAcknowledge: () => void;
}

export const ActiveAlarmScreen: React.FC<ActiveAlarmScreenProps> = ({
  alarm,
  phase,
  sunriseProgress,
  earphoneFallbackActive,
  onAcknowledge,
}) => {
  const [now, setNow] = useState(() => new Date());
  const lastTapRef = useRef<{ time: number; x: number; y: number } | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const showSunrise = alarm.mode === 'silent' || alarm.sunriseEnabled;
  const bgColor = showSunrise ? interpolateSunriseColor(sunriseProgress) : '#0F172A';
  const isBright = showSunrise && sunriseProgress > 0.4;

  const { time, period } = formatTime12(now.getHours(), now.getMinutes());

  // Deliberate double-tap detector: ignores single accidental pillow/blanket touches
  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const nowMs = Date.now();
    const x = e.clientX;
    const y = e.clientY;
    const prev = lastTapRef.current;

    if (prev && nowMs - prev.time <= 360) {
      const dist = Math.hypot(x - prev.x, y - prev.y);
      if (dist <= 72) {
        lastTapRef.current = null;
        onAcknowledge();
        return;
      }
    }
    lastTapRef.current = { time: nowMs, x, y };
  };

  return (
    <div
      onPointerUp={handlePointerUp}
      style={{ backgroundColor: bgColor }}
      className="fixed inset-0 z-40 flex flex-col items-center justify-between px-6 py-14 transition-colors duration-700 cursor-pointer select-none"
    >
      {/* Top Status Pill */}
      <div
        className={`inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-medium backdrop-blur-md ${
          isBright
            ? 'bg-slate-900/15 text-slate-900 border border-slate-900/15'
            : 'bg-slate-800/70 text-slate-200 border border-slate-700/60'
        }`}
      >
        {phase === 'sunrise' ? (
          <>
            <Sun className="w-3.5 h-3.5" />
            <span>Sunrise Phase · {Math.round(sunriseProgress * 100)}%</span>
          </>
        ) : alarm.mode === 'silent' ? (
          <>
            <Vibrate className="w-3.5 h-3.5" />
            <span>Silent Wake · Soft Vibration</span>
          </>
        ) : earphoneFallbackActive ? (
          <>
            <Vibrate className="w-3.5 h-3.5" />
            <span>Earphones Unplugged · Vibration Fallback</span>
          </>
        ) : (
          <>
            <Headphones className="w-3.5 h-3.5" />
            <span>Earphone Audio Active · Speaker Muted</span>
          </>
        )}
      </div>

      {/* Center Clock */}
      <div className="text-center">
        <div className="flex items-baseline justify-center gap-2">
          <span
            className={`text-7xl font-light tabular-nums tracking-tight ${
              isBright ? 'text-slate-900' : 'text-[#F8FAFC]'
            }`}
          >
            {time}
          </span>
          <span
            className={`text-xl font-medium ${
              isBright ? 'text-slate-700' : 'text-slate-400'
            }`}
          >
            {period}
          </span>
        </div>
        {alarm.label && (
          <p
            className={`mt-2 text-base font-medium ${
              isBright ? 'text-slate-800' : 'text-slate-300'
            }`}
          >
            {alarm.label}
          </p>
        )}
      </div>

      {/* Bottom Dim & Acknowledge Instructions */}
      <div className="w-full max-w-xs text-center space-y-2">
        <div
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-2xl text-xs font-medium ${
            isBright
              ? 'bg-slate-900/10 text-slate-900'
              : 'bg-slate-800/70 text-slate-300'
          }`}
        >
          <Volume2 className="w-4 h-4 shrink-0" />
          <span>Double-tap screen or press Volume to dim</span>
        </div>
        <p
          className={`text-[11px] ${
            isBright ? 'text-slate-700' : 'text-slate-500'
          }`}
        >
          Single touches are ignored to prevent accidental snooze
        </p>
      </div>
    </div>
  );
};
