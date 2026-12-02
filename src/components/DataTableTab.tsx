import React, { useState, useMemo } from 'react';
import { RawTransaction, formatCurrency } from '../data/constructionData';
import {
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Printer,
  Info,
  Plus,
  Pencil,
  Trash2,
  FileSpreadsheet,
  Loader2,
} from 'lucide-react';

interface DataTableTabProps {
  filteredRows: RawTransaction[];
  onOpenDetail: (tx: RawTransaction) => void;
  onAddExpense: () => void;
  onEditExpense: (tx: RawTransaction) => void;
  onDeleteExpense: (tx: RawTransaction) => Promise<void> | void;
  onExportExcel: () => Promise<void> | void;
  onRequestAuth: (action: () => void | Promise<void>) => void;
}

type SortKey = 'id' | 'category' | 'name' | 'amount' | 'date' | 'supplier' | 'notes';

export const DataTableTab: React.FC<DataTableTabProps> = ({
  filteredRows,
  onOpenDetail,
  onAddExpense,
  onEditExpense,
  onDeleteExpense,
  onExportExcel,
  onRequestAuth,
}) => {
  const [sortKey, setSortKey] = useState<SortKey>('amount');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(25);
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');
  const [confirmDeleteTx, setConfirmDeleteTx] = useState<RawTransaction | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [exportingXlsx, setExportingXlsx] = useState(false);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDirection('desc');
    }
  };

  const sortedRows = useMemo(() => {
    return [...filteredRows].sort((a, b) => {
      if (sortKey === 'amount') {
        return sortDirection === 'asc' ? a.amount - b.amount : b.amount - a.amount;
      }
      if (sortKey === 'id') {
        return sortDirection === 'asc' ? a.id - b.id : b.id - a.id;
      }
      const aVal = String(a[sortKey] ?? '');
      const bVal = String(b[sortKey] ?? '');
      return sortDirection === 'asc' ? aVal.localeCompare(bVal, 'ar') : bVal.localeCompare(aVal, 'ar');
    });
  }, [filteredRows, sortKey, sortDirection]);

  const totalPages = Math.max(1, Math.ceil(sortedRows.length / pageSize));
  const currentPage = Math.min(page, totalPages - 1);
  const paginatedRows = useMemo(() => {
    const start = currentPage * pageSize;
    return sortedRows.slice(start, start + pageSize);
  }, [sortedRows, currentPage, pageSize]);

  const handleExportCSV = () => {
    const quote = (str: string | number) => `"${String(str ?? '').replace(/"/g, '""')}"`;
    const headers = [
      '#',
      'الفئة',
      'المحور',
      'البند',
      'المبلغ (دينار)',
      'التاريخ',
      'الشهر',
      'المورّد',
      'ملاحظات',
      'ملاحظة التدقيق',
    ];
    const rows = sortedRows.map((r) =>
      [
        r.id,
        quote(r.category),
        quote(r.group),
        quote(r.name),
        r.amount,
        quote(r.date || '—'),
        quote(r.date ? r.date.slice(0, 7) : '—'),
        quote(r.supplier || '—'),
        quote(r.notes || '—'),
        quote(r.auditNote || '—'),
      ].join(',')
    );

    const csvContent = '\uFEFF' + [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `كشف_حساب_بناء_المنزل_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleConfirmDelete = async () => {
    if (!confirmDeleteTx) return;
    setDeleting(true);
    try {
      await onDeleteExpense(confirmDeleteTx);
      setConfirmDeleteTx(null);
    } finally {
      setDeleting(false);
    }
  };

  const handleTriggerExcel = async () => {
    setExportingXlsx(true);
    try {
      await onExportExcel();
    } finally {
      setExportingXlsx(false);
    }
  };

  const totalAmount = useMemo(() => sortedRows.reduce((acc, r) => acc + r.amount, 0), [sortedRows]);

  return (
    <div className="space-y-4 animate-in fade-in duration-200">
      {/* Delete confirmation dialog */}
      {confirmDeleteTx && (
        <div
          className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4"
          onClick={() => setConfirmDeleteTx(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#20252b] border border-[#e5e1d8] dark:border-[#333a42] p-5 shadow-xl text-right"
            onClick={(e) => e.stopPropagation()}
          >
            <h4 className="text-base font-extrabold text-[#1f2a37] dark:text-[#eceff3] mb-2">
              تأكيد حذف المصروف
            </h4>
            <p className="text-sm text-[#6b7280] dark:text-[#9aa3ad] mb-4">
              هل أنت متأكد من حذف بند:{' '}
              <strong className="text-[#1f2a37] dark:text-[#eceff3]">
                {confirmDeleteTx.name} ({formatCurrency(confirmDeleteTx.amount)} د)
              </strong>
              ؟
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteTx(null)}
                className="px-4 py-2 rounded-xl border border-[#e5e1d8] dark:border-[#333a42] text-xs font-bold text-[#6b7280] cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-xl bg-[#b91c1c] hover:bg-[#991b1b] text-white text-xs font-bold cursor-pointer"
              >
                {deleting ? 'جاري الحذف...' : 'تأكيد الحذف'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Top Action Bar */}
      <div className="bg-white dark:bg-[#20252b] border border-[#e5e1d8] dark:border-[#333a42] rounded-2xl p-4 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onAddExpense}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#8a5a2b] hover:bg-[#734a22] active:scale-95 text-white font-bold text-xs sm:text-sm shadow-xs transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>إضافة مصروف</span>
          </button>

          <button
            type="button"
            onClick={handleTriggerExcel}
            disabled={exportingXlsx}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#2f6f62] hover:bg-[#25584e] disabled:opacity-60 active:scale-95 text-white font-bold text-xs sm:text-sm shadow-xs transition cursor-pointer"
          >
            {exportingXlsx ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <FileSpreadsheet className="w-4 h-4" />
            )}
            <span>{exportingXlsx ? 'جاري التنزيل...' : 'تنزيل Excel'}</span>
          </button>

          <button
            type="button"
            onClick={handleExportCSV}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#e5e1d8] dark:border-[#333a42] bg-[#f6f4ef] dark:bg-[#16191d] text-[#1f2a37] dark:text-[#eceff3] font-bold text-xs sm:text-sm hover:bg-gray-100 dark:hover:bg-[#20252b] transition cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>تصدير CSV</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#e5e1d8] dark:border-[#333a42] bg-[#f6f4ef] dark:bg-[#16191d] text-[#1f2a37] dark:text-[#eceff3] font-bold text-xs sm:text-sm hover:bg-gray-100 dark:hover:bg-[#20252b] transition cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>طباعة</span>
          </button>
        </div>

        <div className="flex items-center gap-3">
          <div className="sm:hidden flex items-center border border-[#e5e1d8] dark:border-[#333a42] rounded-xl overflow-hidden text-xs">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`px-2.5 py-1.5 font-bold ${viewMode === 'table' ? 'bg-[#8a5a2b] text-white' : 'text-[#6b7280]'}`}
            >
              جدول
            </button>
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              className={`px-2.5 py-1.5 font-bold ${viewMode === 'cards' ? 'bg-[#8a5a2b] text-white' : 'text-[#6b7280]'}`}
            >
              بطاقات
            </button>
          </div>

          <div className="flex items-center gap-2 text-xs text-[#6b7280] dark:text-[#9aa3ad]">
            <span>عرض:</span>
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(0);
              }}
              className="px-2 py-1 rounded-lg border border-[#e5e1d8] dark:border-[#333a42] bg-[#f6f4ef] dark:bg-[#16191d] text-xs font-bold"
            >
              <option value={25}>25 عملية</option>
              <option value={50}>50 عملية</option>
              <option value={100}>100 عملية</option>
              <option value={10000}>الكل ({sortedRows.length})</option>
            </select>
          </div>

          <span className="text-xs font-semibold text-[#8a5a2b] dark:text-[#d9a066] whitespace-nowrap tabular-nums">
            {sortedRows.length} عملية · {formatCurrency(totalAmount)} د
          </span>
        </div>
      </div>

      {/* Main Table View */}
      {viewMode === 'table' ? (
        <div className="bg-white dark:bg-[#20252b] border border-[#e5e1d8] dark:border-[#333a42] rounded-2xl shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs sm:text-sm border-collapse">
              <thead>
                <tr className="bg-[#f6f4ef] dark:bg-[#16191d] border-b border-[#e5e1d8] dark:border-[#333a42] text-[#6b7280] dark:text-[#9aa3ad] select-none">
                  <th
                    onClick={() => handleSort('category')}
                    className="py-3 px-3 font-semibold cursor-pointer hover:text-[#8a5a2b] whitespace-nowrap"
                  >
                    <div className="flex items-center gap-1">
                      <span>الفئة</span>
                      <ArrowUpDown className="w-3.5 h-3.5" />
                    </div>
                  </th>
                  <th className="py-3 px-3 font-semibold whitespace-nowrap">المحور</th>
                  <th
                    onClick={() => handleSort('name')}
                    className="py-3 px-3 font-semibold cursor-pointer hover:text-[#8a5a2b] whitespace-nowrap"
                  >
                    <div className="flex items-center gap-1">
                      <span>البند</span>
                      <ArrowUpDown className="w-3.5 h-3.5" />
                    </div>
                  </th>
                  <th
                    onClick={() => handleSort('amount')}
                    className="py-3 px-3 font-semibold cursor-pointer hover:text-[#8a5a2b] text-left whitespace-nowrap"
                  >
                    <div className="flex items-center justify-end gap-1">
                      <span>المبلغ (د)</span>
                      <ArrowUpDown className="w-3.5 h-3.5" />
                    </div>
                  </th>
                  <th
                    onClick={() => handleSort('date')}
                    className="py-3 px-3 font-semibold cursor-pointer hover:text-[#8a5a2b] whitespace-nowrap"
                  >
                    <div className="flex items-center gap-1">
                      <span>التاريخ</span>
                      <ArrowUpDown className="w-3.5 h-3.5" />
                    </div>
                  </th>
                  <th className="py-3 px-3 font-semibold whitespace-nowrap">الشهر</th>
                  <th
                    onClick={() => handleSort('supplier')}
                    className="py-3 px-3 font-semibold cursor-pointer hover:text-[#8a5a2b] whitespace-nowrap"
                  >
                    <div className="flex items-center gap-1">
                      <span>المورّد</span>
                      <ArrowUpDown className="w-3.5 h-3.5" />
                    </div>
                  </th>
                  <th className="py-3 px-3 font-semibold whitespace-nowrap">ملاحظات</th>
                  <th className="py-3 px-3 font-semibold whitespace-nowrap">ملاحظة التدقيق</th>
                  <th className="no-print py-3 px-2 font-semibold text-center whitespace-nowrap">إجراء</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e5e1d8]/60 dark:divide-[#333a42]/60">
                {paginatedRows.map((r) => (
                  <tr
                    key={r.id}
                    onClick={() => onOpenDetail(r)}
                    className="hover:bg-[#f6f4ef]/80 dark:hover:bg-[#16191d]/80 cursor-pointer transition active:bg-[#8a5a2b]/10"
                  >
                    <td className="py-2.5 px-3 whitespace-nowrap font-medium text-[#2f6f62] dark:text-[#5cc2ae]">
                      {r.category}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap text-xs text-[#6b7280] dark:text-[#9aa3ad]">
                      {r.group}
                    </td>
                    <td className="py-2.5 px-3 font-semibold text-[#1f2a37] dark:text-[#eceff3]">
                      {r.name}
                    </td>
                    <td className="py-2.5 px-3 font-mono font-bold text-[#8a5a2b] dark:text-[#d9a066] text-left whitespace-nowrap tabular-nums">
                      {formatCurrency(r.amount)}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-xs text-[#6b7280] dark:text-[#9aa3ad] whitespace-nowrap tabular-nums">
                      {r.date || '—'}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-xs text-[#6b7280] dark:text-[#9aa3ad] whitespace-nowrap tabular-nums">
                      {r.date ? r.date.slice(0, 7) : '—'}
                    </td>
                    <td className="py-2.5 px-3 text-[#6b7280] dark:text-[#9aa3ad] whitespace-nowrap">
                      {r.supplier || '—'}
                    </td>
                    <td className="py-2.5 px-3 text-[#6b7280] dark:text-[#9aa3ad] max-w-[200px] truncate">
                      {r.notes || '—'}
                    </td>
                    <td className="py-2.5 px-3 text-xs text-amber-700 dark:text-amber-400 whitespace-nowrap">
                      {r.auditNote ? (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/10 border border-amber-500/20">
                          <Info className="w-3 h-3" />
                          {r.auditNote}
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td
                      className="no-print py-2.5 px-2 text-center whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          title="تعديل المصروف"
                          onClick={() => onEditExpense(r)}
                          className="p-1.5 rounded-lg text-[#8a5a2b] dark:text-[#d9a066] hover:bg-[#8a5a2b]/10 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          title="حذف المصروف"
                          onClick={() => onRequestAuth(() => setConfirmDeleteTx(r))}
                          className="p-1.5 rounded-lg text-[#b91c1c] dark:text-red-400 hover:bg-red-500/10 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="space-y-2.5 sm:hidden">
          {paginatedRows.map((r) => (
            <div
              key={r.id}
              onClick={() => onOpenDetail(r)}
              className="p-3.5 rounded-2xl bg-white dark:bg-[#20252b] border border-[#e5e1d8] dark:border-[#333a42] shadow-xs active:bg-[#8a5a2b]/10 transition"
            >
              <div className="flex items-start justify-between gap-2 mb-1.5">
                <span className="text-xs font-bold text-[#2f6f62] dark:text-[#5cc2ae] px-2 py-0.5 rounded-md bg-[#2f6f62]/10">
                  {r.category}
                </span>
                <span className="font-mono font-bold text-base text-[#8a5a2b] dark:text-[#d9a066] tabular-nums">
                  {formatCurrency(r.amount)} د
                </span>
              </div>
              <h4 className="font-bold text-sm text-[#1f2a37] dark:text-[#eceff3] mb-1">{r.name}</h4>
              <div className="flex items-center justify-between text-xs text-[#6b7280] dark:text-[#9aa3ad]">
                <span>التاريخ: {r.date || 'غير مسجل'}</span>
                {r.supplier && <span>المورد: {r.supplier}</span>}
              </div>
              {r.notes && (
                <p className="text-xs text-[#6b7280] dark:text-[#9aa3ad] mt-1 pt-1 border-t border-gray-100 dark:border-gray-800">
                  {r.notes}
                </p>
              )}
              <div
                className="flex items-center justify-end gap-2 mt-2 pt-2 border-t border-gray-100 dark:border-gray-800"
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  onClick={() => onEditExpense(r)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#8a5a2b]/10 text-[#8a5a2b] dark:text-[#d9a066] text-xs font-bold cursor-pointer"
                >
                  <Pencil className="w-3 h-3" />
                  <span>تعديل</span>
                </button>
                <button
                  type="button"
                  onClick={() => onRequestAuth(() => setConfirmDeleteTx(r))}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-500/10 text-[#b91c1c] dark:text-red-400 text-xs font-bold cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>حذف</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Pagination Footer */}
      <div className="flex items-center justify-between p-4 rounded-2xl bg-white dark:bg-[#20252b] border border-[#e5e1d8] dark:border-[#333a42] shadow-xs text-xs sm:text-sm">
        <div className="text-[#6b7280] dark:text-[#9aa3ad]">
          صفحة <strong className="text-[#1f2a37] dark:text-[#eceff3]">{currentPage + 1}</strong> من{' '}
          <strong className="text-[#1f2a37] dark:text-[#eceff3]">{totalPages}</strong>
          <span className="hidden sm:inline"> ({sortedRows.length} إجمالي العمليات)</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPage((p) => Math.max(0, p - 1))}
            disabled={currentPage === 0}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-[#e5e1d8] dark:border-[#333a42] bg-[#f6f4ef] dark:bg-[#16191d] font-bold disabled:opacity-40 disabled:cursor-not-allowed hover:bg-gray-100 dark:hover:bg-[#20252b] transition cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
            <span>السابق</span>
          </button>

          <button
            type="button"
            onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
            disabled={currentPage >= totalPages - 1}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-[#e5e1d8] dark:border-[#333a42] bg-[#f6f4ef] dark:bg-[#16191d] font-bold disabled:opacity-40 disabled:cursor-not-allowed hover:bg-gray-100 dark:hover:bg-[#20252b] transition cursor-pointer"
          >
            <span>التالي</span>
            <ChevronLeft className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
