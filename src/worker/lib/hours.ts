import type { BusinessHoursConfig } from '../types';

const WEEKDAY_MAP: Record<string, keyof BusinessHoursConfig['days']> = {
  Mon: 'mon',
  Tue: 'tue',
  Wed: 'wed',
  Thu: 'thu',
  Fri: 'fri',
  Sat: 'sat',
  Sun: 'sun',
};

export interface StoreOpenStatus {
  isOpen: boolean;
  reason: 'open' | 'manual_closed' | 'day_closed' | 'outside_hours';
  todayOpen?: string;
  todayClose?: string;
}

export function getStoreOpenStatus(
  businessHoursJson: string,
  timezone = 'America/Bogota',
): StoreOpenStatus {
  let config: BusinessHoursConfig;
  try {
    config = JSON.parse(businessHoursJson) as BusinessHoursConfig;
  } catch {
    return { isOpen: true, reason: 'open' };
  }

  if (config.isManuallyClosed) {
    return { isOpen: false, reason: 'manual_closed' };
  }

  try {
    const now = new Date();
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    const parts = formatter.formatToParts(now);
    const weekdayStr = parts.find((p) => p.type === 'weekday')?.value ?? 'Mon';
    const hourStr = parts.find((p) => p.type === 'hour')?.value ?? '12';
    const minuteStr = parts.find((p) => p.type === 'minute')?.value ?? '00';

    const dayKey = WEEKDAY_MAP[weekdayStr] ?? 'mon';
    const dayCfg = config.days?.[dayKey];
    if (!dayCfg || dayCfg.closed) {
      return { isOpen: false, reason: 'day_closed' };
    }

    const currentMinutes = Number(hourStr) * 60 + Number(minuteStr);
    const [openH, openM] = dayCfg.open.split(':').map(Number);
    const [closeH, closeM] = dayCfg.close.split(':').map(Number);
    const openMinutes = openH * 60 + openM;
    const closeMinutes = closeH * 60 + closeM;

    const isOpen =
      closeMinutes >= openMinutes
        ? currentMinutes >= openMinutes && currentMinutes <= closeMinutes
        : currentMinutes >= openMinutes || currentMinutes <= closeMinutes;

    return {
      isOpen,
      reason: isOpen ? 'open' : 'outside_hours',
      todayOpen: dayCfg.open,
      todayClose: dayCfg.close,
    };
  } catch {
    return { isOpen: true, reason: 'open' };
  }
}
