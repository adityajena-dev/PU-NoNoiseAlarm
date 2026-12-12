import type { Alarm, MorningCheckIn } from '../types/alarm';

const ALARMS_KEY = 'stillwake.alarms.v1';
const CHECKIN_KEY = 'stillwake.last_checkin.v1';

export function getNextTriggerMs(hour: number, minute: number, nowMs = Date.now()): number {
  const now = new Date(nowMs);
  const target = new Date(now);
  target.setHours(hour, minute, 0, 0);
  if (target.getTime() <= nowMs) {
    target.setDate(target.getDate() + 1);
  }
  return target.getTime();
}

export function formatTime24(hour: number, minute: number): string {
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

export function formatTime12(hour: number, minute: number): { time: string; period: 'AM' | 'PM' } {
  const period = hour >= 12 ? 'PM' : 'AM';
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return {
    time: `${String(h12).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
    period,
  };
}

export function formatCountdown(targetMs: number, nowMs = Date.now()): string {
  const diff = Math.max(0, targetMs - nowMs);
  const totalMinutes = Math.floor(diff / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (hours > 0) {
    return `in ${hours}h ${mins}m`;
  }
  if (mins > 0) {
    return `in ${mins}m`;
  }
  return 'in <1m';
}

/**
 * Smoothly interpolates from deep warm amber (#78350F) at progress=0
 * through warm sunrise amber (#F59E0B) at progress=0.45
 * to bright daylight white (#FFFFFF) at progress=1.
 */
export function interpolateSunriseColor(progress: number): string {
  const p = Math.max(0, Math.min(1, progress));
  // #78350F -> (120, 53, 15)
  // #F59E0B -> (245, 158, 11)
  // #FFFFFF -> (255, 255, 255)
  let r: number;
  let g: number;
  let b: number;

  if (p < 0.45) {
    const t = p / 0.45;
    r = Math.round(120 + (245 - 120) * t);
    g = Math.round(53 + (158 - 53) * t);
    b = Math.round(15 + (11 - 15) * t);
  } else {
    const t = (p - 0.45) / 0.55;
    r = Math.round(245 + (255 - 245) * t);
    g = Math.round(158 + (255 - 158) * t);
    b = Math.round(11 + (255 - 11) * t);
  }

  return `rgb(${r}, ${g}, ${b})`;
}

export function loadAlarms(): Alarm[] {
  try {
    const raw = localStorage.getItem(ALARMS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveAlarms(alarms: Alarm[]): void {
  try {
    localStorage.setItem(ALARMS_KEY, JSON.stringify(alarms));
  } catch {
    // ignore storage quota errors
  }
}

export function loadLastCheckIn(): MorningCheckIn | null {
  try {
    const raw = localStorage.getItem(CHECKIN_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as MorningCheckIn;
  } catch {
    return null;
  }
}

export function saveLastCheckIn(checkIn: MorningCheckIn): void {
  try {
    localStorage.setItem(CHECKIN_KEY, JSON.stringify(checkIn));
  } catch {
    // ignore
  }
}
