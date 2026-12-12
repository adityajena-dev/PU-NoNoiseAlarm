export type AlarmMode = 'silent' | 'earphone';

export interface Alarm {
  id: string;
  hour: number;
  minute: number;
  enabled: boolean;
  mode: AlarmMode;
  /** Only applies to 'earphone' mode; 'silent' mode always runs the 10-min sunrise phase. */
  sunriseEnabled: boolean;
  label: string;
}

export type ActivePhase =
  | 'idle'
  | 'sunrise'       // T-10m -> T-0: #78350F -> #FFFFFF at 100% brightness
  | 'ringing'       // T-0+: vibration and/or earphone audio, awaiting Dim & Acknowledge
  | 'challenge'     // Dimmed (35%), dark slate, vibration running, 10s focus mini-game
  | 'mindset'       // Vibration softened, 3-step morning intention & 5s hold
  | 'completed';    // All vibration/audio stopped, brightness restored, calm confirmation

export type EnergyState = 'Calm' | 'Groggy' | 'Focused' | 'Restless';

export interface MorningCheckIn {
  energy: EnergyState | null;
  dailyWin: string;
  completedAt: number | null;
}
