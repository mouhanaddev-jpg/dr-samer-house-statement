import React, { useMemo, useState } from 'react';
import {
  RawTransaction,
  CATEGORIES,
  GROUPS,
  QUALITY_AUDIT_TABLE,
  CORRECTED_DATES_LOG,
  formatCurrency,
} from '../data/constructionData';
import { formatJOD, PartyBalanceRecord } from '../types/ledger';
import { ChartCanvas } from './ChartCanvas';
import { ChartConfiguration } from 'chart.js';
import {
  TrendingUp,
  Layers,
  Calendar,
  DollarSign,
  AlertTriangle,
  ShieldCheck,
  ArrowUpRight,
  ChevronDown,
  ChevronUp,
  Scale,
} from 'lucide-react';

interface OverviewTabProps {
  filteredRows: RawTransaction[];
  parties: PartyBalanceRecord[];
  onSelectCategory: (catIndex: number) => void;
  onOpenDetail: (tx: RawTransaction) => void;
}

export const OverviewTab: React.FC<OverviewTabProps> = ({
  filteredRows,
  parties,
  onSelectCategory,
  onOpenDetail,
}) => {
  const [showDatesLog, setShowDatesLog] = useState(false);

  const total = useMemo(() => filteredRows.reduce((acc, r) => acc + r.amount, 0), [filteredRows]);
  const count = filteredRows.length;
  const avg = count ? total / count : 0;

  const sortedAmounts = useMemo(
    () => [...filteredRows].map((r) => r.amount).sort((a, b) => a - b),
    [filteredRows]
  );
  const median = useMemo(() => {
    if (!sortedAmounts.length) return 0;
    const mid = Math.floor(sortedAmounts.length / 2);
    return sortedAmounts.length % 2 !== 0
      ? sortedAmounts[mid]
      : (sortedAmounts[mid - 1] + sortedAmounts[mid]) / 2;
  }, [sortedAmounts]);
  const maxOp = sortedAmounts.length ? sortedAmounts[sortedAmounts.length - 1] : 0;

  const categoryTotals = useMemo(() => {
    const map: Record<number, number> = {};
    filteredRows.forEach((r) => {
      map[r.catIndex] = (map[r.catIndex] || 0) + r.amount;
    });
    return Object.entries(map).sort((a, b) => b[1] - a[1]);
  }, [filteredRows]);

  const topCategory = categoryTotals[0]
    ? {
        name: CATEGORIES[Number(categoryTotals[0][0])] || 'أخرى',
        amount: categoryTotals[0][1],
        percent: ((categoryTotals[0][1] / (total || 1)) * 100).toFixed(1),
      }
    : null;

  const top3Pct = useMemo(() => {
    const sum = categoryTotals.slice(0, 3).reduce((s, [, v]) => s + v, 0);
    return total > 0 ? ((sum / total) * 100).toFixed(1) : '0.0';
  }, [categoryTotals, total]);

  const top5Pct = useMemo(() => {
    const sum = categoryTotals.slice(0, 5).reduce((s, [, v]) => s + v, 0);
    return total > 0 ? ((sum / total) * 100).toFixed(1) : '0.0';
  }, [categoryTotals, total]);

  const undatedCount = useMemo(() => filteredRows.filter((r) => !r.date).length, [filteredRows]);
  const noSupplierCount = useMemo(() => filteredRows.filter((r) => !r.supplier).length, [filteredRows]);

  const peakMonthEntry = useMemo(() => {
    const monthTotals: Record<string, number> = {};
    filteredRows.forEach((r) => {
      if (r.date) {
        const m = r.date.slice(0, 7);
        monthTotals[m] = (monthTotals[m] || 0) + r.amount;
      }
    });
    return Object.entries(monthTotals).sort((a, b) => b[1] - a[1])[0] || null;
  }, [filteredRows]);

  // Live Debt KPIs matching 'ملخص' sheet
  const debtSummary = useMemo(() => {
    const totalDebt = parties.reduce((s, p) => s + p.totalInvoices, 0);
    const totalPaid = parties.reduce((s, p) => s + p.totalPaid, 0);
    const totalRemaining = totalDebt - totalPaid;
    const ratio = totalDebt > 0 ? (totalPaid / totalDebt) * 100 : 0;
    const topTwoDebtors = [...parties]
      .filter((p) => p.balance > 0)
      .sort((a, b) => b.balance - a.balance)
      .slice(0, 2);
    const topTwoSum = topTwoDebtors.reduce((s, p) => s + p.balance, 0);
    const totalPositiveRemaining = parties.reduce((s, p) => s + Math.max(0, p.balance), 0);
    const topTwoShare = totalPositiveRemaining > 0 ? ((topTwoSum / totalPositiveRemaining) * 100).toFixed(1) : '0.0';
    return { totalDebt, totalPaid, totalRemaining, ratio, topTwoDebtors, topTwoSum, topTwoShare };
  }, [parties]);

  // Group Spending for Donut Chart
  const groupTotals = useMemo(() => {
    const gb: Record<string, number> = {};
    Object.keys(GROUPS).forEach((g) => (gb[g] = 0));
    filteredRows.forEach((r) => {
      gb[r.group] = (gb[r.group] || 0) + r.amount;
    });
    return gb;
  }, [filteredRows]);

  const donutConfig: ChartConfiguration = useMemo(() => {
    const labels = Object.keys(groupTotals);
    const data = Object.values(groupTotals);
    const colors = ['#8a5a2b', '#2f6f62', '#c0792b', '#4b6cb7', '#9b59a6'];

    return {
      type: 'doughnut',
      data: {
        labels,
        datasets: [
          {
            data,
            backgroundColor: colors,
            borderWidth: 2,
            borderColor: document.documentElement.classList.contains('dark') ? '#20252b' : '#ffffff',
          },
        ],
      },
      options: {
        maintainAspectRatio: false,
        plugins: {
          legend: {
            rtl: true,
            position: 'bottom',
            labels: {
              boxWidth: 14,
              font: {
                family: 'Cairo, sans-serif',
                size: 11,
              },
            },
          },
          tooltip: {
            rtl: true,
            callbacks: {
              label: (context) => {
                const val = Number(context.raw);
                const pct = ((val / (total || 1)) * 100).toFixed(1);
                return `${context.label}: ${formatCurrency(val)} د (${pct}%)`;
              },
            },
          },
        },
      },
    };
  }, [groupTotals, total]);

  const top10 = useMemo(() => {
    return [...filteredRows].sort((a, b) => b.amount - a.amount).slice(0, 10);
  }, [filteredRows]);

  const dynamicInsights = useMemo(() => {
    if (!filteredRows.length) {
      return ['لا توجد عمليات مطابقة للبحث أو التصفية الحالية.'];
    }
    const topTx = top10[0];
    const undatedPct = count > 0 ? ((undatedCount / count) * 100).toFixed(0) : '0';
    const noSupPct = count > 0 ? ((noSupplierCount / count) * 100).toFixed(0) : '0';
    const topTwoNames =
      debtSummary.topTwoDebtors.length >= 2
        ? `${debtSummary.topTwoDebtors[0].name} و${debtSummary.topTwoDebtors[1].name}`
        : debtSummary.topTwoDebtors[0]?.name || 'أكبر دائنين';

    return [
      topCategory
        ? `أكبر بند إنفاق هو «${topCategory.name}» بمبلغ ${formatCurrency(topCategory.amount)} د (${topCategory.percent}%) من إجمالي ${formatCurrency(total)} د.`
        : `إجمالي المصروف الحالي ${formatCurrency(total)} د.`,
      `أكبر 3 فئات = ${top3Pct}% من المصروف، وأكبر 5 فئات = ${top5Pct}%.`,
      `المتوسط ${formatCurrency(avg)} د مقابل وسيط ${formatCurrency(median)} د: دفعات كبيرة قليلة ترفع المتوسط (أكبر عملية: ${topTx?.name || '—'} بمبلغ ${formatCurrency(maxOp)} د).`,
      `${topTwoNames} يمثلان ${debtSummary.topTwoShare}% من المتبقي من الديون (${formatJOD(debtSummary.topTwoSum)} د من أصل متبقٍ ${formatJOD(debtSummary.totalRemaining)} د؛ المسدد الإجمالي ${debtSummary.ratio.toFixed(1)}%).`,
      `${undatedPct}% من العمليات بلا تاريخ (${undatedCount}) و${noSupPct}% بلا مورّد (${noSupplierCount})، وذروة الإنفاق المؤرخ في ${peakMonthEntry ? `${peakMonthEntry[0]} (${formatCurrency(peakMonthEntry[1])} د)` : '—'}.`,
      `مبلغان بلا عنوان (85,000 و26,000 د) في ورقة الملخص الأصلية لم يُنسبا لأي بند للحفاظ على دقة الأوراق التفصيلية.`,
    ];
  }, [
    filteredRows.length,
    top10,
    count,
    undatedCount,
    noSupplierCount,
    debtSummary,
    topCategory,
    total,
    top3Pct,
    top5Pct,
    avg,
    median,
    maxOp,
    peakMonthEntry,
  ]);

  return (
    <div className="space-y-5 animate-in fade-in duration-200">
      {/* Primary Expense KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="bg-white dark:bg-[#20252b] border border-[#e5e1d8] dark:border-[#333a42] rounded-2xl p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-[#6b7280] dark:text-[#9aa3ad] mb-1">
            <span>إجمالي المصروف</span>
            <DollarSign className="w-4 h-4 text-[#8a5a2b] dark:text-[#d9a066]" />
          </div>
          <div className="text-xl sm:text-2xl font-black text-[#8a5a2b] dark:text-[#d9a066] tabular-nums">
            {formatCurrency(total)} <span className="text-xs font-normal">د</span>
          </div>
          <span className="text-[11px] text-[#6b7280] dark:text-[#9aa3ad]">مطابق لورقة الملخص</span>
        </div>

        <div className="bg-white dark:bg-[#20252b] border border-[#e5e1d8] dark:border-[#333a42] rounded-2xl p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-[#6b7280] dark:text-[#9aa3ad] mb-1">
            <span>عدد العمليات</span>
            <Layers className="w-4 h-4 text-[#2f6f62] dark:text-[#5cc2ae]" />
          </div>
          <div className="text-xl sm:text-2xl font-black text-[#1f2a37] dark:text-[#eceff3] tabular-nums">
            {count}
          </div>
          <span className="text-[11px] text-[#6b7280] dark:text-[#9aa3ad]">
            بلا مورّد: {noSupplierCount}
          </span>
        </div>

        <div className="bg-white dark:bg-[#20252b] border border-[#e5e1d8] dark:border-[#333a42] rounded-2xl p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-[#6b7280] dark:text-[#9aa3ad] mb-1">
            <span>متوسط / وسيط</span>
            <TrendingUp className="w-4 h-4 text-[#c0792b]" />
          </div>
          <div className="text-xl sm:text-2xl font-black text-[#1f2a37] dark:text-[#eceff3] tabular-nums">
            {formatCurrency(avg)} <span className="text-xs font-normal">د</span>
          </div>
          <span className="text-[11px] text-[#6b7280] dark:text-[#9aa3ad] tabular-nums">
            الوسيط: {formatCurrency(median)} د
          </span>
        </div>

        <div className="bg-white dark:bg-[#20252b] border border-[#e5e1d8] dark:border-[#333a42] rounded-2xl p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-[#6b7280] dark:text-[#9aa3ad] mb-1">
            <span>أكبر عملية</span>
            <TrendingUp className="w-4 h-4 text-[#4b6cb7]" />
          </div>
          <div className="text-xl sm:text-2xl font-black text-[#1f2a37] dark:text-[#eceff3] tabular-nums">
            {formatCurrency(maxOp)} <span className="text-xs font-normal">د</span>
          </div>
          <span className="text-[11px] text-[#6b7280] dark:text-[#9aa3ad]">
            أكبر 3: {top3Pct}% · أكبر 5: {top5Pct}%
          </span>
        </div>

        <div className="bg-white dark:bg-[#20252b] border border-[#e5e1d8] dark:border-[#333a42] rounded-2xl p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-[#6b7280] dark:text-[#9aa3ad] mb-1">
            <span>أكبر فئة إنفاقاً</span>
            <ShieldCheck className="w-4 h-4 text-[#8a5a2b]" />
          </div>
          <div className="text-base sm:text-lg font-black text-[#8a5a2b] dark:text-[#d9a066] truncate">
            {topCategory ? topCategory.name : '—'}
          </div>
          <span className="text-[11px] text-[#6b7280] dark:text-[#9aa3ad] tabular-nums">
            {topCategory ? `${topCategory.percent}% (${formatCurrency(topCategory.amount)} د)` : '—'}
          </span>
        </div>

        <div className="bg-white dark:bg-[#20252b] border border-[#e5e1d8] dark:border-[#333a42] rounded-2xl p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-[#6b7280] dark:text-[#9aa3ad] mb-1">
            <span>أعلى شهر / بلا تاريخ</span>
            <Calendar className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-lg sm:text-xl font-black text-[#1f2a37] dark:text-[#eceff3] font-mono tabular-nums">
            {peakMonthEntry ? peakMonthEntry[0] : '—'}
          </div>
          <span className="text-[11px] text-amber-700 dark:text-amber-400">
            بلا تاريخ: {undatedCount} عملية
          </span>
        </div>
      </div>

      {/* Debt & Settlement KPIs Strip (Matching Excel Summary Sheet) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white dark:bg-[#20252b] border border-[#e5e1d8] dark:border-[#333a42] rounded-2xl p-4 shadow-xs flex items-center justify-between">
          <div>
            <div className="text-xs font-semibold text-[#6b7280] dark:text-[#9aa3ad]">
              إجمالي أصل الديون (د)
            </div>
            <div className="text-lg sm:text-xl font-black text-[#1f2a37] dark:text-[#eceff3] tabular-nums mt-0.5">
              {formatJOD(debtSummary.totalDebt)} <span className="text-xs font-normal">د</span>
            </div>
          </div>
          <Scale className="w-6 h-6 text-[#8a5a2b]/60" />
        </div>

        <div className="bg-white dark:bg-[#20252b] border border-[#e5e1d8] dark:border-[#333a42] rounded-2xl p-4 shadow-xs flex items-center justify-between">
          <div>
            <div className="text-xs font-semibold text-[#c0792b]">المتبقي من الديون (د)</div>
            <div className="text-lg sm:text-xl font-black text-[#c0792b] tabular-nums mt-0.5">
              {formatJOD(debtSummary.totalRemaining)} <span className="text-xs font-normal">د</span>
            </div>
          </div>
          <span className="text-xs font-bold px-2.5 py-1 rounded-lg bg-[#c0792b]/10 text-[#c0792b]">
            {parties.filter((p) => p.balance > 0.0005).length} جهات متبقية
          </span>
        </div>

        <div className="bg-white dark:bg-[#20252b] border border-[#e5e1d8] dark:border-[#333a42] rounded-2xl p-4 shadow-xs flex items-center justify-between">
          <div>
            <div className="text-xs font-semibold text-[#2f6f62] dark:text-[#5cc2ae]">
              نسبة السداد الإجمالية
            </div>
            <div className="text-lg sm:text-xl font-black text-[#2f6f62] dark:text-[#5cc2ae] tabular-nums mt-0.5">
              {debtSummary.ratio.toFixed(1)}%
            </div>
          </div>
          <span className="text-xs font-bold text-[#6b7280] dark:text-[#9aa3ad] tabular-nums">
            المسدد: {formatJOD(debtSummary.totalPaid)} د
          </span>
        </div>
      </div>

      {/* Key Insights calculated from file */}
      <div className="bg-white dark:bg-[#20252b] border border-[#e5e1d8] dark:border-[#333a42] rounded-2xl p-5 shadow-xs">
        <h3 className="text-sm sm:text-base font-bold text-[#8a5a2b] dark:text-[#d9a066] mb-3 flex items-center gap-2">
          <TrendingUp className="w-4 h-4 text-[#2f6f62] dark:text-[#5cc2ae]" />
          <span>أبرز النتائج والمؤشرات المحسوبة من سجلات المشروع</span>
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {dynamicInsights.map((item, idx) => (
            <div
              key={idx}
              className="flex items-start gap-2.5 p-3 rounded-xl bg-[#f6f4ef]/60 dark:bg-[#16191d]/50 border border-[#e5e1d8]/60 dark:border-[#333a42]/50 text-xs sm:text-sm text-[#1f2a37] dark:text-[#eceff3]"
            >
              <span className="flex-shrink-0 w-5 h-5 rounded-full bg-[#8a5a2b]/15 text-[#8a5a2b] dark:text-[#d9a066] flex items-center justify-center font-bold text-[11px]">
                {idx + 1}
              </span>
              <span className="leading-relaxed">{item}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Grid: Donut Chart & Top 10 Transactions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 bg-white dark:bg-[#20252b] border border-[#e5e1d8] dark:border-[#333a42] rounded-2xl p-5 shadow-xs flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm sm:text-base font-bold text-[#1f2a37] dark:text-[#eceff3]">
              توزيع المصروف حسب المحور
            </h3>
            <span className="text-xs text-[#6b7280] dark:text-[#9aa3ad]">٥ محاور رئيسية</span>
          </div>
          <div className="flex-1 min-h-[300px]">
            <ChartCanvas config={donutConfig} height="300px" />
          </div>
          <div className="grid grid-cols-2 gap-2 pt-3 border-t border-[#e5e1d8] dark:border-[#333a42] text-[11px]">
            {Object.entries(groupTotals).map(([grp, val]) => (
              <div key={grp} className="flex items-center justify-between">
                <span className="text-[#6b7280] dark:text-[#9aa3ad] truncate">{grp}</span>
                <span className="font-bold text-[#1f2a37] dark:text-[#eceff3] tabular-nums">
                  {formatCurrency(val)} د
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-7 bg-white dark:bg-[#20252b] border border-[#e5e1d8] dark:border-[#333a42] rounded-2xl p-5 shadow-xs flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm sm:text-base font-bold text-[#1f2a37] dark:text-[#eceff3]">
              أكبر 10 عمليات إنفاق في المشروع
            </h3>
            <span className="text-xs text-[#6b7280] dark:text-[#9aa3ad]">مرتبة تنازلياً</span>
          </div>
          <div className="overflow-x-auto -mx-5 px-5 flex-1">
            <table className="w-full text-right text-xs sm:text-sm border-collapse">
              <thead>
                <tr className="border-b border-[#e5e1d8] dark:border-[#333a42] text-[#6b7280] dark:text-[#9aa3ad]">
                  <th className="py-2.5 px-3 font-semibold">#</th>
                  <th className="py-2.5 px-3 font-semibold">البند</th>
                  <th className="py-2.5 px-3 font-semibold">الفئة</th>
                  <th className="py-2.5 px-3 font-semibold">التاريخ</th>
                  <th className="py-2.5 px-3 font-semibold text-left">المبلغ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e5e1d8]/60 dark:divide-[#333a42]/60">
                {top10.map((r, i) => (
                  <tr
                    key={r.id}
                    onClick={() => onOpenDetail(r)}
                    className="hover:bg-[#f6f4ef]/60 dark:hover:bg-[#16191d]/60 cursor-pointer transition"
                  >
                    <td className="py-2.5 px-3 text-[#6b7280] dark:text-[#9aa3ad] tabular-nums">
                      {i + 1}
                    </td>
                    <td className="py-2.5 px-3 font-semibold text-[#1f2a37] dark:text-[#eceff3] max-w-[180px] truncate">
                      {r.name}
                    </td>
                    <td className="py-2.5 px-3">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectCategory(r.catIndex);
                        }}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#8a5a2b]/10 text-[#8a5a2b] dark:text-[#d9a066] hover:bg-[#8a5a2b]/20 font-medium text-xs cursor-pointer"
                      >
                        {r.category}
                        <ArrowUpRight className="w-3 h-3" />
                      </button>
                    </td>
                    <td className="py-2.5 px-3 text-[#6b7280] dark:text-[#9aa3ad] whitespace-nowrap font-mono tabular-nums">
                      {r.date || '—'}
                    </td>
                    <td className="py-2.5 px-3 font-bold text-[#8a5a2b] dark:text-[#d9a066] text-left whitespace-nowrap tabular-nums">
                      {formatCurrency(r.amount)} د
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Data Quality & Audit Table matching 'جودة البيانات' sheet */}
      <div className="bg-white dark:bg-[#20252b] border border-[#e5e1d8] dark:border-[#333a42] rounded-2xl p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm sm:text-base font-bold text-[#1f2a37] dark:text-[#eceff3] flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600" />
            <span>جودة البيانات والمعالجة والتدقيق المحاسبي</span>
          </h3>
          <button
            type="button"
            onClick={() => setShowDatesLog((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#e5e1d8] dark:border-[#333a42] bg-[#f6f4ef] dark:bg-[#16191d] text-xs font-bold text-[#8a5a2b] dark:text-[#d9a066] cursor-pointer"
          >
            <span>سجل التواريخ المصححة ({CORRECTED_DATES_LOG.length})</span>
            {showDatesLog ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>

        <div className="overflow-x-auto -mx-5 px-5">
          <table className="w-full text-right text-xs sm:text-sm border-collapse">
            <thead>
              <tr className="bg-[#f6f4ef] dark:bg-[#16191d] border-y border-[#e5e1d8] dark:border-[#333a42] text-[#6b7280] dark:text-[#9aa3ad]">
                <th className="py-2.5 px-3 font-bold w-10 text-center">#</th>
                <th className="py-2.5 px-3 font-bold">الملاحظة</th>
                <th className="py-2.5 px-3 font-bold">المعالجة</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e5e1d8]/60 dark:divide-[#333a42]/60">
              {QUALITY_AUDIT_TABLE.map((row) => (
                <tr key={row.id} className="hover:bg-[#f6f4ef]/50 dark:hover:bg-[#16191d]/50">
                  <td className="py-2.5 px-3 text-center font-mono text-xs text-[#6b7280] tabular-nums">
                    {row.id}
                  </td>
                  <td className="py-2.5 px-3 font-semibold text-[#1f2a37] dark:text-[#eceff3]">
                    {row.observation}
                  </td>
                  <td className="py-2.5 px-3 text-[#6b7280] dark:text-[#9aa3ad]">
                    {row.treatment}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {showDatesLog && (
          <div className="pt-3 border-t border-[#e5e1d8] dark:border-[#333a42]">
            <h4 className="text-xs sm:text-sm font-extrabold text-[#1f2a37] dark:text-[#eceff3] mb-2.5">
              تفاصيل التواريخ المصححة (19 صفاً من أوراق المصدر)
            </h4>
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs border-collapse">
                <thead>
                  <tr className="bg-[#f6f4ef] dark:bg-[#16191d] border-y border-[#e5e1d8] dark:border-[#333a42] text-[#6b7280] dark:text-[#9aa3ad]">
                    <th className="py-2 px-3 font-bold w-10 text-center">#</th>
                    <th className="py-2 px-3 font-bold">البند (الورقة / الصف الأصلي)</th>
                    <th className="py-2 px-3 font-bold">التاريخ بعد المعالجة / نوع المعالجة</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e5e1d8]/60 dark:divide-[#333a42]/60">
                  {CORRECTED_DATES_LOG.map((entry) => (
                    <tr key={entry.id} className="hover:bg-[#f6f4ef]/50 dark:hover:bg-[#16191d]/50">
                      <td className="py-2 px-3 text-center font-mono text-[#6b7280] tabular-nums">
                        {entry.id}
                      </td>
                      <td className="py-2 px-3 font-semibold text-[#1f2a37] dark:text-[#eceff3]">
                        {entry.item}
                      </td>
                      <td className="py-2 px-3 font-mono text-[#8a5a2b] dark:text-[#d9a066]">
                        {entry.note}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
