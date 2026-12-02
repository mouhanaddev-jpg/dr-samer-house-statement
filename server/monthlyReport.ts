import fs from 'node:fs/promises';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from '../src/lib/supabase.ts';
import { computeBalancesFromStore, readLedgerStore } from './ledgerStore.ts';

export const DEFAULT_REPORT_PHONE_DISPLAY = '00962797977604';
export const DEFAULT_REPORT_SCHEDULE_DAY = 2; // Starts from today (2nd of every month)
export const DEFAULT_REPORT_SCHEDULE_HOUR = 18; // 06:00 PM Asia/Amman
export const REPORT_TIMEZONE = 'Asia/Amman';

const STATE_FILE_PATH = path.resolve(process.cwd(), '.monthly-report-state.json');

export interface MonthlyScheduleConfig {
  enabled: boolean;
  phoneDisplay: string;
  dayOfMonth: number;
  hour: number;
  minute: number;
  debtAlertThreshold: number;
}

export interface MonthlyReportSnapshot {
  monthKey: string;
  generatedAtIso: string;
  generatedAtAmman: string;
  trigger: 'auto_schedule' | 'manual';
  phoneDisplay: string;
  phoneWhatsApp: string;
  dispatchStatus: 'sent_via_api' | 'ready_for_whatsapp' | 'api_error';
  dispatchDetail: string;
  totalParties: number;
  totalInvoices: number;
  totalPaid: number;
  totalRemainingDebt: number;
  totalExpenses: number;
  expenseCount: number;
  alertCount: number;
  summaryText: string;
}

export interface MonthlyReportPersistedState {
  schedule: MonthlyScheduleConfig;
  lastAutoRunMonth: string | null;
  latestReport: MonthlyReportSnapshot | null;
}

type AnyRow = Record<string, unknown>;

export function normalizePhoneToWa(phone: string): string {
  const digits = phone.replace(/[^\d+]/g, '');
  if (!digits) return '962797977604';
  if (digits.startsWith('+')) return digits.slice(1);
  if (digits.startsWith('00')) return digits.slice(2);
  if (digits.startsWith('07') && digits.length === 10) return `962${digits.slice(1)}`;
  return digits.replace(/\D/g, '') || '962797977604';
}

export function getAmmanParts(date: Date = new Date()): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  monthKey: string;
  dateStr: string;
  dateTimeDisplay: string;
} {
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: REPORT_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const parts = formatter.formatToParts(date);
  const map: Record<string, string> = {};
  for (const part of parts) {
    map[part.type] = part.value;
  }
  const year = Number(map.year);
  const month = Number(map.month);
  const day = Number(map.day);
  const hour = Number(map.hour === '24' ? '0' : map.hour);
  const minute = Number(map.minute);

  const monthStr = String(month).padStart(2, '0');
  const dayStr = String(day).padStart(2, '0');
  const hourStr = String(hour).padStart(2, '0');
  const minStr = String(minute).padStart(2, '0');

  return {
    year,
    month,
    day,
    hour,
    minute,
    monthKey: `${year}-${monthStr}`,
    dateStr: `${year}-${monthStr}-${dayStr}`,
    dateTimeDisplay: `${year}-${monthStr}-${dayStr} ${hourStr}:${minStr}`,
  };
}

function getDefaultState(): MonthlyReportPersistedState {
  const phoneEnv = process.env.MONTHLY_REPORT_PHONE?.trim() || DEFAULT_REPORT_PHONE_DISPLAY;
  return {
    schedule: {
      enabled: true,
      phoneDisplay: phoneEnv,
      dayOfMonth: DEFAULT_REPORT_SCHEDULE_DAY,
      hour: DEFAULT_REPORT_SCHEDULE_HOUR,
      minute: 0,
      debtAlertThreshold: 5000,
    },
    lastAutoRunMonth: null,
    latestReport: null,
  };
}

export async function readMonthlyState(): Promise<MonthlyReportPersistedState> {
  const defaults = getDefaultState();
  try {
    const raw = await fs.readFile(STATE_FILE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<MonthlyReportPersistedState>;
    return {
      schedule: {
        ...defaults.schedule,
        ...(parsed.schedule || {}),
      },
      lastAutoRunMonth: parsed.lastAutoRunMonth ?? null,
      latestReport: parsed.latestReport ?? null,
    };
  } catch {
    return defaults;
  }
}

async function writeMonthlyState(state: MonthlyReportPersistedState): Promise<void> {
  await fs.writeFile(STATE_FILE_PATH, JSON.stringify(state, null, 2), 'utf8');
}

function pickString(row: AnyRow, keys: string[], fallback = ''): string {
  for (const k of keys) {
    const v = row[k];
    if (typeof v === 'string' && v.trim() !== '') return v;
    if (typeof v === 'number') return String(v);
  }
  return fallback;
}

function pickNumber(row: AnyRow, keys: string[], fallback = 0): number {
  for (const k of keys) {
    const v = row[k];
    if (typeof v === 'number' && Number.isFinite(v)) return v;
    if (typeof v === 'string' && v.trim() !== '') {
      const n = Number(v);
      if (Number.isFinite(n)) return n;
    }
  }
  return fallback;
}

function formatJOD(val: number): string {
  const num = Number.isFinite(val) ? val : 0;
  return num.toLocaleString('en-US', {
    minimumFractionDigits: 3,
    maximumFractionDigits: 3,
  });
}

function parseIsoDayMs(isoDate: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate.trim());
  if (!match) return null;
  return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

export function isExternalDispatchConfigured(): {
  configured: boolean;
  provider: 'webhook' | 'whatsapp_cloud' | 'none';
} {
  if (process.env.WHATSAPP_WEBHOOK_URL?.trim()) {
    return { configured: true, provider: 'webhook' };
  }
  if (process.env.WHATSAPP_CLOUD_TOKEN?.trim() && process.env.WHATSAPP_PHONE_NUMBER_ID?.trim()) {
    return { configured: true, provider: 'whatsapp_cloud' };
  }
  return { configured: false, provider: 'none' };
}

export function getNextRunDisplay(schedule: MonthlyScheduleConfig, now: Date = new Date()): string {
  const amman = getAmmanParts(now);
  let targetYear = amman.year;
  let targetMonth = amman.month;

  const passedThisMonth =
    amman.day > schedule.dayOfMonth ||
    (amman.day === schedule.dayOfMonth &&
      (amman.hour > schedule.hour ||
        (amman.hour === schedule.hour && amman.minute >= schedule.minute)));

  if (passedThisMonth) {
    targetMonth += 1;
    if (targetMonth > 12) {
      targetMonth = 1;
      targetYear += 1;
    }
  }

  const mStr = String(targetMonth).padStart(2, '0');
  const dStr = String(schedule.dayOfMonth).padStart(2, '0');
  const h12 = schedule.hour % 12 || 12;
  const suffix = schedule.hour >= 12 ? 'مساءً' : 'صباحاً';
  const minStr = String(schedule.minute).padStart(2, '0');
  return `${targetYear}-${mStr}-${dStr} · الساعة ${String(h12).padStart(2, '0')}:${minStr} ${suffix} (توقيت عمّان)`;
}

async function dispatchToExternalWhatsApp(
  phoneWhatsApp: string,
  phoneDisplay: string,
  text: string,
  snapshotMeta: Omit<MonthlyReportSnapshot, 'dispatchStatus' | 'dispatchDetail'>
): Promise<{ status: MonthlyReportSnapshot['dispatchStatus']; detail: string }> {
  const webhookUrl = process.env.WHATSAPP_WEBHOOK_URL?.trim();
  if (webhookUrl) {
    try {
      const resp = await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: phoneWhatsApp,
          phoneDisplay,
          message: text,
          report: snapshotMeta,
        }),
      });
      if (!resp.ok) {
        return {
          status: 'api_error',
          detail: `فشل الإرسال عبر Webhook (رمز ${resp.status}).`,
        };
      }
      return {
        status: 'sent_via_api',
        detail: `تم إرسال الملخص تلقائياً عبر Webhook إلى ${phoneDisplay}.`,
      };
    } catch (err) {
      return {
        status: 'api_error',
        detail: err instanceof Error ? err.message : 'تعذر الاتصال بخدمة Webhook.',
      };
    }
  }

  const cloudToken = process.env.WHATSAPP_CLOUD_TOKEN?.trim();
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
  if (cloudToken && phoneNumberId) {
    try {
      const resp = await fetch(
        `https://graph.facebook.com/v21.0/${encodeURIComponent(phoneNumberId)}/messages`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${cloudToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            messaging_product: 'whatsapp',
            to: phoneWhatsApp,
            type: 'text',
            text: { body: text },
          }),
        }
      );
      if (!resp.ok) {
        return {
          status: 'api_error',
          detail: `فشل الإرسال عبر WhatsApp Cloud API (رمز ${resp.status}).`,
        };
      }
      return {
        status: 'sent_via_api',
        detail: `تم إرسال الملخص تلقائياً عبر WhatsApp Cloud API إلى ${phoneDisplay}.`,
      };
    } catch (err) {
      return {
        status: 'api_error',
        detail: err instanceof Error ? err.message : 'تعذر الاتصال بـ WhatsApp Cloud API.',
      };
    }
  }

  return {
    status: 'ready_for_whatsapp',
    detail: `الملخص الشهري الكامل جاهز للإرسال بضغطة زر إلى واتساب ${phoneDisplay}.`,
  };
}

export async function generateMonthlyDebtReport(
  trigger: 'auto_schedule' | 'manual',
  overrideThreshold?: number
): Promise<MonthlyReportSnapshot> {
  const state = await readMonthlyState();
  const schedule = state.schedule;
  const threshold =
    typeof overrideThreshold === 'number' && Number.isFinite(overrideThreshold)
      ? overrideThreshold
      : schedule.debtAlertThreshold;

  const amman = getAmmanParts(new Date());
  const todayMs = parseIsoDayMs(amman.dateStr) || Date.now();

  const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

  const [balancesRes, partiesRes, paymentsRes, expensesRes] = await Promise.all([
    supabase.from('party_balances').select('*').order('balance', { ascending: false }),
    supabase.from('parties').select('*'),
    supabase.from('payments').select('*').range(0, 4999),
    supabase.from('expenses').select('amount').range(0, 4999),
  ]);

  if (balancesRes.error) {
    throw new Error(`تعذر قراءة أرصدة الديون من Supabase: ${balancesRes.error.message}`);
  }

  const partyById = new Map<string, { id: string; name: string; phone: string }>();
  for (const raw of partiesRes.data || []) {
    const row = raw as AnyRow;
    const id = String(row.id ?? row.party_id ?? '');
    if (id) {
      partyById.set(id, {
        id,
        name: pickString(row, ['name', 'party_name']),
        phone: pickString(row, ['phone', 'mobile', 'phone_number']),
      });
    }
  }

  const lastPaymentMap = new Map<string, string>();
  for (const raw of paymentsRes.data || []) {
    const row = raw as AnyRow;
    const partyId = String(row.party_id ?? '');
    const payDate = pickString(row, ['date', 'payment_date', 'created_at']).slice(0, 10);
    if (!partyId || !parseIsoDayMs(payDate)) continue;
    const prev = lastPaymentMap.get(partyId);
    if (!prev || payDate > prev) {
      lastPaymentMap.set(partyId, payDate);
    }
  }

  const debtors = (balancesRes.data || []).map((raw) => {
    const row = raw as AnyRow;
    const partyId = String(row.party_id ?? row.id ?? '');
    const partyInfo = partyById.get(partyId);
    const totalInvoices = pickNumber(row, [
      'total_invoices',
      'total_invoiced',
      'invoices_total',
      'total_debt',
      'invoiced',
    ]);
    const totalPaid = pickNumber(row, ['total_paid', 'payments_total', 'paid_total', 'paid']);
    const balance = pickNumber(
      row,
      ['balance', 'remaining', 'remaining_balance'],
      totalInvoices - totalPaid
    );

    const lastPayDate = lastPaymentMap.get(partyId) || null;
    const lastPayMs = lastPayDate ? parseIsoDayMs(lastPayDate) : null;
    const daysSinceLastPay =
      lastPayMs !== null ? Math.max(0, Math.floor((todayMs - lastPayMs) / 86_400_000)) : null;

    const hasDebt = balance > 0.0005;
    const exceedsLimit = threshold > 0 && balance > threshold;
    const overdue30 = hasDebt && (daysSinceLastPay === null || daysSinceLastPay > 30);

    return {
      partyId,
      name: pickString(row, ['name', 'party_name'], partyInfo?.name || 'طرف غير مسمى'),
      totalInvoices,
      totalPaid,
      balance,
      lastPayDate,
      daysSinceLastPay,
      hasAlert: exceedsLimit || overdue30,
      exceedsLimit,
      overdue30,
    };
  });

  // Add parties without rows in party_balances view
  for (const p of partyById.values()) {
    if (!debtors.some((d) => d.partyId === p.id)) {
      debtors.push({
        partyId: p.id,
        name: p.name,
        totalInvoices: 0,
        totalPaid: 0,
        balance: 0,
        lastPayDate: lastPaymentMap.get(p.id) || null,
        daysSinceLastPay: null,
        hasAlert: false,
        exceedsLimit: false,
        overdue30: false,
      });
    }
  }

  // Fallback to server-persisted image-based ledger when Supabase parties/balances are empty
  if (debtors.length === 0) {
    const store = await readLedgerStore();
    const storeBalances = computeBalancesFromStore(store);
    const storeLastPay = new Map<string, string>();
    for (const pay of store.payments) {
      const payDate = (pay.date || '').slice(0, 10);
      if (!pay.partyId || !parseIsoDayMs(payDate)) continue;
      const prev = storeLastPay.get(pay.partyId);
      if (!prev || payDate > prev) {
        storeLastPay.set(pay.partyId, payDate);
      }
    }

    for (const sb of storeBalances) {
      const lastPayDate = storeLastPay.get(sb.partyId) || null;
      const lastPayMs = lastPayDate ? parseIsoDayMs(lastPayDate) : null;
      const daysSinceLastPay =
        lastPayMs !== null ? Math.max(0, Math.floor((todayMs - lastPayMs) / 86_400_000)) : null;
      const hasDebt = sb.balance > 0.0005;
      const exceedsLimit = threshold > 0 && sb.balance > threshold;
      const overdue30 = hasDebt && (daysSinceLastPay === null || daysSinceLastPay > 30);

      debtors.push({
        partyId: sb.partyId,
        name: sb.name,
        totalInvoices: sb.totalInvoices,
        totalPaid: sb.totalPaid,
        balance: sb.balance,
        lastPayDate,
        daysSinceLastPay,
        hasAlert: exceedsLimit || overdue30,
        exceedsLimit,
        overdue30,
      });
    }
  }

  debtors.sort((a, b) => b.balance - a.balance);

  const totalInvoices = debtors.reduce((s, d) => s + d.totalInvoices, 0);
  const totalPaid = debtors.reduce((s, d) => s + d.totalPaid, 0);
  const totalRemainingDebt = debtors.reduce((s, d) => s + d.balance, 0);
  const alertCount = debtors.filter((d) => d.hasAlert).length;

  const expenseRows = (expensesRes.data || []) as AnyRow[];
  const totalExpenses = expenseRows.reduce((s, r) => s + pickNumber(r, ['amount', 'cost', 'total']), 0);

  const activeDebtors = debtors.filter((d) => d.balance > 0.0005);
  const settledParties = debtors.filter((d) => d.balance <= 0.0005);

  const lines: string[] = [
    `*📊 الملخص الشهري الكامل للديون والذمم*`,
    `المشروع: بناء منزل الدكتور سامر محمود عبدالله المناصرة`,
    `التاريخ والوقت: ${amman.dateTimeDisplay} (توقيت عمّان)`,
    `━━━━━━━━━━━━━━━━━━`,
    `🔴 *إجمالي الدين المتبقي:* ${formatJOD(totalRemainingDebt)} دينار`,
    `📄 *إجمالي الفواتير (أصل الديون):* ${formatJOD(totalInvoices)} دينار`,
    `✅ *إجمالي المسدد:* ${formatJOD(totalPaid)} دينار`,
    `🧾 *إجمالي المصاريف (${expenseRows.length} عملية):* ${formatJOD(totalExpenses)} دينار`,
    `⚠️ *حالات التنبيه (+30 يوم بلا سداد أو تجاوز ${formatJOD(threshold)} د):* ${alertCount}`,
    `━━━━━━━━━━━━━━━━━━`,
    `*كشف الديون التفصيلي (من الأعلى ديناً):*`,
  ];

  if (debtors.length === 0) {
    lines.push('لا توجد أطراف مسجلة حالياً.');
  } else {
    activeDebtors.forEach((d, idx) => {
      const alertTag = d.hasAlert
        ? ` ⚠️ [${d.exceedsLimit ? 'تجاوز الحد' : ''}${
            d.exceedsLimit && d.overdue30 ? ' + ' : ''
          }${
            d.overdue30
              ? d.daysSinceLastPay !== null
                ? `بلا سداد ${d.daysSinceLastPay} يوم`
                : 'لا يوجد سداد'
              : ''
          }]`
        : '';
      lines.push(
        `${idx + 1}. *${d.name}*${alertTag}\n   • المتبقي: *${formatJOD(d.balance)} د* | الفواتير: ${formatJOD(
          d.totalInvoices
        )} د | المسدد: ${formatJOD(d.totalPaid)} د | آخر سداد: ${d.lastPayDate || 'لا يوجد'}`
      );
    });

    if (settledParties.length > 0) {
      lines.push('');
      lines.push(`✅ *الأطراف المسددة بالكامل (${settledParties.length}):* ${settledParties.map((s) => s.name).join('، ')}`);
    }
  }

  lines.push(`━━━━━━━━━━━━━━━━━━`);
  lines.push(`مهند القيسي | محلل نظم وبيانات`);

  const summaryText = lines.join('\n');
  const phoneDisplay = schedule.phoneDisplay || DEFAULT_REPORT_PHONE_DISPLAY;
  const phoneWhatsApp = normalizePhoneToWa(phoneDisplay);

  const snapshotBase = {
    monthKey: amman.monthKey,
    generatedAtIso: new Date().toISOString(),
    generatedAtAmman: amman.dateTimeDisplay,
    trigger,
    phoneDisplay,
    phoneWhatsApp,
    totalParties: debtors.length,
    totalInvoices,
    totalPaid,
    totalRemainingDebt,
    totalExpenses,
    expenseCount: expenseRows.length,
    alertCount,
    summaryText,
  };

  const dispatchResult = await dispatchToExternalWhatsApp(
    phoneWhatsApp,
    phoneDisplay,
    summaryText,
    snapshotBase
  );

  const snapshot: MonthlyReportSnapshot = {
    ...snapshotBase,
    dispatchStatus: dispatchResult.status,
    dispatchDetail: dispatchResult.detail,
  };

  const nextState: MonthlyReportPersistedState = {
    ...state,
    lastAutoRunMonth: trigger === 'auto_schedule' ? amman.monthKey : state.lastAutoRunMonth,
    latestReport: snapshot,
  };
  await writeMonthlyState(nextState);

  return snapshot;
}

export async function updateMonthlySchedule(
  partial: Partial<MonthlyScheduleConfig>
): Promise<MonthlyReportPersistedState> {
  const current = await readMonthlyState();
  const nextSchedule: MonthlyScheduleConfig = {
    enabled: typeof partial.enabled === 'boolean' ? partial.enabled : current.schedule.enabled,
    phoneDisplay:
      typeof partial.phoneDisplay === 'string' && partial.phoneDisplay.trim()
        ? partial.phoneDisplay.trim()
        : current.schedule.phoneDisplay,
    dayOfMonth:
      typeof partial.dayOfMonth === 'number' && partial.dayOfMonth >= 1 && partial.dayOfMonth <= 28
        ? Math.floor(partial.dayOfMonth)
        : current.schedule.dayOfMonth,
    hour:
      typeof partial.hour === 'number' && partial.hour >= 0 && partial.hour <= 23
        ? Math.floor(partial.hour)
        : current.schedule.hour,
    minute:
      typeof partial.minute === 'number' && partial.minute >= 0 && partial.minute <= 59
        ? Math.floor(partial.minute)
        : current.schedule.minute,
    debtAlertThreshold:
      typeof partial.debtAlertThreshold === 'number' && partial.debtAlertThreshold >= 0
        ? partial.debtAlertThreshold
        : current.schedule.debtAlertThreshold,
  };

  const nextState: MonthlyReportPersistedState = {
    ...current,
    schedule: nextSchedule,
  };
  await writeMonthlyState(nextState);
  return nextState;
}

export function startMonthlyReportScheduler(): NodeJS.Timeout {
  let running = false;

  const tick = async () => {
    if (running) return;
    running = true;
    try {
      const state = await readMonthlyState();
      if (!state.schedule.enabled) return;

      const amman = getAmmanParts(new Date());
      const dueNow =
        amman.day === state.schedule.dayOfMonth &&
        (amman.hour > state.schedule.hour ||
          (amman.hour === state.schedule.hour && amman.minute >= state.schedule.minute));

      if (dueNow && state.lastAutoRunMonth !== amman.monthKey) {
        console.log(
          `[MonthlyReport] Generating scheduled monthly debt report for ${amman.monthKey} (${amman.dateTimeDisplay} Asia/Amman)...`
        );
        await generateMonthlyDebtReport('auto_schedule');
      }
    } catch (err) {
      console.error('[MonthlyReport] Scheduler error:', err);
    } finally {
      running = false;
    }
  };

  // Run initial check shortly after boot, then check every 60s
  setTimeout(() => {
    void tick();
  }, 3000);

  return setInterval(() => {
    void tick();
  }, 60 * 1000);
}
