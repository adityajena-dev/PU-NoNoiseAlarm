import React, { useEffect, useState } from 'react';
import { BellOff, Headphones, Plus, Play, Sun, Trash2, WifiOff } from 'lucide-react';
import type { Alarm } from '../types/alarm';
import { formatCountdown, formatTime12, getNextTriggerMs } from '../utils/alarmUtils';

interface HomeScreenProps {
  alarms: Alarm[];
  onToggleAlarm: (id: string) => void;
  onAddClick: () => void;
  onEditAlarm: (alarm: Alarm) => void;
  onDeleteAlarm: (id: string) => void;
  onTestAlarm: (alarm: Alarm, startInSunrise: boolean) => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  alarms,
  onToggleAlarm,
  onAddClick,
  onEditAlarm,
  onDeleteAlarm,
  onTestAlarm,
}) => {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const current12 = formatTime12(now.getHours(), now.getMinutes());
  const dateLabel = now.toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  });

  // Find nearest enabled alarm
  const nextAlarmInfo = alarms
    .filter((a) => a.enabled)
    .map((a) => ({
      alarm: a,
      triggerMs: getNextTriggerMs(a.hour, a.minute, now.getTime()),
    }))
    .sort((a, b) => a.triggerMs - b.triggerMs)[0];

  return (
    <div className="min-h-full w-full bg-[#0F172A] text-[#F8FAFC] flex flex-col justify-between px-6 pt-12 pb-8 max-w-md mx-auto">
      {/* Minimal Header */}
      <header className="flex items-center justify-between">
        <span className="text-xs font-medium tracking-[0.2em] uppercase text-slate-400">
          StillWake
        </span>
        <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-400 bg-slate-800/60 px-2.5 py-1 rounded-full border border-slate-700/50">
          <WifiOff className="w-3 h-3 text-slate-400" />
          Offline Ready
        </span>
      </header>

      {/* Center Digital Clock & Status Pill */}
      <section className="flex flex-col items-center text-center my-8">
        <p className="text-sm text-slate-400 mb-2 tracking-wide">{dateLabel}</p>
        <div className="flex items-baseline gap-2">
          <span className="text-6xl sm:text-7xl font-light tracking-tight tabular-nums text-[#F8FAFC]">
            {current12.time}
          </span>
          <span className="text-lg font-medium text-slate-400">{current12.period}</span>
        </div>

        {/* Active Alarm Status Pill */}
        <div className="mt-5">
          {nextAlarmInfo ? (
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-slate-800/80 border border-slate-700/70 text-xs text-slate-200">
              <span
                className={`w-2 h-2 rounded-full ${
                  nextAlarmInfo.alarm.mode === 'silent' ? 'bg-[#F59E0B]' : 'bg-[#6366F1]'
                }`}
              />
              <span>
                Next{' '}
                <strong className="font-semibold text-white">
                  {formatTime12(nextAlarmInfo.alarm.hour, nextAlarmInfo.alarm.minute).time}{' '}
                  {formatTime12(nextAlarmInfo.alarm.hour, nextAlarmInfo.alarm.minute).period}
                </strong>
              </span>
              <span className="text-slate-500">·</span>
              <span className="text-slate-300">
                {formatCountdown(nextAlarmInfo.triggerMs, now.getTime())}
              </span>
            </div>
          ) : (
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-slate-800/50 border border-slate-800 text-xs text-slate-400">
              <BellOff className="w-3.5 h-3.5 text-slate-500" />
              <span>No active alarm</span>
            </div>
          )}
        </div>
      </section>

      {/* Alarm List */}
      <section className="flex-1 overflow-y-auto space-y-3 my-2">
        {alarms.length === 0 ? (
          <div className="text-center py-10 px-4 rounded-2xl border border-dashed border-slate-800 bg-slate-900/40">
            <p className="text-sm text-slate-400">
              Set a silent sunrise or earphone-only wake-up.
            </p>
          </div>
        ) : (
          alarms.map((alarm) => {
            const { time, period } = formatTime12(alarm.hour, alarm.minute);
            const isSilent = alarm.mode === 'silent';
            return (
              <div
                key={alarm.id}
                className={`rounded-2xl p-4 border transition-colors ${
                  alarm.enabled
                    ? 'bg-slate-800/60 border-slate-700/70'
                    : 'bg-slate-900/40 border-slate-800/60 opacity-65'
                }`}
              >
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => onEditAlarm(alarm)}
                    className="text-left flex-1 focus:outline-none"
                  >
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-3xl font-light tabular-nums text-[#F8FAFC]">
                        {time}
                      </span>
                      <span className="text-xs font-medium text-slate-400">{period}</span>
                    </div>
                    <div className="flex items-center gap-2 mt-1.5">
                      <span
                        className={`inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full ${
                          isSilent
                            ? 'bg-amber-500/15 text-[#F59E0B]'
                            : 'bg-indigo-500/15 text-indigo-300'
                        }`}
                      >
                        {isSilent ? (
                          <>
                            <Sun className="w-3 h-3" />
                            Silent Sunrise
                          </>
                        ) : (
                          <>
                            <Headphones className="w-3 h-3" />
                            Earphone Only
                          </>
                        )}
                      </span>
                      {alarm.label && (
                        <span className="text-xs text-slate-400 truncate max-w-[140px]">
                          {alarm.label}
                        </span>
                      )}
                    </div>
                  </button>

                  {/* Toggle Switch */}
                  <button
                    type="button"
                    role="switch"
                    aria-checked={alarm.enabled}
                    onClick={() => onToggleAlarm(alarm.id)}
                    className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ${
                      alarm.enabled ? 'bg-[#6366F1]' : 'bg-slate-700'
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow transition duration-200 ${
                        alarm.enabled ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {/* Subtle quick actions row */}
                <div className="flex items-center justify-between mt-3 pt-2.5 border-t border-slate-700/40 text-xs text-slate-400">
                  <button
                    type="button"
                    onClick={() => onTestAlarm(alarm, isSilent || alarm.sunriseEnabled)}
                    className="inline-flex items-center gap-1.5 text-slate-300 hover:text-white transition-colors"
                  >
                    <Play className="w-3 h-3 text-[#6366F1]" />
                    Preview wake flow
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteAlarm(alarm.id)}
                    aria-label="Delete alarm"
                    className="p-1 text-slate-500 hover:text-rose-400 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </section>

      {/* Primary + Add Alarm Button */}
      <footer className="pt-4">
        <button
          type="button"
          onClick={onAddClick}
          className="w-full py-4 rounded-2xl bg-[#6366F1] hover:bg-indigo-500 active:scale-[0.99] transition-all text-white font-medium text-base flex items-center justify-center gap-2 shadow-lg shadow-indigo-950/50"
        >
          <Plus className="w-5 h-5" />
          Add Alarm
        </button>
      </footer>
    </div>
  );
};
