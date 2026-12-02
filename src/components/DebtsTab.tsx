import React, { useMemo } from 'react';
import { formatJOD, PartyBalanceRecord, PartyRecord } from '../types/ledger';
import {
  BANK_FINANCING_ROWS,
  DEBT_AUDIT_NOTES,
  formatCurrency,
  UNATTRIBUTED_SUMMARY_AMOUNTS,
} from '../data/constructionData';
import { ChartCanvas } from './ChartCanvas';
import { ChartConfiguration } from 'chart.js';
import {
  Scale,
  AlertCircle,
  Clock,
  Check,
  AlertTriangle,
  Plus,
  Loader2,
  Landmark,
  Pencil,
} from 'lucide-react';
import { ModalMode } from './EntryModal';

interface DebtsTabProps {
  parties: PartyBalanceRecord[];
  totalExpenses: number;
  loading: boolean;
  onSelectParty: (partyId: string) => void;
  onOpenModal: (mode: ModalMode) => void;
}

const getDebtSizeBucket = (originalAmount: number): string => {
  if (originalAmount < 5000) return 'أقل من 5,000';
  if (originalAmount < 15000) return '5,000 – 15,000';
  return '15,000 فأكثر';
};

export const DebtsTab: React.FC<DebtsTabProps> = ({
  parties,
  totalExpenses,
  loading,
  onSelectParty,
  onOpenModal,
}) => {
  const totalDebt = useMemo(
    () => parties.reduce((acc, d) => acc + d.totalInvoices, 0),
    [parties]
  );
  const totalPaid = useMemo(
    () => parties.reduce((acc, d) => acc + d.totalPaid, 0),
    [parties]
  );
  const totalRemaining = totalDebt - totalPaid;
  const totalPositiveRemaining = useMemo(
    () => parties.reduce((acc, d) => acc + Math.max(0, d.balance), 0),
    [parties]
  );
  const paymentRatio = totalDebt > 0 ? (totalPaid / totalDebt) * 100 : 0;

  const unattributedTotal = useMemo(
    () => UNATTRIBUTED_SUMMARY_AMOUNTS.reduce((s, r) => s + r.amount, 0),
    []
  );
  const baselineSummaryTotal = 241231.3;
  const reconciliationDiff = totalExpenses - baselineSummaryTotal;

  const debtsChartConfig: ChartConfiguration = useMemo(() => {
    const labels = parties.map((d) => d.name);
    const paidData = parties.map((d) => d.totalPaid);
    const remainingData = parties.map((d) => Math.max(0, d.balance));

    return {
      type: 'bar',
      data: {
        labels,
        datasets: [
          {
            label: 'المسدد (د)',
            data: paidData,
            backgroundColor: '#2f6f62',
            borderRadius: 4,
          },
          {
            label: 'المتبقي (د)',
            data: remainingData,
            backgroundColor: '#c0792b',
            borderRadius: 4,
          },
        ],
      },
      options: {
        indexAxis: 'y',
        maintainAspectRatio: false,
        scales: {
          x: {
            stacked: true,
            grid: {
              color: document.documentElement.classList.contains('dark') ? '#333a42' : '#e5e1d8',
            },
            ticks: {
              callback: (val) => `${formatJOD(Number(val))} د`,
            },
          },
          y: {
            stacked: true,
            grid: { display: false },
            ticks: {
              font: {
                family: 'Cairo, sans-serif',
                size: 11,
              },
            },
          },
        },
        plugins: {
          legend: {
            rtl: true,
            position: 'top',
            labels: {
              font: { family: 'Cairo, sans-serif' },
            },
          },
          tooltip: {
            rtl: true,
            callbacks: {
              label: (ctx) => `${ctx.dataset.label}: ${formatJOD(Number(ctx.raw))} دينار`,
            },
          },
        },
      },
    };
  }, [parties]);

  return (
    <div className="space-y-5 animate-in fade-in duration-200">
      {/* Quick Management Toolbar */}
      <div className="bg-white dark:bg-[#20252b] border border-[#e5e1d8] dark:border-[#333a42] rounded-2xl p-3.5 sm:p-4 shadow-xs flex flex-wrap items-center justify-between gap-2.5">
        <div className="text-xs sm:text-sm font-bold text-[#1f2a37] dark:text-[#eceff3]">
          البيانات التفصيلية للذمم والديون — اضغط على أي اسم لفتح كشف حسابه الرسمي (A4)
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onOpenModal({ type: 'party' })}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#8a5a2b] hover:bg-[#724a23] text-white text-xs font-bold transition cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>إضافة شخص</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenModal({ type: 'invoice' })}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#8a5a2b]/30 bg-[#8a5a2b]/10 text-[#8a5a2b] dark:text-[#d9a066] hover:bg-[#8a5a2b]/20 text-xs font-bold transition cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>إضافة فاتورة</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenModal({ type: 'payment' })}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#2f6f62]/30 bg-[#2f6f62]/10 text-[#2f6f62] dark:text-[#5cc2ae] hover:bg-[#2f6f62]/20 text-xs font-bold transition cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>تسجيل دفعة</span>
          </button>
        </div>
      </div>

      {/* Debt KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-[#20252b] border border-[#e5e1d8] dark:border-[#333a42] rounded-2xl p-4 shadow-xs">
          <div className="text-xs font-semibold text-[#6b7280] dark:text-[#9aa3ad] mb-1">
            إجمالي أصل الدين
          </div>
          <div className="text-xl sm:text-2xl font-black text-[#1f2a37] dark:text-[#eceff3] tabular-nums">
            {formatJOD(totalDebt)} <span className="text-xs font-normal">د</span>
          </div>
          <span className="text-[11px] text-[#6b7280] dark:text-[#9aa3ad]">
            {parties.length} جهة دائنة مسجلة
          </span>
        </div>

        <div className="bg-white dark:bg-[#20252b] border border-[#e5e1d8] dark:border-[#333a42] rounded-2xl p-4 shadow-xs">
          <div className="text-xs font-semibold text-[#2f6f62] dark:text-[#5cc2ae] mb-1">
            المسدد حتى تاريخه
          </div>
          <div className="text-xl sm:text-2xl font-black text-[#2f6f62] dark:text-[#5cc2ae] tabular-nums">
            {formatJOD(totalPaid)} <span className="text-xs font-normal">د</span>
          </div>
          <span className="text-[11px] text-[#6b7280] dark:text-[#9aa3ad]">دفعات نقدية وبنكية</span>
        </div>

        <div className="bg-white dark:bg-[#20252b] border border-[#e5e1d8] dark:border-[#333a42] rounded-2xl p-4 shadow-xs">
          <div className="text-xs font-semibold text-[#c0792b] mb-1">
            المتبقي ذمم والتزامات
          </div>
          <div className="text-xl sm:text-2xl font-black text-[#c0792b] tabular-nums">
            {formatJOD(totalRemaining)} <span className="text-xs font-normal">د</span>
          </div>
          <span className="text-[11px] text-[#6b7280] dark:text-[#9aa3ad]">رصيد قيد الاستحقاق</span>
        </div>

        <div className="bg-white dark:bg-[#20252b] border border-[#e5e1d8] dark:border-[#333a42] rounded-2xl p-4 shadow-xs">
          <div className="text-xs font-semibold text-[#8a5a2b] dark:text-[#d9a066] mb-1">
            نسبة السداد الكلية
          </div>
          <div className="text-xl sm:text-2xl font-black text-[#8a5a2b] dark:text-[#d9a066] tabular-nums">
            {paymentRatio.toFixed(1)}%
          </div>
          <div className="w-full bg-gray-200 dark:bg-gray-700 h-1.5 rounded-full mt-2 overflow-hidden">
            <div
              className="bg-[#2f6f62] h-full rounded-full"
              style={{ width: `${Math.min(100, Math.max(0, paymentRatio))}%` }}
            />
          </div>
        </div>
      </div>

      {/* Detailed Creditors Table matching spreadsheet columns */}
      <div className="bg-white dark:bg-[#20252b] border border-[#e5e1d8] dark:border-[#333a42] rounded-2xl p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h3 className="text-sm sm:text-base font-bold text-[#1f2a37] dark:text-[#eceff3]">
            البيانات التفصيلية للذمم والديون (المبالغ بالدينار)
          </h3>
          <span className="text-xs text-[#6b7280] dark:text-[#9aa3ad]">
            تُحدَّث النسب والحالات تلقائياً عند أي تعديل
          </span>
        </div>

        <div className="overflow-x-auto -mx-5 px-5">
          <table className="w-full text-right text-xs sm:text-sm border-collapse">
            <thead>
              <tr className="bg-[#f6f4ef] dark:bg-[#16191d] border-y border-[#e5e1d8] dark:border-[#333a42] text-[#6b7280] dark:text-[#9aa3ad]">
                <th className="py-2.5 px-2.5 font-bold text-center w-10">الرقم</th>
                <th className="py-2.5 px-3 font-bold whitespace-nowrap">الاسم / البيان</th>
                <th className="py-2.5 px-3 font-bold text-left whitespace-nowrap">أصل الدين</th>
                <th className="py-2.5 px-3 font-bold text-left whitespace-nowrap">المسدد</th>
                <th className="py-2.5 px-3 font-bold text-left whitespace-nowrap">المتبقي</th>
                <th className="py-2.5 px-2.5 font-bold text-center whitespace-nowrap">نسبة السداد</th>
                <th className="py-2.5 px-3 font-bold text-center whitespace-nowrap">الحالة</th>
                <th className="py-2.5 px-3 font-bold text-center whitespace-nowrap">حجم الدين</th>
                <th className="py-2.5 px-2.5 font-bold text-center whitespace-nowrap">حصته من المتبقي</th>
                <th className="py-2.5 px-3 font-bold min-w-[200px]">ملاحظات المصدر</th>
                <th className="py-2.5 px-2 font-bold text-center whitespace-nowrap">إجراء</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e5e1d8]/70 dark:divide-[#333a42]/70">
              {parties.map((d, idx) => {
                const isSettled = d.balance <= 0.0005;
                const isUnpaid = d.totalPaid <= 0.0005 && d.balance > 0.0005;
                const statusLabel = isSettled
                  ? 'مسدد بالكامل'
                  : isUnpaid
                  ? 'لم يسدد'
                  : 'مسدد جزئياً';
                const rowRatio =
                  d.totalInvoices > 0 ? (d.totalPaid / d.totalInvoices) * 100 : 100;
                const shareOfRemaining =
                  totalPositiveRemaining > 0 && d.balance > 0
                    ? (d.balance / totalPositiveRemaining) * 100
                    : 0;
                const partyRecord: PartyRecord = {
                  id: d.partyId,
                  name: d.name,
                  phone: d.phone,
                  notes: d.notes,
                };

                return (
                  <tr
                    key={d.partyId}
                    onClick={() => onSelectParty(d.partyId)}
                    className="hover:bg-[#f6f4ef]/80 dark:hover:bg-[#16191d]/80 transition cursor-pointer"
                  >
                    <td className="py-2.5 px-2.5 text-center font-mono text-xs text-[#6b7280] tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <div className="font-bold text-[#8a5a2b] dark:text-[#d9a066] hover:underline">
                        {d.name}
                      </div>
                      {d.phone && (
                        <div className="text-[10px] text-[#6b7280] dark:text-[#9aa3ad] font-mono dir-ltr text-right">
                          {d.phone}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-3 font-mono font-semibold text-left whitespace-nowrap tabular-nums">
                      {formatJOD(d.totalInvoices)}
                    </td>
                    <td className="py-2.5 px-3 font-mono font-bold text-[#2f6f62] dark:text-[#5cc2ae] text-left whitespace-nowrap tabular-nums">
                      {d.totalPaid > 0 ? formatJOD(d.totalPaid) : '—'}
                    </td>
                    <td
                      className={`py-2.5 px-3 font-mono font-bold text-left whitespace-nowrap tabular-nums ${
                        isSettled
                          ? 'text-[#15803d] dark:text-emerald-400'
                          : 'text-[#b91c1c] dark:text-red-400'
                      }`}
                    >
                      {d.balance > 0.0005 ? formatJOD(d.balance) : '—'}
                    </td>
                    <td className="py-2.5 px-2.5 font-mono text-center whitespace-nowrap tabular-nums">
                      {rowRatio.toFixed(1)}%
                    </td>
                    <td className="py-2.5 px-3 text-center whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          isSettled
                            ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20'
                            : isUnpaid
                            ? 'bg-red-500/10 text-red-700 dark:text-red-300 border border-red-500/20'
                            : 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20'
                        }`}
                      >
                        {isSettled && <Check className="w-3 h-3" />}
                        {!isSettled && !isUnpaid && <Clock className="w-3 h-3" />}
                        {isUnpaid && <AlertCircle className="w-3 h-3" />}
                        <span>{statusLabel}</span>
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-center text-xs text-[#6b7280] dark:text-[#9aa3ad] whitespace-nowrap">
                      {getDebtSizeBucket(d.totalInvoices)}
                    </td>
                    <td className="py-2.5 px-2.5 font-mono text-center whitespace-nowrap tabular-nums">
                      {shareOfRemaining.toFixed(1)}%
                    </td>
                    <td className="py-2.5 px-3 text-xs text-[#6b7280] dark:text-[#9aa3ad]">
                      {d.notes || '—'}
                    </td>
                    <td
                      className="py-2.5 px-2 text-center whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          title="تسجيل دفعة"
                          onClick={() => onOpenModal({ type: 'payment', defaultPartyId: d.partyId })}
                          className="px-2 py-1 rounded-lg bg-[#2f6f62]/10 text-[#2f6f62] dark:text-[#5cc2ae] hover:bg-[#2f6f62]/20 text-[11px] font-bold cursor-pointer"
                        >
                          + دفعة
                        </button>
                        <button
                          type="button"
                          title="تعديل بيانات الشخص"
                          onClick={() => onOpenModal({ type: 'party', item: partyRecord })}
                          className="p-1.5 rounded-lg text-[#8a5a2b] dark:text-[#d9a066] hover:bg-[#8a5a2b]/10 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-[#8a5a2b] font-black text-xs sm:text-sm bg-[#8a5a2b]/5">
                <td colSpan={2} className="py-3 px-3">
                  الإجمالي العام
                </td>
                <td className="py-3 px-3 font-mono text-left tabular-nums whitespace-nowrap">
                  {formatJOD(totalDebt)}
                </td>
                <td className="py-3 px-3 font-mono text-left text-[#2f6f62] dark:text-[#5cc2ae] tabular-nums whitespace-nowrap">
                  {formatJOD(totalPaid)}
                </td>
                <td className="py-3 px-3 font-mono text-left text-[#c0792b] tabular-nums whitespace-nowrap">
                  {formatJOD(totalRemaining)}
                </td>
                <td className="py-3 px-2.5 text-center text-[#8a5a2b] font-mono tabular-nums">
                  {paymentRatio.toFixed(1)}%
                </td>
                <td colSpan={2} />
                <td className="py-3 px-2.5 text-center font-mono tabular-nums">
                  {totalPositiveRemaining > 0 ? '100.0%' : '0.0%'}
                </td>
                <td colSpan={2} />
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* Stacked Horizontal Bar Chart */}
      <div className="bg-white dark:bg-[#20252b] border border-[#e5e1d8] dark:border-[#333a42] rounded-2xl p-5 shadow-xs flex flex-col">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm sm:text-base font-bold text-[#1f2a37] dark:text-[#eceff3] flex items-center gap-2">
            <Scale className="w-4 h-4 text-[#8a5a2b]" />
            <span>المسدد والمتبقي لكل دائن (د)</span>
          </h3>
          <span className="text-xs text-[#6b7280] dark:text-[#9aa3ad]">كشف الذمم المباشر</span>
        </div>
        {loading ? (
          <div className="min-h-[380px] flex items-center justify-center gap-2 text-xs text-[#6b7280]">
            <Loader2 className="w-5 h-5 animate-spin text-[#8a5a2b]" />
            <span>جاري تحميل الأرصدة...</span>
          </div>
        ) : (
          <div className="min-h-[420px]">
            <ChartCanvas config={debtsChartConfig} height="420px" />
          </div>
        )}
      </div>

      {/* Bank Financing & Expense Reconciliation Section (Matching 'التمويل والبنك' sheet) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white dark:bg-[#20252b] border border-[#e5e1d8] dark:border-[#333a42] rounded-2xl p-5 shadow-xs">
          <h3 className="text-sm sm:text-base font-bold text-[#1f2a37] dark:text-[#eceff3] mb-3 flex items-center gap-2">
            <Landmark className="w-4 h-4 text-[#8a5a2b]" />
            <span>التمويل والبنك</span>
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs sm:text-sm border-collapse">
              <thead>
                <tr className="bg-[#f6f4ef] dark:bg-[#16191d] border-y border-[#e5e1d8] dark:border-[#333a42] text-[#6b7280] dark:text-[#9aa3ad]">
                  <th className="py-2.5 px-3 font-bold">البند</th>
                  <th className="py-2.5 px-3 font-bold text-left">القيمة (د)</th>
                  <th className="py-2.5 px-3 font-bold">المصدر / ملاحظة</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e5e1d8]/60 dark:divide-[#333a42]/60">
                {BANK_FINANCING_ROWS.map((row, idx) => (
                  <tr key={idx} className="hover:bg-[#f6f4ef]/50 dark:hover:bg-[#16191d]/50">
                    <td className="py-2.5 px-3 font-semibold text-[#1f2a37] dark:text-[#eceff3]">
                      {row.label}
                    </td>
                    <td className="py-2.5 px-3 font-mono font-bold text-blue-700 dark:text-blue-400 text-left tabular-nums whitespace-nowrap">
                      {formatCurrency(row.amount)}
                    </td>
                    <td className="py-2.5 px-3 text-xs text-[#6b7280] dark:text-[#9aa3ad]">
                      {row.note}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white dark:bg-[#20252b] border border-[#e5e1d8] dark:border-[#333a42] rounded-2xl p-5 shadow-xs">
          <h3 className="text-sm sm:text-base font-bold text-[#1f2a37] dark:text-[#eceff3] mb-3 flex items-center gap-2">
            <Scale className="w-4 h-4 text-[#2f6f62]" />
            <span>مطابقة مع المصروف (ورقة الملخص)</span>
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs sm:text-sm border-collapse">
              <thead>
                <tr className="bg-[#f6f4ef] dark:bg-[#16191d] border-y border-[#e5e1d8] dark:border-[#333a42] text-[#6b7280] dark:text-[#9aa3ad]">
                  <th className="py-2.5 px-3 font-bold">البند</th>
                  <th className="py-2.5 px-3 font-bold text-left">القيمة (د)</th>
                  <th className="py-2.5 px-3 font-bold">ملاحظة</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e5e1d8]/60 dark:divide-[#333a42]/60">
                <tr>
                  <td className="py-2.5 px-3 font-semibold">إجمالي المصروف المحسوب من البنود</td>
                  <td className="py-2.5 px-3 font-mono font-bold text-[#15803d] dark:text-emerald-400 text-left tabular-nums">
                    {formatCurrency(totalExpenses)}
                  </td>
                  <td className="py-2.5 px-3 text-xs text-[#6b7280]">مجموع السجلات المباشر</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-3 font-semibold">«إجمالي المصارف» في ورقة الملخص الأصلية</td>
                  <td className="py-2.5 px-3 font-mono font-bold text-blue-700 dark:text-blue-400 text-left tabular-nums">
                    {formatCurrency(baselineSummaryTotal)}
                  </td>
                  <td className="py-2.5 px-3 text-xs text-[#6b7280]">مرجع الإكسل</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-3 font-semibold">الفرق (المتغير عن الأصل)</td>
                  <td className="py-2.5 px-3 font-mono font-bold text-left tabular-nums">
                    {Math.abs(reconciliationDiff) < 0.05 ? '—' : formatCurrency(reconciliationDiff)}
                  </td>
                  <td className="py-2.5 px-3 text-xs text-[#6b7280]">صفر عند التطابق التام</td>
                </tr>
                {UNATTRIBUTED_SUMMARY_AMOUNTS.map((row, idx) => (
                  <tr key={idx}>
                    <td className="py-2.5 px-3 font-semibold">{row.label}</td>
                    <td className="py-2.5 px-3 font-mono font-bold text-blue-700 dark:text-blue-400 text-left tabular-nums">
                      {formatCurrency(row.amount)}
                    </td>
                    <td className="py-2.5 px-3 text-xs text-[#6b7280]">{row.note}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-[#8a5a2b] bg-[#8a5a2b]/5 font-black">
                  <td className="py-2.5 px-3">الإجمالي الأخير في الملف</td>
                  <td className="py-2.5 px-3 font-mono text-left tabular-nums">
                    {formatCurrency(totalExpenses + unattributedTotal)}
                  </td>
                  <td className="py-2.5 px-3 text-xs font-normal text-[#6b7280]">
                    شامل المبلغين غير المنسوبين
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      </div>

      {/* Review Notes & Banking Audit Trail */}
      <div className="bg-white dark:bg-[#20252b] border border-[#e5e1d8] dark:border-[#333a42] rounded-2xl p-5 shadow-xs">
        <h3 className="text-sm sm:text-base font-bold text-[#1f2a37] dark:text-[#eceff3] mb-3 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-600" />
          <span>ملاحظات المراجعة والتدقيق المالي لكشف الديون والقروض البنكية</span>
        </h3>
        <div className="space-y-2.5">
          {DEBT_AUDIT_NOTES.map((n, idx) => (
            <div
              key={idx}
              className={`p-3.5 rounded-xl border text-xs sm:text-sm leading-relaxed flex items-start gap-2.5 ${
                n.type === 'highlight'
                  ? 'bg-[#8a5a2b]/10 border-[#8a5a2b]/30 text-[#8a5a2b] dark:text-[#d9a066]'
                  : n.type === 'warning'
                  ? 'bg-amber-500/10 border-amber-500/30 text-amber-900 dark:text-amber-200'
                  : 'bg-blue-500/10 border-blue-500/30 text-blue-900 dark:text-blue-200'
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-current mt-1.5 flex-shrink-0" />
              <span>{n.text}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
