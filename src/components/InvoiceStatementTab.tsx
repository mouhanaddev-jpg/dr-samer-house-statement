import React, { useMemo, useState } from 'react';
import { RawTransaction, CATEGORIES, GROUPS, formatCurrency, getCategoryGroup } from '../data/constructionData';
import { OfficialStamp } from './OfficialStamp';
import { Printer, Download, FileText, CheckCircle2, Building2, Stamp, Palette } from 'lucide-react';

interface InvoiceStatementTabProps {
  filteredRows: RawTransaction[];
  selectedCategory: number | null;
  onSelectCategory: (catIndex: number | null) => void;
}

export const InvoiceStatementTab: React.FC<InvoiceStatementTabProps> = ({
  filteredRows,
  selectedCategory,
  onSelectCategory,
}) => {
  const isCategoryMode = selectedCategory !== null;
  const categoryName = isCategoryMode ? CATEGORIES[selectedCategory] : '';

  // Stamp appearance preferences
  const [stampColor, setStampColor] = useState<'blue' | 'emerald' | 'burgundy' | 'brown'>('blue');
  const [stampWithSignature, setStampWithSignature] = useState(true);
  const [showWatermark, setShowWatermark] = useState(true);

  // Sort chronologically (undated at bottom)
  const sortedItems = useMemo(() => {
    return [...filteredRows].sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999'));
  }, [filteredRows]);

  const total = useMemo(() => sortedItems.reduce((acc, r) => acc + r.amount, 0), [sortedItems]);

  // If in all-categories mode, aggregate by category
  const categorySummary = useMemo(() => {
    const map: Record<number, { amount: number; count: number }> = {};
    sortedItems.forEach((r) => {
      if (!map[r.catIndex]) map[r.catIndex] = { amount: 0, count: 0 };
      map[r.catIndex].amount += r.amount;
      map[r.catIndex].count += 1;
    });

    return Object.entries(map)
      .map(([catIdxStr, data]) => {
        const catIdx = Number(catIdxStr);
        return {
          catIndex: catIdx,
          name: CATEGORIES[catIdx],
          group: getCategoryGroup(CATEGORIES[catIdx]),
          amount: data.amount,
          count: data.count,
          percent: total > 0 ? (data.amount / total) * 100 : 0,
        };
      })
      .sort((a, b) => b.amount - a.amount);
  }, [sortedItems, total]);

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-4 animate-in fade-in duration-200">
      {/* Top Controller & Category Picker */}
      <div className="no-print bg-white dark:bg-[#20252b] border border-[#e5e1d8] dark:border-[#333a42] rounded-2xl p-4 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={handlePrint}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#8a5a2b] hover:bg-[#724a23] active:scale-95 text-white font-bold text-xs sm:text-sm shadow-sm transition cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>طباعة الكشف مع الختم / حفظ PDF</span>
          </button>

          {/* Stamp Color Selector */}
          <div className="flex items-center gap-1.5 bg-[#f6f4ef] dark:bg-[#16191d] px-2.5 py-1.5 rounded-xl border border-[#e5e1d8] dark:border-[#333a42] text-xs font-bold">
            <Stamp className="w-3.5 h-3.5 text-[#8a5a2b] dark:text-[#d9a066]" />
            <span className="text-[#6b7280] dark:text-[#9aa3ad]">لون الختم:</span>
            <div className="flex items-center gap-1">
              <button
                onClick={() => setStampColor('blue')}
                title="أزرق حبري كلاسيكي"
                className={`w-5 h-5 rounded-full bg-[#1d4ed8] border-2 transition ${stampColor === 'blue' ? 'border-black dark:border-white scale-110 shadow-xs' : 'border-transparent opacity-60'}`}
              />
              <button
                onClick={() => setStampColor('emerald')}
                title="أخضر زمردي رسمي"
                className={`w-5 h-5 rounded-full bg-[#1b5e4c] border-2 transition ${stampColor === 'emerald' ? 'border-black dark:border-white scale-110 shadow-xs' : 'border-transparent opacity-60'}`}
              />
              <button
                onClick={() => setStampColor('burgundy')}
                title="أحمر عنابي ملكي"
                className={`w-5 h-5 rounded-full bg-[#991b1b] border-2 transition ${stampColor === 'burgundy' ? 'border-black dark:border-white scale-110 shadow-xs' : 'border-transparent opacity-60'}`}
              />
              <button
                onClick={() => setStampColor('brown')}
                title="بني ترابي متناسق"
                className={`w-5 h-5 rounded-full bg-[#8a4b1e] border-2 transition ${stampColor === 'brown' ? 'border-black dark:border-white scale-110 shadow-xs' : 'border-transparent opacity-60'}`}
              />
            </div>
          </div>

          <label className="flex items-center gap-1.5 text-xs text-[#6b7280] dark:text-[#9aa3ad] cursor-pointer">
            <input
              type="checkbox"
              checked={stampWithSignature}
              onChange={(e) => setStampWithSignature(e.target.checked)}
              className="rounded accent-[#8a5a2b]"
            />
            <span>تضمين التوقيع اليدوي</span>
          </label>
        </div>

        <div className="flex items-center gap-2">
          <label className="text-xs font-semibold text-[#6b7280] dark:text-[#9aa3ad]">
            نوع المستند:
          </label>
          <select
            value={selectedCategory === null ? '' : String(selectedCategory)}
            onChange={(e) => {
              const val = e.target.value;
              onSelectCategory(val === '' ? null : Number(val));
            }}
            className="px-3 py-1.5 rounded-xl border border-[#e5e1d8] dark:border-[#333a42] bg-[#f6f4ef] dark:bg-[#16191d] text-xs sm:text-sm font-bold text-[#1f2a37] dark:text-[#eceff3] cursor-pointer"
          >
            <option value="">كشف حساب إجمالي لكافة الفئات</option>
            {CATEGORIES.map((c, i) => (
              <option key={i} value={i}>
                فاتورة تفصيلية: {c}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Printable Invoice / Statement Card Container */}
      <div
        id="invoice-print-area"
        className="print-only-container relative bg-white dark:bg-[#20252b] border border-[#e5e1d8] dark:border-[#333a42] rounded-2xl p-6 sm:p-10 shadow-sm text-right print:border-none print:shadow-none print:p-0 overflow-hidden"
      >
        {/* Subtle Watermark Stamp in Background of Statement */}
        {showWatermark && (
          <div className="absolute inset-0 flex items-center justify-center opacity-[0.035] dark:opacity-[0.045] pointer-events-none select-none z-0">
            <OfficialStamp
              size="lg"
              color={stampColor}
              rotate={-15}
              showSignature={false}
              className="scale-150"
            />
          </div>
        )}

        {/* Official Header */}
        <div className="relative z-10 border-b-4 border-double border-[#8a5a2b] pb-6 mb-6">
          <div className="flex flex-col md:flex-row items-center justify-between gap-4">
            {/* Right side / Center emblem */}
            <div className="text-center md:text-right flex-1">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#8a5a2b]/10 text-[#8a5a2b] dark:text-[#d9a066] text-xs font-bold mb-2 print:border print:border-[#8a5a2b]">
                <Building2 className="w-4 h-4" />
                <span>مشروع بناء المنزل السكني الشخصي</span>
              </div>

              <h2 className="text-xl sm:text-2xl font-black text-[#8a5a2b] dark:text-[#d9a066] tracking-wide mb-1">
                {isCategoryMode ? `فاتورة وكشف تفصيلي — ${categoryName}` : 'كشف حساب إجمالي بفئات بناء المنزل'}
              </h2>

              <div className="text-sm sm:text-base font-bold text-[#1f2a37] dark:text-[#eceff3] mt-1.5">
                المسؤول والمشرف العام:{' '}
                <span className="text-[#8a5a2b] dark:text-[#d9a066]">
                  الدكتور سامر محمود عبدالله المناصرة
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-center md:justify-start gap-2.5 sm:gap-4 text-xs text-[#6b7280] dark:text-[#9aa3ad] mt-2 print:text-black">
                <span>تاريخ إصدار الكشف: <strong>2026-10-31</strong></span>
                <span>•</span>
                <span>العملة: <strong>الدينار الأردني (JOD)</strong></span>
                <span>•</span>
                <span>الرقم المرجعي: <strong>REF-SM-2026/84</strong></span>
              </div>
            </div>

            {/* Corner Official Stamp in Header */}
            <div className="flex-shrink-0 flex items-center justify-center">
              <div className="relative">
                <OfficialStamp
                  size="sm"
                  color={stampColor}
                  rotate={-5}
                  showSignature={false}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Content Table */}
        <div className="relative z-10 overflow-x-auto my-4">
          {isCategoryMode ? (
            /* Category Itemized Breakdown Table */
            <table className="w-full text-right text-xs sm:text-sm border-collapse border border-[#e5e1d8] dark:border-[#333a42] print:border-black">
              <thead>
                <tr className="bg-[#f6f4ef] dark:bg-[#16191d] border-b border-[#e5e1d8] dark:border-[#333a42] text-[#1f2a37] dark:text-[#eceff3] print:bg-gray-100 print:text-black">
                  <th className="py-2.5 px-3 border-l border-[#e5e1d8] dark:border-[#333a42] print:border-black w-12 text-center">#</th>
                  <th className="py-2.5 px-3 border-l border-[#e5e1d8] dark:border-[#333a42] print:border-black">التاريخ</th>
                  <th className="py-2.5 px-3 border-l border-[#e5e1d8] dark:border-[#333a42] print:border-black">بيان البند / العمليات</th>
                  <th className="py-2.5 px-3 border-l border-[#e5e1d8] dark:border-[#333a42] print:border-black">المورّد / المستفيد</th>
                  <th className="py-2.5 px-3 border-l border-[#e5e1d8] dark:border-[#333a42] print:border-black">ملاحظات الصرف والتحويل</th>
                  <th className="py-2.5 px-3 text-left font-bold">المبلغ (دينار)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e5e1d8] dark:divide-[#333a42] print:divide-black">
                {sortedItems.map((r, i) => (
                  <tr key={r.id} className="hover:bg-gray-50/50 dark:hover:bg-[#16191d]/50 print:hover:bg-transparent">
                    <td className="py-2 px-3 border-l border-[#e5e1d8] dark:border-[#333a42] print:border-black text-center text-[#6b7280] dark:text-[#9aa3ad] print:text-black">
                      {i + 1}
                    </td>
                    <td className="py-2 px-3 border-l border-[#e5e1d8] dark:border-[#333a42] print:border-black whitespace-nowrap font-mono text-xs">
                      {r.date || '—'}
                    </td>
                    <td className="py-2 px-3 border-l border-[#e5e1d8] dark:border-[#333a42] print:border-black font-semibold text-[#1f2a37] dark:text-[#eceff3] print:text-black">
                      {r.name}
                    </td>
                    <td className="py-2 px-3 border-l border-[#e5e1d8] dark:border-[#333a42] print:border-black text-[#6b7280] dark:text-[#9aa3ad] print:text-black">
                      {r.supplier || '—'}
                    </td>
                    <td className="py-2 px-3 border-l border-[#e5e1d8] dark:border-[#333a42] print:border-black text-xs text-[#6b7280] dark:text-[#9aa3ad] print:text-black">
                      {r.notes || '—'} {r.auditNote ? `(${r.auditNote})` : ''}
                    </td>
                    <td className="py-2 px-3 text-left font-mono font-bold text-[#8a5a2b] dark:text-[#d9a066] print:text-black whitespace-nowrap">
                      {formatCurrency(r.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-[#8a5a2b]/10 print:bg-gray-200 border-t-2 border-[#8a5a2b] font-black text-sm print:text-black">
                  <td colSpan={5} className="py-3 px-3 border-l border-[#e5e1d8] dark:border-[#333a42] print:border-black">
                    إجمالي فاتورة «{categoryName}» ({sortedItems.length} عملية صرف)
                  </td>
                  <td className="py-3 px-3 text-left font-mono text-base text-[#8a5a2b] dark:text-[#d9a066] print:text-black whitespace-nowrap">
                    {formatCurrency(total)} د
                  </td>
                </tr>
              </tfoot>
            </table>
          ) : (
            /* Summary Statement Table of All Categories */
            <table className="w-full text-right text-xs sm:text-sm border-collapse border border-[#e5e1d8] dark:border-[#333a42] print:border-black">
              <thead>
                <tr className="bg-[#f6f4ef] dark:bg-[#16191d] border-b border-[#e5e1d8] dark:border-[#333a42] text-[#1f2a37] dark:text-[#eceff3] print:bg-gray-100 print:text-black">
                  <th className="py-2.5 px-3 border-l border-[#e5e1d8] dark:border-[#333a42] print:border-black w-12 text-center">#</th>
                  <th className="py-2.5 px-3 border-l border-[#e5e1d8] dark:border-[#333a42] print:border-black">اسم الفئة</th>
                  <th className="py-2.5 px-3 border-l border-[#e5e1d8] dark:border-[#333a42] print:border-black">المحور الإنشائي</th>
                  <th className="py-2.5 px-3 border-l border-[#e5e1d8] dark:border-[#333a42] print:border-black text-center">عدد البنود</th>
                  <th className="py-2.5 px-3 border-l border-[#e5e1d8] dark:border-[#333a42] print:border-black text-left">إجمالي المصروف (دينار)</th>
                  <th className="py-2.5 px-3 text-center">النسبة المئوية</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e5e1d8] dark:divide-[#333a42] print:divide-black">
                {categorySummary.map((c, i) => (
                  <tr key={c.catIndex} className="hover:bg-gray-50/50 dark:hover:bg-[#16191d]/50 print:hover:bg-transparent">
                    <td className="py-2 px-3 border-l border-[#e5e1d8] dark:border-[#333a42] print:border-black text-center text-[#6b7280] dark:text-[#9aa3ad] print:text-black">
                      {i + 1}
                    </td>
                    <td className="py-2 px-3 border-l border-[#e5e1d8] dark:border-[#333a42] print:border-black font-bold text-[#1f2a37] dark:text-[#eceff3] print:text-black">
                      {c.name}
                    </td>
                    <td className="py-2 px-3 border-l border-[#e5e1d8] dark:border-[#333a42] print:border-black text-xs text-[#6b7280] dark:text-[#9aa3ad] print:text-black">
                      {c.group}
                    </td>
                    <td className="py-2 px-3 border-l border-[#e5e1d8] dark:border-[#333a42] print:border-black text-center font-mono">
                      {c.count}
                    </td>
                    <td className="py-2 px-3 border-l border-[#e5e1d8] dark:border-[#333a42] print:border-black text-left font-mono font-bold text-[#8a5a2b] dark:text-[#d9a066] print:text-black">
                      {formatCurrency(c.amount)} د
                    </td>
                    <td className="py-2 px-3 text-center font-mono font-semibold">
                      {c.percent.toFixed(1)}%
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-[#8a5a2b]/10 print:bg-gray-200 border-t-2 border-[#8a5a2b] font-black text-sm print:text-black">
                  <td colSpan={3} className="py-3 px-3 border-l border-[#e5e1d8] dark:border-[#333a42] print:border-black">
                    المجموع الكلي المعتمد (21 ورقة تكلفة)
                  </td>
                  <td className="py-3 px-3 border-l border-[#e5e1d8] dark:border-[#333a42] print:border-black text-center font-mono">
                    {sortedItems.length}
                  </td>
                  <td className="py-3 px-3 border-l border-[#e5e1d8] dark:border-[#333a42] print:border-black text-left font-mono text-base text-[#8a5a2b] dark:text-[#d9a066] print:text-black whitespace-nowrap">
                    {formatCurrency(total)} د
                  </td>
                  <td className="py-3 px-3 text-center font-mono">
                    100%
                  </td>
                </tr>
              </tfoot>
            </table>
          )}
        </div>

        {/* Official Signatures & Official Stamp Overlay Section */}
        <div className="relative z-10 mt-14 pt-8 border-t border-[#e5e1d8] dark:border-[#333a42] print:border-black print:mt-12">
          <div className="flex flex-col sm:flex-row justify-between items-center sm:items-end gap-10 text-xs sm:text-sm">
            {/* Dr. Samer Mahmoud Al-Manasra Stamp & Signature Block */}
            <div className="relative text-center sm:text-right flex-1">
              <div className="text-[#6b7280] dark:text-[#9aa3ad] print:text-black mb-1 font-semibold">
                اعتماد وخاتم وتوقيع المسؤول عن المشروع:
              </div>
              <div className="font-bold text-[#1f2a37] dark:text-[#eceff3] print:text-black text-base sm:text-lg">
                الدكتور سامر محمود عبدالله المناصرة
              </div>
              <div className="text-xs text-[#8a5a2b] dark:text-[#d9a066] print:text-black mt-0.5">
                المشرف العام وصاحب المشروع
              </div>

              {/* The Official Stamp placed realistically over the signature line */}
              <div className="relative mt-2">
                <div className="border-b border-dashed border-[#8a5a2b] w-56 sm:w-64" />
                <div className="absolute -top-14 right-8 sm:right-12 z-20">
                  <OfficialStamp
                    size="md"
                    color={stampColor}
                    rotate={-8}
                    showSignature={stampWithSignature}
                  />
                </div>
              </div>
            </div>

            {/* Financial Auditor Block */}
            <div className="text-center sm:text-left flex-shrink-0">
              <div className="text-[#6b7280] dark:text-[#9aa3ad] print:text-black mb-1 font-semibold">
                توقيع وتدقيق المحاسب المالي:
              </div>
              <div className="font-bold text-[#1f2a37] dark:text-[#eceff3] print:text-black text-base">
                ________________________
              </div>
              <div className="text-xs text-[#6b7280] dark:text-[#9aa3ad] print:text-black mt-0.5">
                التدقيق المالي والمطابقة البنكية
              </div>
              <div className="mt-4 border-b border-dashed border-[#8a5a2b] w-48 sm:w-56" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
