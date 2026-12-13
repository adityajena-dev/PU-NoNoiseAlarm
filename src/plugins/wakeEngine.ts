import { Capacitor, registerPlugin } from '@capacitor/core';
import type { PluginListenerHandle } from '@capacitor/core';
import { Haptics } from '@capacitor/haptics';
import type { AlarmMode } from '../types/alarm';

export interface ScheduleAlarmOptions {
  id: string;
  triggerAtMs: number;
  mode: AlarmMode;
  sunriseEnabled: boolean;
}

export interface EarphoneStatus {
  connected: boolean;
  deviceType?: string;
}

export interface EarphoneAudioResult {
  playing: boolean;
  fallbackToVibration: boolean;
  deviceType?: string;
}

export interface PendingLaunchAlarm {
  alarmId?: string;
  phase?: 'sunrise' | 'active';
  mode?: AlarmMode;
  sunriseEnabled?: boolean;
  autoTriggerAlarm?: boolean;
}

export interface PermissionStatus {
  exactAlarm: boolean;
  overlay: boolean;
  fullScreenIntent: boolean;
  allGranted: boolean;
}

export interface WakeEnginePluginInterface {
  checkPermissions(): Promise<PermissionStatus>;
  requestPermissions(): Promise<void>;
  openAppSettings(): Promise<void>;
  scheduleAlarm(options: ScheduleAlarmOptions): Promise<void>;
  cancelAlarm(options: { id: string }): Promise<void>;
  setBrightness(options: { level: number }): Promise<void>;
  startVibration(options: { intensity: 'alarm' | 'soft' }): Promise<void>;
  stopVibration(): Promise<void>;
  startEarphoneAudio(): Promise<EarphoneAudioResult>;
  stopEarphoneAudio(): Promise<void>;
  checkEarphoneConnected(): Promise<EarphoneStatus>;
  startForegroundAlarm(options: {
    alarmId: string;
    mode: AlarmMode;
    phase: 'sunrise' | 'active';
  }): Promise<void>;
  stopAlarm(): Promise<void>;
  stopAll(): Promise<void>;
  clearPendingAlarm(): Promise<void>;
  getPendingAlarm(): Promise<PendingLaunchAlarm>;
  getPendingLaunchAlarm(): Promise<PendingLaunchAlarm>;
  addListener(
    eventName: 'volumeButtonPressed',
    listenerFunc: (data: { keyCode: number }) => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'earphoneDisconnected',
    listenerFunc: () => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'alarmTriggered',
    listenerFunc: (data: PendingLaunchAlarm) => void
  ): Promise<PluginListenerHandle>;
}

const NativeWakeEngine = registerPlugin<WakeEnginePluginInterface>('WakeEngine');

/**
 * Web fallback implementation so the app can be previewed and tested in browser
 * while delegating directly to the native Android WakeEnginePlugin on device.
 */
class WebWakeEngineFallback implements WakeEnginePluginInterface {
  private webAudioCtx: AudioContext | null = null;
  private webGain: GainNode | null = null;
  private webOscs: OscillatorNode[] = [];
  private vibrateTimer: number | null = null;
  private volumeListeners = new Set<(data: { keyCode: number }) => void>();

  constructor() {
    if (typeof window !== 'undefined') {
      window.addEventListener('keydown', (e) => {
        if (e.key === 'AudioVolumeUp' || e.key === 'AudioVolumeDown') {
          e.preventDefault();
          this.volumeListeners.forEach((cb) => cb({ keyCode: e.key === 'AudioVolumeUp' ? 24 : 25 }));
        }
      });
    }
  }

  async checkPermissions(): Promise<PermissionStatus> {
    return { exactAlarm: true, overlay: true, fullScreenIntent: true, allGranted: true };
  }
  async requestPermissions(): Promise<void> {}
  async openAppSettings(): Promise<void> {}

  async scheduleAlarm(_options: ScheduleAlarmOptions): Promise<void> {}
  async cancelAlarm(_options: { id: string }): Promise<void> {}
  async setBrightness(_options: { level: number }): Promise<void> {}

  async startVibration(options: { intensity: 'alarm' | 'soft' }): Promise<void> {
    this.stopVibrationSync();
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      const pattern = options.intensity === 'alarm' ? [350, 450, 350, 650] : [140, 860];
      navigator.vibrate(pattern);
      this.vibrateTimer = window.setInterval(() => {
        navigator.vibrate(pattern);
      }, options.intensity === 'alarm' ? 1800 : 1200);
    }
  }

  private stopVibrationSync() {
    if (this.vibrateTimer !== null) {
      clearInterval(this.vibrateTimer);
      this.vibrateTimer = null;
    }
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate(0);
    }
  }

  async stopVibration(): Promise<void> {
    this.stopVibrationSync();
  }

  async startEarphoneAudio(): Promise<EarphoneAudioResult> {
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) {
        await this.startVibration({ intensity: 'alarm' });
        return { playing: false, fallbackToVibration: true };
      }
      this.stopAudioSync();
      const ctx = new AudioCtx();
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + 8);
      gain.connect(ctx.destination);

      // Warm ambient chord (C4, G4, D5)
      const freqs = [261.63, 392.0, 587.33];
      const oscs = freqs.map((f) => {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = f;
        osc.connect(gain);
        osc.start();
        return osc;
      });

      this.webAudioCtx = ctx;
      this.webGain = gain;
      this.webOscs = oscs;
      return { playing: true, fallbackToVibration: false, deviceType: 'WEB_PREVIEW' };
    } catch {
      await this.startVibration({ intensity: 'alarm' });
      return { playing: false, fallbackToVibration: true };
    }
  }

  private stopAudioSync() {
    this.webOscs.forEach((o) => {
      try {
        o.stop();
        o.disconnect();
      } catch {
        // ignore
      }
    });
    this.webOscs = [];
    if (this.webGain) {
      this.webGain.disconnect();
      this.webGain = null;
    }
    if (this.webAudioCtx) {
      this.webAudioCtx.close().catch(() => {});
      this.webAudioCtx = null;
    }
  }

  async stopEarphoneAudio(): Promise<void> {
    this.stopAudioSync();
  }

  async checkEarphoneConnected(): Promise<EarphoneStatus> {
    return { connected: false };
  }

  async startForegroundAlarm(_options: {
    alarmId: string;
    mode: AlarmMode;
    phase: 'sunrise' | 'active';
  }): Promise<void> {}

  async stopAlarm(): Promise<void> {
    this.stopVibrationSync();
    this.stopAudioSync();
  }

  async stopAll(): Promise<void> {
    this.stopVibrationSync();
    this.stopAudioSync();
  }

  async clearPendingAlarm(): Promise<void> {}

  async getPendingAlarm(): Promise<PendingLaunchAlarm> {
    return {};
  }

  async getPendingLaunchAlarm(): Promise<PendingLaunchAlarm> {
    return {};
  }

  async addListener(
    eventName: 'volumeButtonPressed' | 'earphoneDisconnected' | 'alarmTriggered',
    listenerFunc: (data: never) => void
  ): Promise<PluginListenerHandle> {
    if (eventName === 'volumeButtonPressed') {
      const fn = listenerFunc as unknown as (data: { keyCode: number }) => void;
      this.volumeListeners.add(fn);
      return {
        remove: async () => {
          this.volumeListeners.delete(fn);
        },
      };
    }
    return { remove: async () => {} };
  }
}

const webFallback = new WebWakeEngineFallback();

const nativeWithHapticsFallback: WakeEnginePluginInterface = {
  checkPermissions: () => NativeWakeEngine.checkPermissions(),
  requestPermissions: () => NativeWakeEngine.requestPermissions(),
  openAppSettings: () => NativeWakeEngine.openAppSettings(),
  scheduleAlarm: (options) => NativeWakeEngine.scheduleAlarm(options),
  cancelAlarm: (options) => NativeWakeEngine.cancelAlarm(options),
  setBrightness: (options) => NativeWakeEngine.setBrightness(options),
  async startVibration(options) {
    try {
      await NativeWakeEngine.startVibration(options);
    } catch {
      try {
        await Haptics.vibrate({ duration: 600 });
      } catch {
        // Ignore on devices without a vibration motor
      }
    }
  },
  async stopVibration() {
    try {
      await NativeWakeEngine.stopVibration();
    } catch {
      // Ignore if native vibrator is unavailable
    }
  },
  startEarphoneAudio: () => NativeWakeEngine.startEarphoneAudio(),
  stopEarphoneAudio: () => NativeWakeEngine.stopEarphoneAudio(),
  checkEarphoneConnected: () => NativeWakeEngine.checkEarphoneConnected(),
  startForegroundAlarm: (options) => NativeWakeEngine.startForegroundAlarm(options),
  stopAlarm: () => NativeWakeEngine.stopAlarm(),
  stopAll: () => NativeWakeEngine.stopAll(),
  clearPendingAlarm: () => NativeWakeEngine.clearPendingAlarm(),
  getPendingAlarm: () => NativeWakeEngine.getPendingAlarm(),
  getPendingLaunchAlarm: () => NativeWakeEngine.getPendingLaunchAlarm(),
  addListener: ((eventName: any, listenerFunc: any) =>
    NativeWakeEngine.addListener(eventName, listenerFunc)) as WakeEnginePluginInterface['addListener'],
};

export const WakeEngine: WakeEnginePluginInterface = Capacitor.isNativePlatform()
  ? nativeWithHapticsFallback
  : webFallback;
