import { useCallback, useEffect, useRef, useState } from 'react';
import { App as CapApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { ActiveAlarmScreen } from './components/ActiveAlarmScreen';
import { AlarmModal } from './components/AlarmModal';
import { FocusChallengeScreen } from './components/FocusChallengeScreen';
import { HomeScreen } from './components/HomeScreen';
import { CompletedScreen, MindsetCheckInScreen } from './components/MindsetCheckInScreen';
import { WakeEngine } from './plugins/wakeEngine';
import type { ActivePhase, Alarm, EnergyState } from './types/alarm';
import {
  getNextTriggerMs,
  loadAlarms,
  saveAlarms,
  saveLastCheckIn,
} from './utils/alarmUtils';

const SUNRISE_DURATION_MS = 10 * 60 * 1000; // 10 minutes
const PREVIEW_SUNRISE_DURATION_MS = 12 * 1000; // 12 seconds for quick preview

export function App() {
  const [alarms, setAlarms] = useState<Alarm[]>(() => loadAlarms());
  const [modalOpen, setModalOpen] = useState(false);
  const [editingAlarm, setEditingAlarm] = useState<Alarm | null>(null);

  // Active wake-up flow state
  const [phase, setPhase] = useState<ActivePhase>('idle');
  const [activeAlarm, setActiveAlarm] = useState<Alarm | null>(null);
  const [sunriseProgress, setSunriseProgress] = useState(0);
  const [earphoneFallbackActive, setEarphoneFallbackActive] = useState(false);
  const [completedCheckIn, setCompletedCheckIn] = useState<{
    energy: EnergyState;
    dailyWin: string;
  } | null>(null);

  const sunriseTimerRef = useRef<number | null>(null);
  const phaseRef = useRef<ActivePhase>('idle');
  phaseRef.current = phase;

  const activeAlarmRef = useRef<Alarm | null>(null);
  activeAlarmRef.current = activeAlarm;

  // Persist alarms whenever they change
  useEffect(() => {
    saveAlarms(alarms);
  }, [alarms]);

  const clearSunriseTimer = () => {
    if (sunriseTimerRef.current !== null) {
      clearInterval(sunriseTimerRef.current);
      sunriseTimerRef.current = null;
    }
  };

  const enterRingingPhase = useCallback(async (alarm: Alarm) => {
    clearSunriseTimer();
    setPhase('ringing');
    setSunriseProgress(alarm.mode === 'silent' || alarm.sunriseEnabled ? 1 : 0);

    await WakeEngine.startForegroundAlarm({
      alarmId: alarm.id,
      mode: alarm.mode,
      phase: 'active',
    });

    if (alarm.mode === 'silent') {
      await WakeEngine.setBrightness({ level: 1.0 });
      await WakeEngine.startVibration({ intensity: 'alarm' });
    } else {
      if (alarm.sunriseEnabled) {
        await WakeEngine.setBrightness({ level: 1.0 });
      }
      const res = await WakeEngine.startEarphoneAudio();
      if (res.fallbackToVibration || !res.playing) {
        setEarphoneFallbackActive(true);
        await WakeEngine.startVibration({ intensity: 'alarm' });
      } else {
        setEarphoneFallbackActive(false);
      }
    }
  }, []);

  const startWakeFlow = useCallback(
    async (alarm: Alarm, initialPhase: 'sunrise' | 'active', isPreview = false) => {
      clearSunriseTimer();
      setActiveAlarm(alarm);
      setEarphoneFallbackActive(false);
      setCompletedCheckIn(null);

      const useSunrise =
        initialPhase === 'sunrise' && (alarm.mode === 'silent' || alarm.sunriseEnabled);

      if (useSunrise) {
        setPhase('sunrise');
        setSunriseProgress(0);
        await WakeEngine.startForegroundAlarm({
          alarmId: alarm.id,
          mode: alarm.mode,
          phase: 'sunrise',
        });
        await WakeEngine.setBrightness({ level: 1.0 });

        const duration = isPreview ? PREVIEW_SUNRISE_DURATION_MS : SUNRISE_DURATION_MS;
        const startTime = Date.now();

        sunriseTimerRef.current = window.setInterval(() => {
          const elapsed = Date.now() - startTime;
          const pct = Math.min(1, elapsed / duration);
          setSunriseProgress(pct);
          if (pct >= 1) {
            enterRingingPhase(alarm);
          }
        }, 200);
      } else {
        await enterRingingPhase(alarm);
      }
    },
    [enterRingingPhase]
  );

  // Dim & Acknowledge handler (triggered by Volume button OR Double-Tap)
  const handleAcknowledge = useCallback(async () => {
    if (phaseRef.current !== 'sunrise' && phaseRef.current !== 'ringing') return;
    clearSunriseTimer();
    setPhase('challenge');
    await WakeEngine.setBrightness({ level: 0.35 });
    // Keep vibration running continuously during the challenge
    await WakeEngine.startVibration({ intensity: 'alarm' });
  }, []);

  // Focus challenge completed -> soften vibration and move to Mindset Check-In
  const handleChallengeComplete = useCallback(async () => {
    setPhase('mindset');
    await WakeEngine.startVibration({ intensity: 'soft' });
  }, []);

  // 5-second/2-second visualization lock-in completed -> stop all vibration/audio, restore brightness, disable one-time alarm
  const handleMindsetComplete = useCallback(
    async (energy: EnergyState, dailyWin: string) => {
      await WakeEngine.stopAlarm();
      await WakeEngine.setBrightness({ level: -1.0 });

      const finishedAlarm = activeAlarmRef.current;
      if (finishedAlarm) {
        await WakeEngine.cancelAlarm({ id: finishedAlarm.id });
        setAlarms((prev) =>
          prev.map((a) =>
            a.id === finishedAlarm.id ? { ...a, enabled: false } : a
          )
        );
      }

      saveLastCheckIn({
        energy,
        dailyWin,
        completedAt: Date.now(),
      });
      setCompletedCheckIn({ energy, dailyWin });
      setPhase('completed');
    },
    []
  );

  const handleReturnHome = () => {
    setPhase('idle');
    setActiveAlarm(null);
    setCompletedCheckIn(null);
    setSunriseProgress(0);
    setEarphoneFallbackActive(false);
  };

  const launchFromPending = useCallback(
    (pending: {
      alarmId?: string;
      phase?: 'sunrise' | 'active';
      mode?: 'silent' | 'earphone';
      sunriseEnabled?: boolean;
      autoTriggerAlarm?: boolean;
    }) => {
      if (!pending.alarmId && !pending.autoTriggerAlarm) return;
      if (phaseRef.current !== 'idle') return;

      const found = pending.alarmId
        ? alarms.find((a) => a.id === pending.alarmId)
        : undefined;

      const alarmToRun: Alarm = found ?? {
        id: pending.alarmId || 'pending-alarm',
        hour: new Date().getHours(),
        minute: new Date().getMinutes(),
        enabled: true,
        mode: pending.mode === 'earphone' ? 'earphone' : 'silent',
        sunriseEnabled: Boolean(pending.sunriseEnabled),
        label: '',
      };

      startWakeFlow(alarmToRun, pending.phase === 'sunrise' ? 'sunrise' : 'active');
    },
    [alarms, startWakeFlow]
  );

  // Subscribe to native WakeEngine events & check if launched by an alarm
  useEffect(() => {
    let mounted = true;

    WakeEngine.getPendingAlarm().then((pending) => {
      if (!mounted) return;
      launchFromPending(pending);
    });

    const subVol = WakeEngine.addListener('volumeButtonPressed', () => {
      handleAcknowledge();
    });

    const subDisconnect = WakeEngine.addListener('earphoneDisconnected', () => {
      setEarphoneFallbackActive(true);
    });

    const subTrigger = WakeEngine.addListener('alarmTriggered', (data) => {
      launchFromPending(data);
    });

    const subAppState = Capacitor.isNativePlatform()
      ? CapApp.addListener('appStateChange', ({ isActive }) => {
          if (isActive) {
            WakeEngine.getPendingAlarm().then((pending) => {
              if (mounted) launchFromPending(pending);
            });
          }
        })
      : null;

    return () => {
      mounted = false;
      subVol.then((h) => h.remove());
      subDisconnect.then((h) => h.remove());
      subTrigger.then((h) => h.remove());
      subAppState?.then((h) => h.remove());
    };
  }, [handleAcknowledge, launchFromPending]);

  // Foreground fallback ticker (checks every 15s in case app stays open)
  useEffect(() => {
    const checkTimer = window.setInterval(() => {
      if (phaseRef.current !== 'idle') return;
      const now = Date.now();
      for (const alarm of alarms) {
        if (!alarm.enabled) continue;
        const triggerMs = getNextTriggerMs(alarm.hour, alarm.minute, now - 60000);
        const hasSunrise = alarm.mode === 'silent' || alarm.sunriseEnabled;
        const sunriseStartMs = triggerMs - SUNRISE_DURATION_MS;

        if (hasSunrise && now >= sunriseStartMs && now < sunriseStartMs + 16000) {
          startWakeFlow(alarm, 'sunrise');
          break;
        }
        if (now >= triggerMs && now < triggerMs + 16000) {
          startWakeFlow(alarm, 'active');
          break;
        }
      }
    }, 15000);

    return () => clearInterval(checkTimer);
  }, [alarms, startWakeFlow]);

  const handleSaveAlarm = async (data: Omit<Alarm, 'id'> & { id?: string }) => {
    const id = data.id ?? crypto.randomUUID();
    const updated: Alarm = {
      id,
      hour: data.hour,
      minute: data.minute,
      enabled: data.enabled,
      mode: data.mode,
      sunriseEnabled: data.sunriseEnabled,
      label: data.label,
    };

    setAlarms((prev) => {
      const exists = prev.some((a) => a.id === id);
      const next = exists
        ? prev.map((a) => (a.id === id ? updated : a))
        : [...prev, updated];
      return next.sort((a, b) => a.hour * 60 + a.minute - (b.hour * 60 + b.minute));
    });

    const triggerAtMs = getNextTriggerMs(updated.hour, updated.minute);
    await WakeEngine.scheduleAlarm({
      id: updated.id,
      triggerAtMs,
      mode: updated.mode,
      sunriseEnabled: updated.sunriseEnabled,
    });

    setModalOpen(false);
    setEditingAlarm(null);
  };

  const handleToggleAlarm = async (id: string) => {
    const target = alarms.find((a) => a.id === id);
    if (!target) return;
    const nextEnabled = !target.enabled;

    setAlarms((prev) =>
      prev.map((a) => (a.id === id ? { ...a, enabled: nextEnabled } : a))
    );

    if (nextEnabled) {
      await WakeEngine.scheduleAlarm({
        id: target.id,
        triggerAtMs: getNextTriggerMs(target.hour, target.minute),
        mode: target.mode,
        sunriseEnabled: target.sunriseEnabled,
      });
    } else {
      await WakeEngine.cancelAlarm({ id: target.id });
      await WakeEngine.clearPendingAlarm();
    }
  };

  const handleDeleteAlarm = async (id: string) => {
    setAlarms((prev) => prev.filter((a) => a.id !== id));
    await WakeEngine.cancelAlarm({ id });
  };

  return (
    <main className="h-full w-full bg-[#0F172A] text-[#F8FAFC]">
      <HomeScreen
        alarms={alarms}
        onToggleAlarm={handleToggleAlarm}
        onAddClick={() => {
          setEditingAlarm(null);
          setModalOpen(true);
        }}
        onEditAlarm={(alarm) => {
          setEditingAlarm(alarm);
          setModalOpen(true);
        }}
        onDeleteAlarm={handleDeleteAlarm}
        onTestAlarm={(alarm, startInSunrise) =>
          startWakeFlow(alarm, startInSunrise ? 'sunrise' : 'active', true)
        }
      />

      {modalOpen && (
        <AlarmModal
          initialAlarm={editingAlarm}
          onSave={handleSaveAlarm}
          onClose={() => {
            setModalOpen(false);
            setEditingAlarm(null);
          }}
        />
      )}

      {(phase === 'sunrise' || phase === 'ringing') && activeAlarm && (
        <ActiveAlarmScreen
          alarm={activeAlarm}
          phase={phase}
          sunriseProgress={sunriseProgress}
          earphoneFallbackActive={earphoneFallbackActive}
          onAcknowledge={handleAcknowledge}
        />
      )}

      {phase === 'challenge' && (
        <FocusChallengeScreen onComplete={handleChallengeComplete} />
      )}

      {phase === 'mindset' && (
        <MindsetCheckInScreen onComplete={handleMindsetComplete} />
      )}

      {phase === 'completed' && completedCheckIn && (
        <CompletedScreen
          energy={completedCheckIn.energy}
          dailyWin={completedCheckIn.dailyWin}
          onDone={handleReturnHome}
        />
      )}
    </main>
  );
}

export default App;
