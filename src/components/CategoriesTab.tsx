import React, { useMemo } from 'react';
import {
  RawTransaction,
  CATEGORIES,
  GROUPS,
  formatCurrency,
  getCategoryGroup,
} from '../data/constructionData';
import { ChartCanvas } from './ChartCanvas';
import { ChartConfiguration } from 'chart.js';
import { BarChart3, Filter, CheckCircle2, Layers, TableProperties } from 'lucide-react';

interface CategoriesTabProps {
  filteredRows: RawTransaction[];
  selectedCategory: number | null;
  onSelectCategory: (catIndex: number | null) => void;
}

export const CategoriesTab: React.FC<CategoriesTabProps> = ({
  filteredRows,
  selectedCategory,
  onSelectCategory,
}) => {
  const total = useMemo(() => filteredRows.reduce((acc, r) => acc + r.amount, 0), [filteredRows]);

  const categoryStats = useMemo(() => {
    const stats: Record<number, { amount: number; count: number; max: number }> = {};
    CATEGORIES.forEach((_, idx) => {
      stats[idx] = { amount: 0, count: 0, max: 0 };
    });

    filteredRows.forEach((r) => {
      if (!stats[r.catIndex]) stats[r.catIndex] = { amount: 0, count: 0, max: 0 };
      stats[r.catIndex].amount += r.amount;
      stats[r.catIndex].count += 1;
      stats[r.catIndex].max = Math.max(stats[r.catIndex].max, r.amount);
    });

    const sorted = Object.entries(stats)
      .map(([catIdxStr, data]) => {
        const catIdx = Number(catIdxStr);
        return {
          catIndex: catIdx,
          name: CATEGORIES[catIdx],
          amount: data.amount,
          count: data.count,
          avg: data.count > 0 ? data.amount / data.count : 0,
          max: data.max,
          percent: total > 0 ? (data.amount / total) * 100 : 0,
          group: getCategoryGroup(CATEGORIES[catIdx]),
        };
      })
      .filter((c) => c.count > 0 || selectedCategory === null)
      .sort((a, b) => b.amount - a.amount);

    let runningPct = 0;
    return sorted.map((c, idx) => {
      runningPct += c.percent;
      return {
        ...c,
        rank: idx + 1,
        cumulativePercent: Math.min(100, runningPct),
      };
    });
  }, [filteredRows, total, selectedCategory]);

  const groupSummary = useMemo(() => {
    const map: Record<string, { amount: number; count: number }> = {};
    Object.keys(GROUPS).forEach((g) => {
      map[g] = { amount: 0, count: 0 };
    });
    filteredRows.forEach((r) => {
      if (!map[r.group]) map[r.group] = { amount: 0, count: 0 };
      map[r.group].amount += r.amount;
      map[r.group].count += 1;
    });
    return Object.entries(map).map(([group, info]) => ({
      group,
      amount: info.amount,
      count: info.count,
      percent: total > 0 ? (info.amount / total) * 100 : 0,
    }));
  }, [filteredRows, total]);

  const maxOpOverall = useMemo(
    () => (filteredRows.length ? Math.max(...filteredRows.map((r) => r.amount)) : 0),
    [filteredRows]
  );
  const avgOverall = filteredRows.length ? total / filteredRows.length : 0;

  const categoryBarConfig: ChartConfiguration = useMemo(() => {
    const labels = categoryStats.map((c) => c.name);
    const data = categoryStats.map((c) => c.amount);
    const colors = categoryStats.map((c) => {
      if (selectedCategory !== null) {
        return c.catIndex === selectedCategory ? '#8a5a2b' : 'rgba(138, 90, 43, 0.2)';
      }
      return `hsl(${(c.catIndex * 360) / CATEGORIES.length}, 60%, 46%)`;
    });

    return {
      type: 'bar',
      data: {
        labels,
        datasets: [
          {
            data,
            backgroundColor: colors,
            borderRadius: 6,
          },
        ],
      },
      options: {
        indexAxis: 'y',
        maintainAspectRatio: false,
        onClick: (_, elements) => {
          if (elements && elements[0]) {
            const clickedCat = categoryStats[elements[0].index];
            if (clickedCat) {
              onSelectCategory(selectedCategory === clickedCat.catIndex ? null : clickedCat.catIndex);
            }
          }
        },
        plugins: {
          legend: {
            display: false,
          },
          tooltip: {
            rtl: true,
            callbacks: {
              label: (ctx) => {
                const val = Number(ctx.raw);
                const pct = total > 0 ? ((val / total) * 100).toFixed(1) : '0';
                return `${formatCurrency(val)} د (${pct}%) — اضغط للتصفية`;
              },
            },
          },
        },
        scales: {
          x: {
            grid: {
              color: document.documentElement.classList.contains('dark') ? '#333a42' : '#e5e1d8',
            },
            ticks: {
              callback: (val) => `${formatCurrency(Number(val))} د`,
            },
          },
          y: {
            grid: {
              display: false,
            },
            ticks: {
              font: {
                family: 'Cairo, sans-serif',
                size: 11,
              },
            },
          },
        },
      },
    };
  }, [categoryStats, selectedCategory, total, onSelectCategory]);

  const bins = [0, 50, 100, 250, 500, 1000, 2500, 5000, 1e9];
  const binLabels = ['<50', '50-100', '100-250', '250-500', '500-1000', '1000-2500', '2500-5000', '+5000'];
  const histogramCounts = useMemo(() => {
    return binLabels.map((_, i) => {
      return filteredRows.filter((r) => r.amount >= bins[i] && r.amount < bins[i + 1]).length;
    });
  }, [filteredRows]);

  const histogramConfig: ChartConfiguration = useMemo(() => {
    return {
      type: 'bar',
      data: {
        labels: binLabels,
        datasets: [
          {
            label: 'عدد العمليات',
            data: histogramCounts,
            backgroundColor: '#2f6f62',
            borderRadius: 6,
          },
        ],
      },
      options: {
        maintainAspectRatio: false,
        plugins: {
          legend: {
            display: false,
          },
          tooltip: {
            rtl: true,
            callbacks: {
              label: (ctx) => `${ctx.raw} عملية في هذه الشريحة`,
            },
          },
        },
        scales: {
          x: {
            grid: {
              display: false,
            },
          },
          y: {
            grid: {
              color: document.documentElement.classList.contains('dark') ? '#333a42' : '#e5e1d8',
            },
            ticks: {
              stepSize: 20,
            },
          },
        },
      },
    };
  }, [histogramCounts]);

  return (
    <div className="space-y-5 animate-in fade-in duration-200">
      {selectedCategory !== null && (
        <div className="flex items-center justify-between p-3.5 rounded-2xl bg-[#8a5a2b]/10 border border-[#8a5a2b]/30 text-[#8a5a2b] dark:text-[#d9a066]">
          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4" />
            <span className="text-xs sm:text-sm font-bold">
              تصفية مفعلة: {CATEGORIES[selectedCategory]} (
              {categoryStats.find((c) => c.catIndex === selectedCategory)?.count} عملية بمبلغ{' '}
              {formatCurrency(categoryStats.find((c) => c.catIndex === selectedCategory)?.amount || 0)} د)
            </span>
          </div>
          <button
            onClick={() => onSelectCategory(null)}
            className="text-xs font-bold underline hover:opacity-80 cursor-pointer"
          >
            إلغاء التصفية
          </button>
        </div>
      )}

      {/* Groups Summary + Full Categories Analytics Table (Matching 'تحليل الفئات' sheet) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* 5 Groups Table */}
        <div className="lg:col-span-4 bg-white dark:bg-[#20252b] border border-[#e5e1d8] dark:border-[#333a42] rounded-2xl p-5 shadow-xs">
          <h3 className="text-sm sm:text-base font-bold text-[#1f2a37] dark:text-[#eceff3] mb-3 flex items-center gap-2">
            <Layers className="w-4 h-4 text-[#8a5a2b]" />
            <span>ملخص المحاور الخمسة</span>
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs sm:text-sm border-collapse">
              <thead>
                <tr className="bg-[#f6f4ef] dark:bg-[#16191d] border-y border-[#e5e1d8] dark:border-[#333a42] text-[#6b7280] dark:text-[#9aa3ad]">
                  <th className="py-2.5 px-3 font-bold">المحور</th>
                  <th className="py-2.5 px-3 font-bold text-left">الإجمالي (د)</th>
                  <th className="py-2.5 px-3 font-bold text-center">النسبة</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e5e1d8]/60 dark:divide-[#333a42]/60">
                {groupSummary.map((g) => (
                  <tr key={g.group} className="hover:bg-[#f6f4ef]/50 dark:hover:bg-[#16191d]/50">
                    <td className="py-2.5 px-3 font-bold text-[#1f2a37] dark:text-[#eceff3]">
                      {g.group}
                    </td>
                    <td className="py-2.5 px-3 font-mono font-bold text-[#8a5a2b] dark:text-[#d9a066] text-left tabular-nums">
                      {formatCurrency(g.amount)}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-center tabular-nums">
                      {g.percent.toFixed(1)}%
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-[#8a5a2b] bg-[#8a5a2b]/5 font-black text-xs sm:text-sm">
                  <td className="py-2.5 px-3">الإجمالي</td>
                  <td className="py-2.5 px-3 font-mono text-left tabular-nums">
                    {formatCurrency(total)}
                  </td>
                  <td className="py-2.5 px-3 font-mono text-center tabular-nums">100.0%</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>

        {/* 21 Categories Full Excel Table */}
        <div className="lg:col-span-8 bg-white dark:bg-[#20252b] border border-[#e5e1d8] dark:border-[#333a42] rounded-2xl p-5 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm sm:text-base font-bold text-[#1f2a37] dark:text-[#eceff3] flex items-center gap-2">
              <TableProperties className="w-4 h-4 text-[#2f6f62]" />
              <span>جدول تحليل الفئات التفصيلي (اضغط على فئة للتصفية)</span>
            </h3>
            <span className="text-xs text-[#6b7280] dark:text-[#9aa3ad]">21 فئة</span>
          </div>
          <div className="overflow-x-auto max-h-[420px] -mx-5 px-5">
            <table className="w-full text-right text-xs border-collapse">
              <thead className="sticky top-0 z-10">
                <tr className="bg-[#f6f4ef] dark:bg-[#16191d] border-y border-[#e5e1d8] dark:border-[#333a42] text-[#6b7280] dark:text-[#9aa3ad]">
                  <th className="py-2.5 px-2 font-bold text-center">الترتيب</th>
                  <th className="py-2.5 px-2.5 font-bold whitespace-nowrap">الفئة</th>
                  <th className="py-2.5 px-2.5 font-bold whitespace-nowrap">المحور</th>
                  <th className="py-2.5 px-2.5 font-bold text-left whitespace-nowrap">إجمالي المصروف (د)</th>
                  <th className="py-2.5 px-2 font-bold text-center whitespace-nowrap">عدد العمليات</th>
                  <th className="py-2.5 px-2 font-bold text-center whitespace-nowrap">النسبة</th>
                  <th className="py-2.5 px-2.5 font-bold text-left whitespace-nowrap">متوسط العملية</th>
                  <th className="py-2.5 px-2.5 font-bold text-left whitespace-nowrap">أكبر عملية</th>
                  <th className="py-2.5 px-2 font-bold text-center whitespace-nowrap">نسبة تراكمية</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e5e1d8]/60 dark:divide-[#333a42]/60">
                {categoryStats.map((c) => {
                  const isSelected = selectedCategory === c.catIndex;
                  return (
                    <tr
                      key={c.catIndex}
                      onClick={() => onSelectCategory(isSelected ? null : c.catIndex)}
                      className={`cursor-pointer transition ${
                        isSelected
                          ? 'bg-[#8a5a2b]/10 font-bold'
                          : 'hover:bg-[#f6f4ef]/60 dark:hover:bg-[#16191d]/60'
                      }`}
                    >
                      <td className="py-2 px-2 text-center font-mono text-[#6b7280] tabular-nums">
                        {c.rank}
                      </td>
                      <td className="py-2 px-2.5 font-bold text-[#8a5a2b] dark:text-[#d9a066] whitespace-nowrap">
                        {c.name}
                      </td>
                      <td className="py-2 px-2.5 text-[#2f6f62] dark:text-[#5cc2ae] whitespace-nowrap">
                        {c.group}
                      </td>
                      <td className="py-2 px-2.5 font-mono font-bold text-left tabular-nums whitespace-nowrap">
                        {formatCurrency(c.amount)}
                      </td>
                      <td className="py-2 px-2 font-mono text-center tabular-nums">{c.count}</td>
                      <td className="py-2 px-2 font-mono text-center tabular-nums">
                        {c.percent.toFixed(1)}%
                      </td>
                      <td className="py-2 px-2.5 font-mono text-left tabular-nums whitespace-nowrap">
                        {formatCurrency(c.avg)}
                      </td>
                      <td className="py-2 px-2.5 font-mono text-left tabular-nums whitespace-nowrap">
                        {formatCurrency(c.max)}
                      </td>
                      <td className="py-2 px-2 font-mono text-center tabular-nums">
                        {c.cumulativePercent.toFixed(1)}%
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-[#8a5a2b] bg-[#8a5a2b]/5 font-black">
                  <td colSpan={3} className="py-2.5 px-2.5">
                    الإجمالي
                  </td>
                  <td className="py-2.5 px-2.5 font-mono text-left tabular-nums">
                    {formatCurrency(total)}
                  </td>
                  <td className="py-2.5 px-2 font-mono text-center tabular-nums">
                    {filteredRows.length}
                  </td>
                  <td className="py-2.5 px-2 font-mono text-center tabular-nums">100.0%</td>
                  <td className="py-2.5 px-2.5 font-mono text-left tabular-nums">
                    {formatCurrency(avgOverall)}
                  </td>
                  <td className="py-2.5 px-2.5 font-mono text-left tabular-nums">
                    {formatCurrency(maxOpOverall)}
                  </td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      </div>

      {/* Main Bar Chart */}
      <div className="bg-white dark:bg-[#20252b] border border-[#e5e1d8] dark:border-[#333a42] rounded-2xl p-5 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-[#1f2a37] dark:text-[#eceff3] flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-[#8a5a2b] dark:text-[#d9a066]" />
              <span>المصروف حسب الفئة (21 فئة)</span>
            </h3>
            <p className="text-xs text-[#6b7280] dark:text-[#9aa3ad]">
              اضغط على أي عمود لتصفية اللوحة بالكامل، واضغط ثانية للإلغاء
            </p>
          </div>
          <span className="text-xs font-semibold text-[#8a5a2b] dark:text-[#d9a066] bg-[#8a5a2b]/10 px-3 py-1 rounded-full self-start sm:self-auto tabular-nums">
            الإجمالي: {formatCurrency(total)} د
          </span>
        </div>

        <div className="h-[520px]">
          <ChartCanvas config={categoryBarConfig} height="520px" />
        </div>
      </div>

      {/* Category Cards Grid */}
      <div className="bg-white dark:bg-[#20252b] border border-[#e5e1d8] dark:border-[#333a42] rounded-2xl p-5 shadow-xs">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm sm:text-base font-bold text-[#1f2a37] dark:text-[#eceff3] flex items-center gap-2">
            <Layers className="w-5 h-5 text-[#2f6f62]" />
            <span>بطاقات الفئات التفصيلية</span>
          </h3>
          <span className="text-xs text-[#6b7280] dark:text-[#9aa3ad]">مرتبة تنازلياً حسب القيمة</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
          {categoryStats.map((c, idx) => {
            const isSelected = selectedCategory === c.catIndex;
            return (
              <div
                key={c.catIndex}
                onClick={() => onSelectCategory(isSelected ? null : c.catIndex)}
                className={`p-3.5 rounded-xl border transition-all cursor-pointer relative overflow-hidden flex flex-col justify-between ${
                  isSelected
                    ? 'border-[#8a5a2b] bg-[#8a5a2b]/10 dark:bg-[#8a5a2b]/20 shadow-md ring-2 ring-[#8a5a2b]/40'
                    : 'border-[#e5e1d8] dark:border-[#333a42] bg-[#f6f4ef]/50 dark:bg-[#16191d]/40 hover:bg-[#8a5a2b]/5'
                }`}
              >
                <div className="flex items-start justify-between gap-1 mb-2">
                  <div className="flex items-center gap-1.5">
                    <span className="w-5 h-5 rounded-full bg-black/5 dark:bg-white/10 text-[11px] font-bold flex items-center justify-center text-[#6b7280] dark:text-[#9aa3ad]">
                      {idx + 1}
                    </span>
                    <span className="font-bold text-xs sm:text-sm text-[#1f2a37] dark:text-[#eceff3]">
                      {c.name}
                    </span>
                  </div>
                  {isSelected && (
                    <CheckCircle2 className="w-4 h-4 text-[#8a5a2b] dark:text-[#d9a066]" />
                  )}
                </div>

                <div>
                  <div className="text-base sm:text-lg font-black text-[#8a5a2b] dark:text-[#d9a066] tabular-nums">
                    {formatCurrency(c.amount)} <span className="text-xs font-normal">د</span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-[#6b7280] dark:text-[#9aa3ad] mt-1">
                    <span>
                      {c.count} عملية ({c.percent.toFixed(1)}%)
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-black/5 dark:bg-white/5 text-[10px]">
                      {c.group}
                    </span>
                  </div>
                </div>

                <div className="w-full bg-gray-200 dark:bg-gray-700 h-1.5 rounded-full mt-2 overflow-hidden">
                  <div
                    className="bg-[#2f6f62] dark:bg-[#5cc2ae] h-full rounded-full"
                    style={{ width: `${Math.min(100, c.percent)}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Histogram */}
      <div className="bg-white dark:bg-[#20252b] border border-[#e5e1d8] dark:border-[#333a42] rounded-2xl p-5 shadow-xs">
        <div className="flex items-center justify-between mb-2">
          <h3 className="text-sm sm:text-base font-bold text-[#1f2a37] dark:text-[#eceff3]">
            توزيع حجم العمليات المالية (هستوغرام الدفعات)
          </h3>
          <span className="text-xs text-[#6b7280] dark:text-[#9aa3ad]">
            توزيع الـ {filteredRows.length} عملية حسب قيمة المبلغ بالدينار
          </span>
        </div>
        <p className="text-xs text-[#6b7280] dark:text-[#9aa3ad] mb-4">
          يُلاحظ تركز أغلب العمليات في الفئات المتوسطة والصغيرة (أقل من 500 دينار)، بينما تمثل الدفعات الكبرى (أكثر من 2500 د) الوزن المالي الأثقل في التكلفة الإجمالية.
        </p>
        <div className="h-[280px]">
          <ChartCanvas config={histogramConfig} height="280px" />
        </div>
      </div>
    </div>
  );
};
