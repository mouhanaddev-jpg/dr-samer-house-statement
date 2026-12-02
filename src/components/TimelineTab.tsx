import React, { useMemo } from 'react';
import { RawTransaction, formatCurrency } from '../data/constructionData';
import { ChartCanvas } from './ChartCanvas';
import { ChartConfiguration } from 'chart.js';
import { Calendar, TrendingUp, AlertCircle, Clock } from 'lucide-react';

interface TimelineTabProps {
  filteredRows: RawTransaction[];
  onSelectMonth?: (month: string) => void;
}

export const TimelineTab: React.FC<TimelineTabProps> = ({ filteredRows }) => {
  const datedRows = useMemo(() => filteredRows.filter((r) => !!r.date), [filteredRows]);
  const undatedRows = useMemo(() => filteredRows.filter((r) => !r.date), [filteredRows]);

  const monthlyData = useMemo(() => {
    const map: Record<string, { total: number; count: number; items: RawTransaction[] }> = {};
    datedRows.forEach((r) => {
      const month = r.date.slice(0, 7);
      if (!map[month]) {
        map[month] = { total: 0, count: 0, items: [] };
      }
      map[month].total += r.amount;
      map[month].count += 1;
      map[month].items.push(r);
    });

    const months = Object.keys(map).sort();
    let running = 0;
    const rowsWithCumulative = months.map((m) => {
      running += map[m].total;
      return {
        month: m,
        key: m.replace('-', ''),
        total: map[m].total,
        count: map[m].count,
        cumulative: running,
        items: map[m].items,
      };
    });

    return {
      months,
      map,
      rowsWithCumulative,
    };
  }, [datedRows]);

  const { months, map: monthMap, rowsWithCumulative } = monthlyData;

  const grandTotal = useMemo(
    () => filteredRows.reduce((s, r) => s + r.amount, 0),
    [filteredRows]
  );
  const undatedTotal = useMemo(
    () => undatedRows.reduce((s, r) => s + r.amount, 0),
    [undatedRows]
  );

  const monthlyBarConfig: ChartConfiguration = useMemo(() => {
    const data = months.map((m) => monthMap[m].total);
    return {
      type: 'bar',
      data: {
        labels: months,
        datasets: [
          {
            label: 'المصروف الشهري (د)',
            data,
            backgroundColor: '#8a5a2b',
            borderRadius: 6,
          },
        ],
      },
      options: {
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            rtl: true,
            callbacks: {
              label: (ctx) => `${formatCurrency(Number(ctx.raw))} دينار أردني`,
            },
          },
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: {
              font: { family: 'Cairo, sans-serif', size: 11 },
            },
          },
          y: {
            grid: {
              color: document.documentElement.classList.contains('dark') ? '#333a42' : '#e5e1d8',
            },
            ticks: {
              callback: (val) => `${formatCurrency(Number(val))} د`,
            },
          },
        },
      },
    };
  }, [months, monthMap]);

  const cumulativeLineConfig: ChartConfiguration = useMemo(() => {
    const data = rowsWithCumulative.map((r) => r.cumulative);
    return {
      type: 'line',
      data: {
        labels: months,
        datasets: [
          {
            label: 'المصروف التراكمي (د)',
            data,
            borderColor: '#2f6f62',
            backgroundColor: 'rgba(47, 111, 98, 0.1)',
            fill: true,
            tension: 0.25,
            borderWidth: 2.5,
            pointBackgroundColor: '#2f6f62',
            pointRadius: 4,
          },
        ],
      },
      options: {
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            rtl: true,
            callbacks: {
              label: (ctx) => `التراكمي حتى هذا الشهر: ${formatCurrency(Number(ctx.raw))} د`,
            },
          },
        },
        scales: {
          x: { grid: { display: false } },
          y: {
            grid: {
              color: document.documentElement.classList.contains('dark') ? '#333a42' : '#e5e1d8',
            },
            ticks: {
              callback: (val) => `${formatCurrency(Number(val))} د`,
            },
          },
        },
      },
    };
  }, [months, rowsWithCumulative]);

  const peakMonth = useMemo(() => {
    if (!months.length) return null;
    return months.reduce((maxM, m) => {
      return monthMap[m].total > (monthMap[maxM]?.total || 0) ? m : maxM;
    }, months[0]);
  }, [months, monthMap]);

  const totalDated = useMemo(() => datedRows.reduce((s, r) => s + r.amount, 0), [datedRows]);

  return (
    <div className="space-y-5 animate-in fade-in duration-200">
      {/* Time Analysis Summary Banner */}
      <div className="p-4 rounded-2xl bg-white dark:bg-[#20252b] border border-[#e5e1d8] dark:border-[#333a42] shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#8a5a2b]/10 text-[#8a5a2b] dark:text-[#d9a066] flex items-center justify-center font-bold">
            <Clock className="w-5 h-5" />
          </div>
          <div>
            <h4 className="text-sm font-bold text-[#1f2a37] dark:text-[#eceff3]">
              التحليل الزمني للإنفاق المؤرَّخ
            </h4>
            <p className="text-xs text-[#6b7280] dark:text-[#9aa3ad]">
              {months.length
                ? `المجموع المؤرَّخ ${formatCurrency(totalDated)} د عبر ${months.length} شهراً مسجلاً، وأعلى شهر إنفاقاً هو ${peakMonth} بمبلغ ${formatCurrency(monthMap[peakMonth!]?.total || 0)} د.`
                : 'لا توجد عمليات مؤرخة تطابق الفلاتر المحددة.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-stretch md:self-auto">
          {peakMonth && (
            <div className="text-xs font-bold px-3 py-1.5 rounded-xl bg-[#facc15]/20 text-[#8a5a2b] dark:text-[#facc15] border border-[#facc15]/40 whitespace-nowrap tabular-nums">
              أعلى شهر: {peakMonth} ({formatCurrency(monthMap[peakMonth]?.total || 0)} د)
            </div>
          )}
          {undatedRows.length > 0 && (
            <div className="text-xs px-3 py-1.5 rounded-xl bg-amber-500/10 text-amber-800 dark:text-amber-300 border border-amber-500/20 whitespace-nowrap tabular-nums">
              بلا تاريخ: {undatedRows.length} عملية ({formatCurrency(undatedTotal)} د)
            </div>
          )}
        </div>
      </div>

      {/* 2 Charts Side by Side */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white dark:bg-[#20252b] border border-[#e5e1d8] dark:border-[#333a42] rounded-2xl p-5 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm sm:text-base font-bold text-[#1f2a37] dark:text-[#eceff3] flex items-center gap-2">
              <Calendar className="w-4 h-4 text-[#8a5a2b]" />
              <span>الإنفاق الشهري (د)</span>
            </h3>
            <span className="text-xs text-[#6b7280] dark:text-[#9aa3ad]">بالدينار الأردني</span>
          </div>
          <div className="h-[300px]">
            <ChartCanvas config={monthlyBarConfig} height="300px" />
          </div>
        </div>

        <div className="bg-white dark:bg-[#20252b] border border-[#e5e1d8] dark:border-[#333a42] rounded-2xl p-5 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm sm:text-base font-bold text-[#1f2a37] dark:text-[#eceff3] flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-[#2f6f62]" />
              <span>الإنفاق التراكمي (د)</span>
            </h3>
            <span className="text-xs text-[#6b7280] dark:text-[#9aa3ad]">منحنى المصروف الصاعد</span>
          </div>
          <div className="h-[300px]">
            <ChartCanvas config={cumulativeLineConfig} height="300px" />
          </div>
        </div>
      </div>

      {/* Gap Analysis Note */}
      <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-900 dark:text-amber-200 text-xs sm:text-sm flex items-start gap-3">
        <AlertCircle className="w-5 h-5 flex-shrink-0 text-amber-600 dark:text-amber-400 mt-0.5" />
        <div className="leading-relaxed">
          <strong>ملاحظة تدقيق الفراغ الزمني:</strong> يوجد انقطاع مؤقت في التوثيق الزمني المسجل بين نهاية{' '}
          <strong>2023-12</strong> وشهر <strong>2024-04</strong> في أوراق الصرف؛ ويعود ذلك إما لفترات توقف الأعمال الشتوية أو تجميع فواتير مؤجلة صُرفت دفعة واحدة في نيسان 2024.
        </div>
      </div>

      {/* Detailed Monthly Breakdown Table matching 'التحليل الزمني' Excel sheet */}
      <div className="bg-white dark:bg-[#20252b] border border-[#e5e1d8] dark:border-[#333a42] rounded-2xl p-5 shadow-xs">
        <h3 className="text-sm sm:text-base font-bold text-[#1f2a37] dark:text-[#eceff3] mb-4">
          جدول التحليل الزمني المفصّل
        </h3>
        <div className="overflow-x-auto -mx-5 px-5">
          <table className="w-full text-right text-xs sm:text-sm border-collapse">
            <thead>
              <tr className="bg-[#f6f4ef] dark:bg-[#16191d] border-y border-[#e5e1d8] dark:border-[#333a42] text-[#6b7280] dark:text-[#9aa3ad]">
                <th className="py-2.5 px-3 font-bold whitespace-nowrap">المفتاح (سنة+شهر)</th>
                <th className="py-2.5 px-3 font-bold whitespace-nowrap">الشهر</th>
                <th className="py-2.5 px-3 font-bold text-left whitespace-nowrap">المصروف (د)</th>
                <th className="py-2.5 px-3 font-bold text-center whitespace-nowrap">عدد العمليات</th>
                <th className="py-2.5 px-3 font-bold text-left whitespace-nowrap">التراكمي (د)</th>
                <th className="py-2.5 px-3 font-bold text-center whitespace-nowrap">نسبة من الإجمالي</th>
                <th className="py-2.5 px-3 font-bold whitespace-nowrap">أكبر بند في الشهر</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e5e1d8]/60 dark:divide-[#333a42]/60">
              {rowsWithCumulative.map((row) => {
                const pct = grandTotal > 0 ? ((row.total / grandTotal) * 100).toFixed(1) : '0.0';
                const largestInMonth = [...row.items].sort((a, b) => b.amount - a.amount)[0];

                return (
                  <tr
                    key={row.month}
                    className={`hover:bg-[#f6f4ef]/60 dark:hover:bg-[#16191d]/60 transition ${
                      row.month === peakMonth ? 'bg-amber-500/5' : ''
                    }`}
                  >
                    <td className="py-2.5 px-3 font-mono text-xs text-blue-700 dark:text-blue-400 tabular-nums">
                      {row.key}
                    </td>
                    <td className="py-2.5 px-3 font-mono font-bold text-[#1f2a37] dark:text-[#eceff3] tabular-nums">
                      {row.month}
                    </td>
                    <td className="py-2.5 px-3 font-mono font-bold text-[#8a5a2b] dark:text-[#d9a066] text-left tabular-nums">
                      {formatCurrency(row.total)}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-center text-[#6b7280] dark:text-[#9aa3ad] tabular-nums">
                      {row.count}
                    </td>
                    <td className="py-2.5 px-3 font-mono font-semibold text-left text-[#2f6f62] dark:text-[#5cc2ae] tabular-nums">
                      {formatCurrency(row.cumulative)}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-center text-[#6b7280] dark:text-[#9aa3ad] tabular-nums">
                      {pct}%
                    </td>
                    <td className="py-2.5 px-3 text-xs text-[#1f2a37] dark:text-[#eceff3] truncate max-w-[200px]">
                      {largestInMonth
                        ? `${largestInMonth.name} (${formatCurrency(largestInMonth.amount)} د)`
                        : '—'}
                    </td>
                  </tr>
                );
              })}

              {undatedRows.length > 0 && (
                <tr className="bg-amber-500/5 font-semibold">
                  <td className="py-2.5 px-3 text-center text-[#6b7280]">—</td>
                  <td className="py-2.5 px-3 font-bold text-amber-800 dark:text-amber-300">
                    بلا تاريخ
                  </td>
                  <td className="py-2.5 px-3 font-mono font-bold text-left tabular-nums">
                    {formatCurrency(undatedTotal)}
                  </td>
                  <td className="py-2.5 px-3 font-mono text-center tabular-nums">
                    {undatedRows.length}
                  </td>
                  <td className="py-2.5 px-3 text-left text-[#6b7280]">—</td>
                  <td className="py-2.5 px-3 font-mono text-center tabular-nums">
                    {grandTotal > 0 ? ((undatedTotal / grandTotal) * 100).toFixed(1) : '0.0'}%
                  </td>
                  <td className="py-2.5 px-3 text-xs text-[#6b7280]">مشمولة بالإجمالي العام</td>
                </tr>
              )}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-[#8a5a2b] bg-[#8a5a2b]/10 font-black text-xs sm:text-sm">
                <td className="py-3 px-3" />
                <td className="py-3 px-3">الإجمالي</td>
                <td className="py-3 px-3 font-mono text-left tabular-nums">
                  {formatCurrency(grandTotal)} د
                </td>
                <td className="py-3 px-3 font-mono text-center tabular-nums">
                  {filteredRows.length}
                </td>
                <td className="py-3 px-3" />
                <td className="py-3 px-3 font-mono text-center tabular-nums">100.0%</td>
                <td className="py-3 px-3 text-xs font-bold">
                  {peakMonth ? `أعلى شهر: ${peakMonth} (${formatCurrency(monthMap[peakMonth]?.total || 0)} د)` : ''}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  );
};
