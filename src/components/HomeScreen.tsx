import React, { useCallback, useEffect, useState } from 'react';
import { App as CapApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { BellOff, Headphones, Plus, Play, Settings, ShieldAlert, Sun, Trash2, WifiOff } from 'lucide-react';
import { WakeEngine, type PermissionStatus } from '../plugins/wakeEngine';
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
  const [showDeviceSetup, setShowDeviceSetup] = useState(false);
  const [permissions, setPermissions] = useState<PermissionStatus>({
    exactAlarm: true,
    overlay: true,
    fullScreenIntent: true,
    allGranted: true,
  });

  const refreshPermissions = useCallback(async () => {
    try {
      const status = await WakeEngine.checkPermissions();
      setPermissions(status);
    } catch {
      // ignore on web
    }
  }, []);

  useEffect(() => {
    refreshPermissions();
    if (!Capacitor.isNativePlatform()) return;

    const sub = CapApp.addListener('appStateChange', ({ isActive }) => {
      if (isActive) {
        refreshPermissions();
      }
    });

    return () => {
      sub.then((h) => h.remove());
    };
  }, [refreshPermissions]);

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
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowDeviceSetup((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 text-[11px] px-2.5 py-1 rounded-full border transition-colors ${
              !permissions.allGranted
                ? 'bg-amber-500/15 border-amber-500/40 text-amber-200'
                : 'bg-slate-800/60 border-slate-700/50 text-slate-300 hover:text-white'
            }`}
          >
            <Settings className="w-3 h-3 text-[#F59E0B]" />
            Device Permissions
          </button>
          <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-400 bg-slate-800/60 px-2.5 py-1 rounded-full border border-slate-700/50">
            <WifiOff className="w-3 h-3 text-slate-400" />
            Offline
          </span>
        </div>
      </header>

      {/* Force Permission & OEM Setup Banner */}
      {(!permissions.allGranted || showDeviceSetup) && (
        <div className="mt-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 p-3.5 space-y-2.5">
          <div className="flex items-start gap-2.5">
            <ShieldAlert className="w-4 h-4 text-[#F59E0B] shrink-0 mt-0.5" />
            <div className="text-xs text-amber-100/90 leading-relaxed">
              <p className="font-medium text-amber-200">
                {!permissions.allGranted ? 'Alarm permissions required' : 'Device Setup'}
              </p>
              <p className="text-amber-200/75 mt-0.5">
                {!permissions.exactAlarm
                  ? 'Allow Exact Alarms so StillWake triggers on time during Doze.'
                  : !permissions.fullScreenIntent
                  ? 'Allow Full-Screen Notifications so StillWake opens over the lock screen.'
                  : !permissions.overlay
                  ? 'Allow Display Over Other Apps so StillWake wakes over the lock screen.'
                  : 'For OPPO, Xiaomi, Realme & Vivo: allow Autostart, Show on Lock screen & background pop-ups.'}
              </p>
            </div>
          </div>
          <div className="flex flex-col gap-2">
            {!permissions.allGranted && (
              <button
                type="button"
                onClick={() => WakeEngine.requestPermissions()}
                className="w-full py-2.5 rounded-xl bg-[#F59E0B] hover:bg-amber-400 text-slate-950 font-semibold text-xs transition-colors"
              >
                Enable Alarm Permissions
              </button>
            )}
            <button
              type="button"
              onClick={() => WakeEngine.openAppSettings()}
              className="w-full py-2 rounded-xl bg-slate-800/80 hover:bg-slate-700/80 border border-slate-700/70 text-slate-200 font-medium text-xs transition-colors"
            >
              Battery &amp; Autostart Settings
            </button>
          </div>
        </div>
      )}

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
