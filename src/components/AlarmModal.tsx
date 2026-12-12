import React, { useState } from 'react';
import { Headphones, Sun, VolumeX, X } from 'lucide-react';
import type { Alarm, AlarmMode } from '../types/alarm';

interface AlarmModalProps {
  initialAlarm: Alarm | null;
  onSave: (alarm: Omit<Alarm, 'id'> & { id?: string }) => void;
  onClose: () => void;
}

export const AlarmModal: React.FC<AlarmModalProps> = ({
  initialAlarm,
  onSave,
  onClose,
}) => {
  const [hour, setHour] = useState(initialAlarm?.hour ?? 6);
  const [minute, setMinute] = useState(initialAlarm?.minute ?? 30);
  const [mode, setMode] = useState<AlarmMode>(initialAlarm?.mode ?? 'silent');
  const [sunriseEnabled, setSunriseEnabled] = useState(
    initialAlarm?.sunriseEnabled ?? false
  );
  const [label, setLabel] = useState(initialAlarm?.label ?? '');

  const timeValue = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;

  const handleTimeChange = (value: string) => {
    const [hStr, mStr] = value.split(':');
    const h = Number(hStr);
    const m = Number(mStr);
    if (!Number.isNaN(h) && !Number.isNaN(m)) {
      setHour(h);
      setMinute(m);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      id: initialAlarm?.id,
      hour,
      minute,
      enabled: true,
      mode,
      sunriseEnabled: mode === 'silent' ? true : sunriseEnabled,
      label: label.trim(),
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md bg-[#1E293B] border border-slate-700/80 rounded-3xl p-6 text-[#F8FAFC] shadow-2xl space-y-6"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-medium">
            {initialAlarm ? 'Edit Alarm' : 'New Alarm'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full text-slate-400 hover:text-white hover:bg-slate-700/60"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Time Input */}
        <div className="flex justify-center py-2">
          <input
            type="time"
            value={timeValue}
            onChange={(e) => handleTimeChange(e.target.value)}
            className="bg-slate-900/80 border border-slate-700 rounded-2xl px-6 py-4 text-4xl font-light tabular-nums text-center text-[#F8FAFC] focus:outline-none focus:border-[#6366F1]"
          />
        </div>

        {/* Mode Toggle */}
        <div className="space-y-2.5">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
            Wake-Up Mode
          </p>
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setMode('silent')}
              className={`p-3.5 rounded-2xl border text-left transition-all ${
                mode === 'silent'
                  ? 'bg-amber-500/15 border-[#F59E0B] text-white'
                  : 'bg-slate-900/50 border-slate-700/70 text-slate-400 hover:border-slate-600'
              }`}
            >
              <div className="flex items-center gap-2 mb-1.5">
                <Sun
                  className={`w-4 h-4 ${
                    mode === 'silent' ? 'text-[#F59E0B]' : 'text-slate-400'
                  }`}
                />
                <span className="text-sm font-medium">Silent Wake</span>
              </div>
              <p className="text-[11px] leading-relaxed text-slate-400">
                10m sunrise light + soft vibration. Audio 100% off.
              </p>
            </button>

            <button
              type="button"
              onClick={() => setMode('earphone')}
              className={`p-3.5 rounded-2xl border text-left transition-all ${
                mode === 'earphone'
                  ? 'bg-indigo-500/15 border-[#6366F1] text-white'
                  : 'bg-slate-900/50 border-slate-700/70 text-slate-400 hover:border-slate-600'
              }`}
            >
              <div className="flex items-center gap-2 mb-1.5">
                <Headphones
                  className={`w-4 h-4 ${
                    mode === 'earphone' ? 'text-[#6366F1]' : 'text-slate-400'
                  }`}
                />
                <span className="text-sm font-medium">Earphone Only</span>
              </div>
              <p className="text-[11px] leading-relaxed text-slate-400">
                Audio only in earphones. Auto-mutes on unplug.
              </p>
            </button>
          </div>
        </div>

        {/* Mode-specific details */}
        {mode === 'silent' ? (
          <div className="flex items-center gap-2.5 text-xs text-amber-200/90 bg-amber-500/10 border border-amber-500/20 rounded-xl px-3.5 py-2.5">
            <VolumeX className="w-4 h-4 text-[#F59E0B] shrink-0" />
            <span>
              T–10m screen warms from deep amber to daylight at 100% brightness, followed by soft-surface vibration.
            </span>
          </div>
        ) : (
          <label className="flex items-center justify-between bg-slate-900/50 border border-slate-700/70 rounded-xl px-4 py-3 cursor-pointer">
            <div>
              <p className="text-sm font-medium text-slate-200">Include 10m Sunrise Light</p>
              <p className="text-[11px] text-slate-400">
                Off by default in Earphone Mode
              </p>
            </div>
            <input
              type="checkbox"
              checked={sunriseEnabled}
              onChange={(e) => setSunriseEnabled(e.target.checked)}
              className="h-5 w-5 accent-[#6366F1] rounded"
            />
          </label>
        )}

        {/* Optional Label */}
        <div>
          <input
            type="text"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Optional label (e.g., Early gym)"
            maxLength={32}
            className="w-full bg-slate-900/70 border border-slate-700 rounded-xl px-4 py-2.5 text-sm text-[#F8FAFC] placeholder-slate-500 focus:outline-none focus:border-[#6366F1]"
          />
        </div>

        <button
          type="submit"
          className="w-full py-3.5 rounded-2xl bg-[#6366F1] hover:bg-indigo-500 text-white font-medium transition-colors"
        >
          Save Alarm
        </button>
      </form>
    </div>
  );
};
