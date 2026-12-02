import React from 'react';
import { RawTransaction, formatCurrency } from '../data/constructionData';
import { OfficialStamp } from './OfficialStamp';
import { X, Calendar, DollarSign, Layers, Building, Tag, Info, Check, Copy } from 'lucide-react';

interface TransactionDetailModalProps {
  transaction: RawTransaction | null;
  onClose: () => void;
  onFilterCategory?: (catIndex: number) => void;
}

export const TransactionDetailModal: React.FC<TransactionDetailModalProps> = ({
  transaction,
  onClose,
  onFilterCategory,
}) => {
  const [copied, setCopied] = React.useState(false);

  if (!transaction) return null;

  const handleCopy = () => {
    const text = `عملية #${transaction.id}: ${transaction.name}\nالمبلغ: ${formatCurrency(transaction.amount)} دينار\nالفئة: ${transaction.category} (${transaction.group})\nالتاريخ: ${transaction.date || 'غير مسجل'}\nالمورد: ${transaction.supplier || '—'}\nملاحظات: ${transaction.notes || '—'}`;
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs p-0 sm:p-4 animate-in fade-in"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-lg bg-white dark:bg-[#20252b] rounded-t-3xl sm:rounded-2xl border-t sm:border border-[#e5e1d8] dark:border-[#333a42] shadow-2xl overflow-hidden text-right max-h-[85vh] flex flex-col animate-in slide-in-from-bottom duration-200"
      >
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-[#e5e1d8] dark:border-[#333a42] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-xl bg-[#8a5a2b]/10 text-[#8a5a2b] dark:text-[#d9a066] flex items-center justify-center font-bold text-xs">
              #{transaction.id}
            </span>
            <div>
              <h3 className="text-sm sm:text-base font-bold text-[#1f2a37] dark:text-[#eceff3] truncate max-w-[220px] sm:max-w-xs">
                {transaction.name}
              </h3>
              <span className="text-xs text-[#6b7280] dark:text-[#9aa3ad]">تفاصيل سند الصرف</span>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-[#16191d] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Amount Hero */}
        <div className="p-5 bg-[#f6f4ef]/60 dark:bg-[#16191d]/60 border-b border-[#e5e1d8] dark:border-[#333a42] text-center">
          <div className="text-xs text-[#6b7280] dark:text-[#9aa3ad] mb-1">المبلغ المسجل في أوراق الحساب</div>
          <div className="text-2xl sm:text-3xl font-black text-[#8a5a2b] dark:text-[#d9a066]">
            {formatCurrency(transaction.amount)} <span className="text-sm font-bold">دينار أردني</span>
          </div>
        </div>

        {/* Content details list */}
        <div className="p-5 space-y-3.5 overflow-y-auto">
          <div className="flex items-center justify-between py-2 border-b border-[#e5e1d8]/50 dark:border-[#333a42]/50 text-xs sm:text-sm">
            <span className="text-[#6b7280] dark:text-[#9aa3ad] flex items-center gap-1.5">
              <Layers className="w-4 h-4 text-[#8a5a2b]" />
              <span>الفئة الرئيسية:</span>
            </span>
            <div className="flex items-center gap-2">
              <span className="font-bold text-[#1f2a37] dark:text-[#eceff3]">
                {transaction.category}
              </span>
              {onFilterCategory && (
                <button
                  onClick={() => {
                    onFilterCategory(transaction.catIndex);
                    onClose();
                  }}
                  className="text-[11px] font-bold text-[#2f6f62] dark:text-[#5cc2ae] hover:underline cursor-pointer"
                >
                  (تصفية الفئة)
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between py-2 border-b border-[#e5e1d8]/50 dark:border-[#333a42]/50 text-xs sm:text-sm">
            <span className="text-[#6b7280] dark:text-[#9aa3ad] flex items-center gap-1.5">
              <Building className="w-4 h-4 text-[#2f6f62]" />
              <span>المحور الإنشائي:</span>
            </span>
            <span className="font-bold text-[#1f2a37] dark:text-[#eceff3]">
              {transaction.group}
            </span>
          </div>

          <div className="flex items-center justify-between py-2 border-b border-[#e5e1d8]/50 dark:border-[#333a42]/50 text-xs sm:text-sm">
            <span className="text-[#6b7280] dark:text-[#9aa3ad] flex items-center gap-1.5">
              <Calendar className="w-4 h-4 text-[#c0792b]" />
              <span>تاريخ الصرف:</span>
            </span>
            <span className="font-mono font-bold text-[#1f2a37] dark:text-[#eceff3]">
              {transaction.date || 'غير مسجَّل (مشمول بالإجماليات)'}
            </span>
          </div>

          <div className="flex items-center justify-between py-2 border-b border-[#e5e1d8]/50 dark:border-[#333a42]/50 text-xs sm:text-sm">
            <span className="text-[#6b7280] dark:text-[#9aa3ad] flex items-center gap-1.5">
              <Tag className="w-4 h-4 text-[#4b6cb7]" />
              <span>المورّد / المستفيد:</span>
            </span>
            <span className="font-bold text-[#1f2a37] dark:text-[#eceff3]">
              {transaction.supplier || '—'}
            </span>
          </div>

          {transaction.notes && (
            <div className="py-2 border-b border-[#e5e1d8]/50 dark:border-[#333a42]/50 text-xs sm:text-sm">
              <span className="text-[#6b7280] dark:text-[#9aa3ad] block mb-1">ملاحظات المسودة:</span>
              <p className="p-2.5 rounded-xl bg-gray-50 dark:bg-[#16191d] text-[#1f2a37] dark:text-[#eceff3] leading-relaxed">
                {transaction.notes}
              </p>
            </div>
          )}

          {transaction.auditNote && (
            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-900 dark:text-amber-200 text-xs flex items-start gap-2">
              <Info className="w-4 h-4 flex-shrink-0 mt-0.5 text-amber-600" />
              <div>
                <strong>ملاحظة المعالجة والتدقيق:</strong> {transaction.auditNote}
              </div>
            </div>
          )}

          {/* Official Endorsement Stamp Block */}
          <div className="pt-2 flex items-center justify-between p-3 rounded-xl bg-gray-50 dark:bg-[#16191d]/60 border border-[#e5e1d8] dark:border-[#333a42] overflow-hidden">
            <div>
              <div className="text-xs font-bold text-[#1f2a37] dark:text-[#eceff3]">
                سند صرف معتمد وموثق
              </div>
              <div className="text-[11px] text-[#6b7280] dark:text-[#9aa3ad]">
                المشرف العام: د. سامر محمود عبدالله المناصرة
              </div>
            </div>
            <div className="relative -my-3 -ml-2">
              <OfficialStamp size="sm" color="blue" rotate={-8} showSignature={true} />
            </div>
          </div>
        </div>

        {/* Footer actions */}
        <div className="p-4 border-t border-[#e5e1d8] dark:border-[#333a42] bg-[#f6f4ef]/40 dark:bg-[#16191d]/40 flex items-center justify-between gap-3">
          <button
            onClick={handleCopy}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-[#e5e1d8] dark:border-[#333a42] bg-white dark:bg-[#20252b] text-xs font-bold text-[#1f2a37] dark:text-[#eceff3] hover:bg-gray-100 dark:hover:bg-[#16191d] transition cursor-pointer"
          >
            {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
            <span>{copied ? 'تم نسخ التفاصيل' : 'نسخ السجل'}</span>
          </button>

          <button
            onClick={onClose}
            className="flex-1 inline-flex items-center justify-center px-4 py-2.5 rounded-xl bg-[#8a5a2b] hover:bg-[#724a23] active:scale-98 text-xs font-bold text-white shadow-xs transition cursor-pointer"
          >
            إغلاق
          </button>
        </div>
      </div>
    </div>
  );
};
