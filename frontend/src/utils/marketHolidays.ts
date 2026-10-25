// src/utils/marketHolidays.ts
import { MarketHolidayInfo } from '../types';

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function toIsoDate(year: number, month: number, day: number): string {
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

function addDaysUtc(year: number, month: number, day: number, deltaDays: number): { y: number; m: number; d: number; iso: string; dow: number } {
  const dt = new Date(Date.UTC(year, month - 1, day + deltaDays));
  const y = dt.getUTCFullYear();
  const m = dt.getUTCMonth() + 1;
  const d = dt.getUTCDate();
  const dow = dt.getUTCDay(); // 0=Sun..6=Sat
  return { y, m, d, iso: toIsoDate(y, m, d), dow };
}

function computeEasterSunday(year: number): { m: number; d: number } {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return { m: month, d: day };
}

function nthWeekdayOfMonthIso(year: number, month: number, targetDow: number, n: number): string {
  // targetDow: 0=Sun..6=Sat
  const firstDow = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  const offset = (targetDow - firstDow + 7) % 7;
  const day = 1 + offset + 7 * (n - 1);
  return toIsoDate(year, month, day);
}

function lastWeekdayOfMonthIso(year: number, month: number, targetDow: number): string {
  const lastDayDt = new Date(Date.UTC(year, month, 0));
  const lastDay = lastDayDt.getUTCDate();
  const lastDow = lastDayDt.getUTCDay();
  const offset = (lastDow - targetDow + 7) % 7;
  return toIsoDate(year, month, lastDay - offset);
}

function usObservedIso(year: number, month: number, day: number, allowPrevYearFriday = true): string | null {
  const dow = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  if (dow === 6) {
    // Saturday -> preceding Friday (except Jan 1 per NYSE Rule 7.2)
    if (!allowPrevYearFriday) return null;
    return addDaysUtc(year, month, day, -1).iso;
  }
  if (dow === 0) {
    // Sunday -> following Monday
    return addDaysUtc(year, month, day, 1).iso;
  }
  return toIsoDate(year, month, day);
}

function argMovableHolidayIso(year: number, month: number, day: number): string {
  const dow = new Date(Date.UTC(year, month - 1, day)).getUTCDay(); // 0=Sun..6=Sat
  if (dow === 2) return addDaysUtc(year, month, day, -1).iso; // Tue -> Mon
  if (dow === 3) return addDaysUtc(year, month, day, -2).iso; // Wed -> Mon
  if (dow === 4) return addDaysUtc(year, month, day, 4).iso;  // Thu -> next Mon
  if (dow === 5) return addDaysUtc(year, month, day, 3).iso;  // Fri -> next Mon
  return toIsoDate(year, month, day);
}

const ARG_TOURIST_BRIDGES: Record<string, string> = {
  '2025-05-02': 'Día no laborable con fines turísticos',
  '2025-08-15': 'Día no laborable con fines turísticos',
  '2025-11-21': 'Día no laborable con fines turísticos',
  '2026-03-23': 'Feriado con fines turísticos',
  '2026-07-10': 'Feriado con fines turísticos',
  '2026-12-07': 'Feriado con fines turísticos',
};

/**
 * Obtiene la fecha actual en huso horario de Argentina (America/Argentina/Buenos_Aires)
 * y evalúa el calendario bursátil oficial de BYMA (Argentina) y NYSE/Nasdaq (Wall Street).
 */
export function evaluateMarketHoliday(overrideIsoDate?: string): MarketHolidayInfo {
  let isoDate = overrideIsoDate || '';
  if (!isoDate) {
    try {
      const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'America/Argentina/Buenos_Aires',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).formatToParts(new Date());
      const y = parts.find((p) => p.type === 'year')?.value;
      const m = parts.find((p) => p.type === 'month')?.value;
      const d = parts.find((p) => p.type === 'day')?.value;
      if (y && m && d) {
        isoDate = `${y}-${m}-${d}`;
      }
    } catch {
      const now = new Date();
      isoDate = toIsoDate(now.getFullYear(), now.getMonth() + 1, now.getDate());
    }
  }

  const [yStr, mStr, dStr] = isoDate.split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  const day = Number(dStr);
  const dow = new Date(Date.UTC(year, month - 1, day)).getUTCDay();

  // Fines de semana no se notifican como feriado bursátil
  if (dow === 0 || dow === 6) {
    return {
      date: isoDate,
      is_arg_holiday: false,
      arg_name: null,
      is_us_holiday: false,
      us_name: null,
    };
  }

  const easter = computeEasterSunday(year);

  // 1. Calendario Oficial Wall Street (NYSE / Nasdaq)
  const usHolidays = new Map<string, string>();
  const nyd = usObservedIso(year, 1, 1, false);
  if (nyd) usHolidays.set(nyd, "New Year's Day");
  usHolidays.set(nthWeekdayOfMonthIso(year, 1, 1, 3), 'Martin Luther King, Jr. Day');
  usHolidays.set(nthWeekdayOfMonthIso(year, 2, 1, 3), "Presidents' Day");
  usHolidays.set(addDaysUtc(year, easter.m, easter.d, -2).iso, 'Good Friday');
  usHolidays.set(lastWeekdayOfMonthIso(year, 5, 1), 'Memorial Day');
  const juneteenth = usObservedIso(year, 6, 19);
  if (juneteenth) usHolidays.set(juneteenth, 'Juneteenth National Independence Day');
  const jul4 = usObservedIso(year, 7, 4);
  if (jul4) usHolidays.set(jul4, 'Independence Day');
  usHolidays.set(nthWeekdayOfMonthIso(year, 9, 1, 1), 'Labor Day');
  usHolidays.set(nthWeekdayOfMonthIso(year, 11, 4, 4), 'Thanksgiving Day');
  const xmas = usObservedIso(year, 12, 25);
  if (xmas) usHolidays.set(xmas, 'Christmas Day');

  // 2. Calendario Oficial Argentina (BYMA)
  const argHolidays = new Map<string, string>();
  argHolidays.set(toIsoDate(year, 1, 1), 'Año Nuevo');
  argHolidays.set(addDaysUtc(year, easter.m, easter.d, -48).iso, 'Lunes de Carnaval');
  argHolidays.set(addDaysUtc(year, easter.m, easter.d, -47).iso, 'Martes de Carnaval');
  argHolidays.set(toIsoDate(year, 3, 24), 'Día Nacional de la Memoria por la Verdad y la Justicia');
  argHolidays.set(toIsoDate(year, 4, 2), 'Día del Veterano y de los Caídos en la Guerra de Malvinas');
  argHolidays.set(addDaysUtc(year, easter.m, easter.d, -3).iso, 'Jueves Santo');
  argHolidays.set(addDaysUtc(year, easter.m, easter.d, -2).iso, 'Viernes Santo');
  argHolidays.set(toIsoDate(year, 5, 1), 'Día del Trabajador');
  argHolidays.set(toIsoDate(year, 5, 25), 'Día de la Revolución de Mayo');
  argHolidays.set(argMovableHolidayIso(year, 6, 17), 'Paso a la Inmortalidad del Gral. Martín Miguel de Güemes');
  argHolidays.set(toIsoDate(year, 6, 20), 'Paso a la Inmortalidad del Gral. Manuel Belgrano');
  argHolidays.set(toIsoDate(year, 7, 9), 'Día de la Independencia');
  argHolidays.set(argMovableHolidayIso(year, 8, 17), 'Paso a la Inmortalidad del Gral. José de San Martín');
  argHolidays.set(argMovableHolidayIso(year, 10, 12), 'Día del Respeto a la Diversidad Cultural');
  argHolidays.set(toIsoDate(year, 11, 6), 'Día del Bancario');
  argHolidays.set(argMovableHolidayIso(year, 11, 20), 'Día de la Soberanía Nacional');
  argHolidays.set(toIsoDate(year, 12, 8), 'Inmaculada Concepción de María');
  argHolidays.set(toIsoDate(year, 12, 25), 'Navidad');
  if (ARG_TOURIST_BRIDGES[isoDate]) {
    argHolidays.set(isoDate, ARG_TOURIST_BRIDGES[isoDate]);
  }

  const argName = argHolidays.get(isoDate) || null;
  const usName = usHolidays.get(isoDate) || null;

  return {
    date: isoDate,
    is_arg_holiday: Boolean(argName),
    arg_name: argName,
    is_us_holiday: Boolean(usName),
    us_name: usName,
  };
}
