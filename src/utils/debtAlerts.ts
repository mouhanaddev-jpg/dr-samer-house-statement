import { formatJOD, PartyBalanceRecord, PaymentRecord } from '../types/ledger';

export const DEFAULT_DEBT_ALERT_THRESHOLD = 5000;
export const DEBT_THRESHOLD_STORAGE_KEY = 'manasra_debt_alert_threshold';

export interface PartyAlertInfo {
  hasAlert: boolean;
  exceedsDebtThreshold: boolean;
  overdueNoPayment30Days: boolean;
  daysSinceLastPayment: number | null;
  lastPaymentDate: string | null;
  badgeText: string;
}

export function getAmmanDateString(date: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Amman',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

function parseIsoDayMs(isoDate: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!year || month < 1 || month > 12 || day < 1 || day > 31) return null;
  return Date.UTC(year, month - 1, day);
}

export function buildLastPaymentMap(payments: PaymentRecord[]): Record<string, string> {
  const map: Record<string, string> = {};
  for (const pay of payments) {
    if (!pay.partyId || !pay.date) continue;
    const cleanDate = pay.date.slice(0, 10);
    if (!parseIsoDayMs(cleanDate)) continue;
    const prev = map[pay.partyId];
    if (!prev || cleanDate > prev) {
      map[pay.partyId] = cleanDate;
    }
  }
  return map;
}

export function getPartyAlertInfo(
  party: PartyBalanceRecord,
  lastPaymentDate: string | null | undefined,
  debtThreshold: number,
  todayStr: string = getAmmanDateString()
): PartyAlertInfo {
  const hasDebt = party.balance > 0.0005;
  const exceedsDebtThreshold = debtThreshold > 0 && party.balance > debtThreshold;

  const todayMs = parseIsoDayMs(todayStr);
  const lastMs = lastPaymentDate ? parseIsoDayMs(lastPaymentDate) : null;
  const daysSinceLastPayment =
    todayMs !== null && lastMs !== null ? Math.max(0, Math.floor((todayMs - lastMs) / 86_400_000)) : null;

  const overdueNoPayment30Days =
    hasDebt && (daysSinceLastPayment === null || daysSinceLastPayment > 30);

  const hasAlert = exceedsDebtThreshold || overdueNoPayment30Days;

  let badgeText = '';
  if (exceedsDebtThreshold && overdueNoPayment30Days) {
    badgeText =
      daysSinceLastPayment !== null
        ? `تجاوز الحد · بلا سداد (${daysSinceLastPayment} ي)`
        : 'تجاوز الحد · لم يسدد منذ +30 يوماً';
  } else if (exceedsDebtThreshold) {
    badgeText = `تجاوز ${formatJOD(debtThreshold)} د`;
  } else if (overdueNoPayment30Days) {
    badgeText =
      daysSinceLastPayment !== null
        ? `بلا سداد (${daysSinceLastPayment} يوماً)`
        : 'بلا سداد منذ +30 يوماً';
  }

  return {
    hasAlert,
    exceedsDebtThreshold,
    overdueNoPayment30Days,
    daysSinceLastPayment,
    lastPaymentDate: lastPaymentDate || null,
    badgeText,
  };
}
