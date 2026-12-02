import React, { useEffect, useState } from 'react';
import { formatJOD } from '../types/ledger';
import {
  X,
  MessageCircle,
  Copy,
  Check,
  RefreshCw,
  CalendarClock,
  FileSpreadsheet,
  Loader2,
  Settings2,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';

export interface MonthlyScheduleDto {
  enabled: boolean;
  phoneDisplay: string;
  dayOfMonth: number;
  hour: number;
  minute: number;
  debtAlertThreshold: number;
}

export interface MonthlySnapshotDto {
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

export interface MonthlyStatusResponse {
  schedule: MonthlyScheduleDto;
  lastAutoRunMonth: string | null;
  latestReport: MonthlySnapshotDto | null;
  nextRunDisplay: string;
  externalDispatch: {
    configured: boolean;
    provider: 'webhook' | 'whatsapp_cloud' | 'none';
  };
}

interface MonthlyReportModalProps {
  open: boolean;
  onClose: () => void;
  debtThreshold: number;
  statusData: MonthlyStatusResponse | null;
  onStatusUpdated: (next: MonthlyStatusResponse) => void;
  onExportExcel: () => Promise<void>;
  onMarkWhatsAppSent: (monthKey: string) => void;
  onRequestAuthWithToken: (action: (token: string) => void | Promise<void>) => void;
}

export const MonthlyReportModal: React.FC<MonthlyReportModalProps> = ({
  open,
  onClose,
  debtThreshold,
  statusData,
  onStatusUpdated,
  onExportExcel,
  onMarkWhatsAppSent,
  onRequestAuthWithToken,
}) => {
  const [generating, setGenerating] = useState(false);
  const [copied, setCopied] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [showSettings, setShowSettings] = useState(false);
  const [phoneInput, setPhoneInput] = useState('00962797977604');
  const [dayInput, setDayInput] = useState(2);
  const [hourInput, setHourInput] = useState(18);
  const [enabledInput, setEnabledInput] = useState(true);
  const [savingSettings, setSavingSettings] = useState(false);

  useEffect(() => {
    if (statusData?.schedule) {
      setPhoneInput(statusData.schedule.phoneDisplay);
      setDayInput(statusData.schedule.dayOfMonth);
      setHourInput(statusData.schedule.hour);
      setEnabledInput(statusData.schedule.enabled);
    }
  }, [statusData]);

  const handleGenerateNow = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setGenerating(true);
    try {
      const res = await fetch('/api/monthly-report/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ threshold: debtThreshold }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'تعذر توليد الملخص الشهري.');
      }
      const nextStatus: MonthlyStatusResponse = {
        schedule: statusData?.schedule || {
          enabled: enabledInput,
          phoneDisplay: phoneInput,
          dayOfMonth: dayInput,
          hour: hourInput,
          minute: 0,
          debtAlertThreshold: debtThreshold,
        },
        lastAutoRunMonth: statusData?.lastAutoRunMonth ?? null,
        latestReport: data.snapshot,
        nextRunDisplay: data.nextRunDisplay,
        externalDispatch: data.externalDispatch,
      };
      onStatusUpdated(nextStatus);
      setSuccessMsg(data.snapshot.dispatchDetail);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر توليد الملخص الشهري.');
    } finally {
      setGenerating(false);
    }
  };

  useEffect(() => {
    if (open && !statusData?.latestReport && !generating) {
      void handleGenerateNow();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;

  const report = statusData?.latestReport || null;
  const schedule = statusData?.schedule;
  const targetPhoneDisplay = report?.phoneDisplay || schedule?.phoneDisplay || '00962797977604';
  const targetWaNumber =
    report?.phoneWhatsApp || targetPhoneDisplay.replace(/^00/, '').replace(/\D/g, '') || '962797977604';

  const handleCopy = async () => {
    if (!report?.summaryText) return;
    await navigator.clipboard.writeText(report.summaryText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handleOpenWhatsApp = () => {
    if (!report?.summaryText) return;
    const encoded = encodeURIComponent(report.summaryText);
    const waHref = `https://wa.me/${targetWaNumber}?text=${encoded}`;
    const anchor = document.createElement('a');
    anchor.href = waHref;
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    onMarkWhatsAppSent(report.monthKey);
  };

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    onRequestAuthWithToken(async (token: string) => {
      setSavingSettings(true);
      try {
        const res = await fetch('/api/monthly-report/settings', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            enabled: enabledInput,
            phoneDisplay: phoneInput.trim() || '00962797977604',
            dayOfMonth: Number(dayInput),
            hour: Number(hourInput),
            minute: 0,
            debtAlertThreshold: debtThreshold,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data?.error || 'تعذر حفظ الإعدادات.');
        }
        onStatusUpdated({
          schedule: data.schedule,
          lastAutoRunMonth: statusData?.lastAutoRunMonth ?? null,
          latestReport: statusData?.latestReport ?? null,
          nextRunDisplay: data.nextRunDisplay,
          externalDispatch: statusData?.externalDispatch || { configured: false, provider: 'none' },
        });
        setShowSettings(false);
        setSuccessMsg('تم حفظ جدول الملخص الشهري.');
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'تعذر حفظ الإعدادات.');
      } finally {
        setSavingSettings(false);
      }
    });
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-2xl bg-white dark:bg-[#20252b] border border-[#e5e1d8] dark:border-[#333a42] shadow-2xl p-4 sm:p-6 text-right max-h-[92vh] overflow-y-auto space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#e5e1d8] dark:border-[#333a42]">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-[#2f6f62]/15 text-[#2f6f62] dark:text-[#5cc2ae] flex items-center justify-center shrink-0">
              <CalendarClock className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-extrabold text-[#1f2a37] dark:text-[#eceff3]">
                الملخص الشهري التلقائي للديون والكشف الكامل
              </h3>
              <p className="text-xs text-[#6b7280] dark:text-[#9aa3ad] mt-0.5">
                الرقم المستهدف:{' '}
                <strong className="font-mono dir-ltr inline-block text-[#1f2a37] dark:text-[#eceff3]">
                  {targetPhoneDisplay}
                </strong>{' '}
                · الموعد القادم:{' '}
                <strong className="text-[#8a5a2b] dark:text-[#d9a066]">
                  {statusData?.nextRunDisplay || 'الساعة 06:00 مساءً بتوقيت عمّان'}
                </strong>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="p-2 rounded-lg text-[#6b7280] hover:bg-[#f6f4ef] dark:hover:bg-[#16191d] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Feedback */}
        {errorMsg && (
          <div className="flex items-start gap-2 p-3 rounded-xl bg-[#fef2f2] dark:bg-red-950/40 border border-[#fecaca] dark:border-red-800/50 text-xs sm:text-sm text-[#b91c1c] dark:text-red-300 font-semibold">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div className="flex items-start gap-2 p-3 rounded-xl bg-[#f0fdf4] dark:bg-emerald-950/40 border border-[#bbf7d0] dark:border-emerald-800/50 text-xs sm:text-sm text-[#15803d] dark:text-emerald-300 font-semibold">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{successMsg}</span>
          </div>
        )}

        {/* Quick Summary KPIs */}
        {report && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="rounded-xl p-3 bg-[#fef2f2] dark:bg-red-950/30 border border-[#fecaca] dark:border-red-900/50">
              <div className="text-[11px] font-bold text-[#991b1b] dark:text-red-300">
                الدين المتبقي
              </div>
              <div className="text-sm sm:text-base font-black font-mono text-[#b91c1c] dark:text-red-400 tabular-nums">
                {formatJOD(report.totalRemainingDebt)} د
              </div>
            </div>
            <div className="rounded-xl p-3 bg-[#f6f4ef] dark:bg-[#16191d] border border-[#e5e1d8] dark:border-[#333a42]">
              <div className="text-[11px] font-bold text-[#6b7280] dark:text-[#9aa3ad]">
                أصل الديون
              </div>
              <div className="text-sm sm:text-base font-black font-mono tabular-nums">
                {formatJOD(report.totalInvoices)} د
              </div>
            </div>
            <div className="rounded-xl p-3 bg-[#f0fdf4] dark:bg-emerald-950/30 border border-[#bbf7d0] dark:border-emerald-900/50">
              <div className="text-[11px] font-bold text-[#166534] dark:text-emerald-300">
                إجمالي المسدد
              </div>
              <div className="text-sm sm:text-base font-black font-mono text-[#15803d] dark:text-emerald-400 tabular-nums">
                {formatJOD(report.totalPaid)} د
              </div>
            </div>
            <div className="rounded-xl p-3 bg-[#f6f4ef] dark:bg-[#16191d] border border-[#e5e1d8] dark:border-[#333a42]">
              <div className="text-[11px] font-bold text-[#6b7280] dark:text-[#9aa3ad]">
                حالات التنبيه
              </div>
              <div className="text-sm sm:text-base font-black font-mono text-[#b91c1c] dark:text-red-400 tabular-nums">
                {report.alertCount} أشخاص
              </div>
            </div>
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleOpenWhatsApp}
            disabled={!report}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#15803d] hover:bg-[#166534] disabled:opacity-50 text-white text-xs sm:text-sm font-bold shadow-xs transition cursor-pointer"
          >
            <MessageCircle className="w-4 h-4" />
            <span>إرسال واتساب لـ {targetPhoneDisplay}</span>
          </button>

          <button
            type="button"
            onClick={handleGenerateNow}
            disabled={generating}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#8a5a2b] hover:bg-[#734a22] disabled:opacity-50 text-white text-xs font-bold transition cursor-pointer"
          >
            {generating ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <RefreshCw className="w-4 h-4" />
            )}
            <span>{generating ? 'جاري التحديث...' : 'تحديث الملخص الآن'}</span>
          </button>

          <button
            type="button"
            onClick={handleCopy}
            disabled={!report}
            className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl border border-[#e5e1d8] dark:border-[#333a42] bg-[#f6f4ef] dark:bg-[#16191d] text-xs font-bold cursor-pointer"
          >
            {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
            <span>{copied ? 'تم النسخ' : 'نسخ النص'}</span>
          </button>

          <button
            type="button"
            onClick={async () => {
              setExporting(true);
              try {
                await onExportExcel();
              } finally {
                setExporting(false);
              }
            }}
            disabled={exporting}
            className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl border border-[#2f6f62]/30 bg-[#2f6f62]/10 text-[#2f6f62] dark:text-[#5cc2ae] text-xs font-bold cursor-pointer"
          >
            {exporting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <FileSpreadsheet className="w-4 h-4" />
            )}
            <span>تنزيل Excel</span>
          </button>

          <button
            type="button"
            onClick={() => setShowSettings((v) => !v)}
            className="mr-auto inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#e5e1d8] dark:border-[#333a42] text-xs font-bold text-[#6b7280] dark:text-[#9aa3ad] hover:text-[#1f2a37] dark:hover:text-[#eceff3] cursor-pointer"
          >
            <Settings2 className="w-3.5 h-3.5" />
            <span>الجدول الشهري</span>
          </button>
        </div>

        {/* Schedule Settings (Optional, Passcode Protected) */}
        {showSettings && (
          <form
            onSubmit={handleSaveSettings}
            className="p-3.5 rounded-xl bg-[#f6f4ef] dark:bg-[#16191d] border border-[#e5e1d8] dark:border-[#333a42] space-y-3"
          >
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="block text-[11px] font-bold mb-1">رقم الهاتف (واتساب)</label>
                <input
                  type="tel"
                  dir="ltr"
                  value={phoneInput}
                  onChange={(e) => setPhoneInput(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#e5e1d8] dark:border-[#333a42] bg-white dark:bg-[#20252b] text-xs font-mono text-left"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold mb-1">يوم التقرير كل شهر</label>
                <input
                  type="number"
                  min={1}
                  max={28}
                  value={dayInput}
                  onChange={(e) => setDayInput(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg border border-[#e5e1d8] dark:border-[#333a42] bg-white dark:bg-[#20252b] text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold mb-1">الساعة (24 ساعة)</label>
                <input
                  type="number"
                  min={0}
                  max={23}
                  value={hourInput}
                  onChange={(e) => setHourInput(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg border border-[#e5e1d8] dark:border-[#333a42] bg-white dark:bg-[#20252b] text-xs font-mono"
                />
              </div>
            </div>

            <div className="flex items-center justify-between">
              <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={enabledInput}
                  onChange={(e) => setEnabledInput(e.target.checked)}
                  className="rounded"
                />
                <span>تفعيل التوليد التلقائي شهرياً</span>
              </label>
              <button
                type="submit"
                disabled={savingSettings}
                className="px-4 py-1.5 rounded-lg bg-[#8a5a2b] text-white text-xs font-bold cursor-pointer"
              >
                {savingSettings ? 'جاري الحفظ...' : 'حفظ الجدول'}
              </button>
            </div>
          </form>
        )}

        {/* Generated Statement Preview */}
        {generating && !report ? (
          <div className="py-10 flex items-center justify-center gap-2 text-xs sm:text-sm font-bold text-[#6b7280]">
            <Loader2 className="w-5 h-5 animate-spin text-[#8a5a2b]" />
            <span>جاري تجهيز كشف الديون الشهري من Supabase...</span>
          </div>
        ) : report ? (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-[11px] text-[#6b7280] dark:text-[#9aa3ad]">
              <span>نص الكشف الشهري الكامل للديون:</span>
              <span className="tabular-nums">آخر تحديث: {report.generatedAtAmman}</span>
            </div>
            <pre className="p-3.5 rounded-xl bg-[#f6f4ef] dark:bg-[#16191d] border border-[#e5e1d8] dark:border-[#333a42] text-xs font-sans whitespace-pre-wrap leading-relaxed max-h-64 overflow-y-auto text-[#1f2a37] dark:text-[#eceff3]">
              {report.summaryText}
            </pre>
            {!statusData?.externalDispatch.configured && (
              <p className="text-[11px] text-[#6b7280] dark:text-[#9aa3ad]">
                يقوم الخادم بتجهيز الكشف تلقائياً في الساعة 06:00 مساءً يوم {schedule?.dayOfMonth || 2} من كل شهر بتوقيت عمّان. للإرسال الصامت في الخلفية بدون فتح واتساب، أضف{' '}
                <code className="font-mono">WHATSAPP_WEBHOOK_URL</code> أو مفاتيح WhatsApp Cloud API في إعدادات الخادم.
              </p>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
};
