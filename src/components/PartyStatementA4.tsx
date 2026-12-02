import React, { useMemo, useRef, useState } from 'react';
import {
  formatJOD,
  InvoiceRecord,
  PartyBalanceRecord,
  PartyRecord,
  PaymentRecord,
  SUPERVISOR_NAME,
} from '../types/ledger';
import { OfficialStamp } from './OfficialStamp';
import { sendStatementViaWhatsApp } from '../utils/pdfExport';
import { exportPartyStatementToXlsx } from '../utils/excelExport';
import { deleteInvoice, deletePayment } from '../services/ledgerService';
import {
  ArrowRight,
  Printer,
  MessageCircle,
  FileSpreadsheet,
  Plus,
  Pencil,
  Trash2,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Phone,
} from 'lucide-react';
import { ModalMode } from './EntryModal';

interface PartyStatementA4Props {
  party: PartyBalanceRecord;
  invoices: InvoiceRecord[];
  payments: PaymentRecord[];
  loading: boolean;
  error: string | null;
  actionToken?: string | null;
  onBack: () => void;
  onOpenModal: (mode: ModalMode) => void;
  onRefresh: () => Promise<void>;
  onRequestAuth: (action: () => void | Promise<void>) => void;
}

export const PartyStatementA4: React.FC<PartyStatementA4Props> = ({
  party,
  invoices,
  payments,
  loading,
  error,
  actionToken,
  onBack,
  onOpenModal,
  onRefresh,
  onRequestAuth,
}) => {
  const statementRef = useRef<HTMLDivElement>(null);
  const [sendingWhatsApp, setSendingWhatsApp] = useState(false);
  const [exportingExcel, setExportingExcel] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'info' | 'error'; text: string } | null>(
    null
  );
  const [confirmDelete, setConfirmDelete] = useState<
    { kind: 'invoice' | 'payment'; id: string; label: string } | null
  >(null);
  const [deleting, setDeleting] = useState(false);

  const today = new Date().toISOString().slice(0, 10);
  const statementNumber = useMemo(() => {
    const compactDate = today.replace(/-/g, '');
    const idTail = party.partyId.replace(/[^a-zA-Z0-9]/g, '').slice(-4).toUpperCase() || '0001';
    return `STMT-${compactDate}-${idTail}`;
  }, [party.partyId, today]);

  // Compute totals from live tables as well as party_balances so edits are 100% consistent
  const totalInvoices = useMemo(() => {
    if (loading) return party.totalInvoices;
    if (invoices.length === 0 && payments.length === 0 && party.totalInvoices > 0) {
      return party.totalInvoices;
    }
    return invoices.reduce((sum, item) => sum + item.amount, 0);
  }, [invoices, payments.length, loading, party.totalInvoices]);

  const totalPaid = useMemo(() => {
    if (loading) return party.totalPaid;
    if (invoices.length === 0 && payments.length === 0 && party.totalPaid > 0) {
      return party.totalPaid;
    }
    return payments.reduce((sum, item) => sum + item.amount, 0);
  }, [payments, invoices.length, loading, party.totalPaid]);

  const balance = useMemo(() => {
    if (loading) return party.balance;
    return totalInvoices - totalPaid;
  }, [loading, party.balance, totalInvoices, totalPaid]);

  const hasDebt = balance > 0.0005;

  const handlePrint = () => {
    window.print();
  };

  const handleWhatsAppShare = async () => {
    if (!statementRef.current) return;
    setFeedback(null);
    setSendingWhatsApp(true);

    try {
      const liveParty: PartyBalanceRecord = {
        ...party,
        totalInvoices,
        totalPaid,
        balance,
      };
      const result = await sendStatementViaWhatsApp(statementRef.current, liveParty);
      if (result.mode === 'shared') {
        setFeedback({ type: 'success', text: 'تم تجهيز ملف الكشف وفتح قائمة المشاركة بنجاح.' });
      } else if (result.mode === 'fallback_wa') {
        setFeedback({
          type: 'info',
          text: result.hasPhone
            ? 'تم تنزيل ملف PDF وفتح محادثة واتساب برقم الطرف لإرفاقه مباشرة.'
            : 'تم تنزيل ملف PDF وفتح واتساب (لا يوجد رقم هاتف مخزن لهذا الطرف، يمكنك اختيار جهة الاتصال من واتساب).',
        });
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'تعذر إنشاء ملف PDF للمشاركة عبر واتساب.',
      });
    } finally {
      setSendingWhatsApp(false);
    }
  };

  const handleDownloadExcel = async () => {
    setFeedback(null);
    setExportingExcel(true);
    try {
      const liveParty: PartyBalanceRecord = {
        ...party,
        totalInvoices,
        totalPaid,
        balance,
      };
      await exportPartyStatementToXlsx(liveParty, invoices, payments);
      setFeedback({ type: 'success', text: `تم تنزيل ملف Excel لكشف حساب ${party.name}.` });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'تعذر تنزيل ملف Excel.',
      });
    } finally {
      setExportingExcel(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDelete) return;
    setDeleting(true);
    try {
      if (confirmDelete.kind === 'invoice') {
        await deleteInvoice(confirmDelete.id, actionToken);
      } else {
        await deletePayment(confirmDelete.id, actionToken);
      }
      setConfirmDelete(null);
      await onRefresh();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'تعذر حذف السجل.',
      });
    } finally {
      setDeleting(false);
    }
  };

  const partyAsRecord: PartyRecord = {
    id: party.partyId,
    name: party.name,
    phone: party.phone,
    notes: party.notes,
  };

  return (
    <div className="space-y-4">
      {/* Action Toolbar (Hidden in print) */}
      <div className="no-print bg-white dark:bg-[#20252b] border border-[#e5e1d8] dark:border-[#333a42] rounded-2xl p-3.5 sm:p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[42px] rounded-xl border border-[#e5e1d8] dark:border-[#333a42] bg-[#f6f4ef] dark:bg-[#16191d] text-xs sm:text-sm font-bold text-[#1f2a37] dark:text-[#eceff3] hover:bg-[#e5e1d8]/60 dark:hover:bg-[#2a313a] transition cursor-pointer whitespace-nowrap"
            >
              <ArrowRight className="w-4 h-4" />
              <span>القائمة الرئيسية</span>
            </button>

            <button
              type="button"
              onClick={handleWhatsAppShare}
              disabled={loading || sendingWhatsApp}
              className="inline-flex items-center gap-2 px-4 py-2 min-h-[42px] rounded-xl bg-[#15803d] hover:bg-[#166534] disabled:opacity-60 text-white text-xs sm:text-sm font-bold transition cursor-pointer whitespace-nowrap"
            >
              {sendingWhatsApp ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <MessageCircle className="w-4 h-4" />
              )}
              <span>{sendingWhatsApp ? 'جاري تجهيز PDF...' : 'إرسال واتساب'}</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadExcel}
              disabled={loading || exportingExcel}
              className="inline-flex items-center gap-2 px-4 py-2 min-h-[42px] rounded-xl bg-[#2f6f62] hover:bg-[#25584e] disabled:opacity-60 text-white text-xs sm:text-sm font-bold transition cursor-pointer whitespace-nowrap"
            >
              {exportingExcel ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <FileSpreadsheet className="w-4 h-4" />
              )}
              <span>{exportingExcel ? 'جاري التنزيل...' : 'تنزيل Excel'}</span>
            </button>

            <button
              type="button"
              onClick={handlePrint}
              disabled={loading}
              className="inline-flex items-center gap-2 px-4 py-2 min-h-[42px] rounded-xl bg-[#8a5a2b] hover:bg-[#734a22] disabled:opacity-60 text-white text-xs sm:text-sm font-bold transition cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-4 h-4" />
              <span>طباعة / حفظ PDF</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onOpenModal({ type: 'invoice', defaultPartyId: party.partyId })}
              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl border border-[#8a5a2b]/30 bg-[#8a5a2b]/10 text-[#8a5a2b] dark:text-[#d9a066] hover:bg-[#8a5a2b]/20 text-xs font-bold transition cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>فاتورة جديدة</span>
            </button>

            <button
              type="button"
              onClick={() => onOpenModal({ type: 'payment', defaultPartyId: party.partyId })}
              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl border border-[#15803d]/30 bg-[#15803d]/10 text-[#15803d] dark:text-emerald-400 hover:bg-[#15803d]/20 text-xs font-bold transition cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>دفعة جديدة</span>
            </button>

            <button
              type="button"
              onClick={() => onOpenModal({ type: 'party', item: partyAsRecord })}
              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl border border-[#e5e1d8] dark:border-[#333a42] text-[#6b7280] dark:text-[#9aa3ad] hover:text-[#1f2a37] dark:hover:text-[#eceff3] text-xs font-bold transition cursor-pointer whitespace-nowrap"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>تعديل الطرف</span>
            </button>
          </div>
        </div>

        {feedback && (
          <div
            className={`mt-3 flex items-center gap-2 p-3 rounded-xl text-xs sm:text-sm font-semibold border ${
              feedback.type === 'error'
                ? 'bg-[#fef2f2] border-[#fecaca] text-[#b91c1c] dark:bg-red-950/40 dark:border-red-800/50 dark:text-red-300'
                : feedback.type === 'success'
                ? 'bg-[#f0fdf4] border-[#bbf7d0] text-[#15803d] dark:bg-emerald-950/40 dark:border-emerald-800/50 dark:text-emerald-300'
                : 'bg-[#fffbeb] border-[#fde68a] text-[#92400e] dark:bg-amber-950/40 dark:border-amber-800/50 dark:text-amber-200'
            }`}
          >
            {feedback.type === 'error' ? (
              <AlertCircle className="w-4 h-4 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        {error && (
          <div className="mt-3 flex items-center gap-2 p-3 rounded-xl bg-[#fef2f2] border border-[#fecaca] text-xs sm:text-sm font-semibold text-[#b91c1c]">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}
      </div>

      {/* Delete confirmation dialog */}
      {confirmDelete && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#20252b] border border-[#e5e1d8] dark:border-[#333a42] p-5 shadow-xl text-right">
            <h4 className="text-base font-extrabold text-[#1f2a37] dark:text-[#eceff3] mb-2">
              تأكيد الحذف
            </h4>
            <p className="text-sm text-[#6b7280] dark:text-[#9aa3ad] mb-4">
              هل أنت متأكد من حذف {confirmDelete.kind === 'invoice' ? 'الفاتورة' : 'الدفعة'}:{' '}
              <strong className="text-[#1f2a37] dark:text-[#eceff3]">{confirmDelete.label}</strong>؟
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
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

      {/* Official A4 Statement Sheet (Strict Hex Colors for html2canvas & A4 Print) */}
      <div className="w-full overflow-x-auto pb-4">
        <div
          id="a4-statement-sheet"
          ref={statementRef}
          className="print-only-container mx-auto w-full max-w-[210mm] bg-[#ffffff] text-[#1f2a37] border border-[#e5e1d8] rounded-xl sm:rounded-2xl p-5 sm:p-10 shadow-sm print:shadow-none print:border-none print:rounded-none"
        >
          {/* Official Header (الترويسة الرسمية) */}
          <div className="border-b-4 border-double border-[#8a5a2b] pb-5 mb-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1.5 flex-1">
                <div className="text-xs font-bold text-[#8a5a2b]">
                  كشف حساب رسمي وفواتير بناء المنزل
                </div>
                <h2 className="text-xl sm:text-2xl font-black text-[#1f2a37]">
                  {SUPERVISOR_NAME}
                </h2>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs sm:text-sm text-[#4b5563]">
                  <span>
                    اسم الطرف: <strong className="text-[#1f2a37]">{party.name}</strong>
                  </span>
                  {party.phone && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 dir-ltr">
                        <Phone className="w-3.5 h-3.5 text-[#8a5a2b]" />
                        <strong className="text-[#1f2a37] tabular-nums">{party.phone}</strong>
                      </span>
                    </>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#6b7280] pt-0.5">
                  <span>
                    التاريخ: <strong className="text-[#1f2a37] tabular-nums">{today}</strong>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    رقم الكشف:{' '}
                    <strong className="text-[#1f2a37] font-mono tabular-nums">
                      {statementNumber}
                    </strong>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>العملة: الدينار الأردني</span>
                </div>
              </div>

              <div className="shrink-0 self-center sm:self-auto">
                <OfficialStamp size="sm" color="blue" rotate={-5} showSignature={false} />
              </div>
            </div>
          </div>

          {loading ? (
            <div className="py-16 flex flex-col items-center justify-center gap-3 text-[#6b7280]">
              <Loader2 className="w-7 h-7 animate-spin text-[#8a5a2b]" />
              <span className="text-sm font-bold">جاري تحميل كشف الحساب تلقائياً...</span>
            </div>
          ) : (
            <div className="space-y-6">
              {/* أ) أول شيء وبخط كبير: الدين المتبقي */}
              <div
                className="print-avoid-break rounded-xl border p-5 sm:p-6 text-center"
                style={{
                  backgroundColor: hasDebt ? '#fef2f2' : '#f0fdf4',
                  borderColor: hasDebt ? '#fecaca' : '#bbf7d0',
                }}
              >
                <div
                  className="text-sm sm:text-base font-extrabold mb-1"
                  style={{ color: hasDebt ? '#991b1b' : '#166534' }}
                >
                  {hasDebt ? 'الدين المتبقي على الطرف' : 'الرصيد المتبقي (مسدد بالكامل)'}
                </div>
                <div
                  className="text-3xl sm:text-5xl font-black tabular-nums tracking-tight"
                  style={{ color: hasDebt ? '#b91c1c' : '#15803d' }}
                >
                  {formatJOD(balance)}{' '}
                  <span className="text-lg sm:text-2xl font-bold">دينار</span>
                </div>
                <div
                  className="text-xs sm:text-sm font-bold mt-2"
                  style={{ color: hasDebt ? '#b91c1c' : '#15803d' }}
                >
                  {hasDebt
                    ? 'الحالة: عليه دين قيد السداد'
                    : balance < -0.0005
                    ? 'الحالة: مسدد بالكامل (رصيد دائن زائد)'
                    : 'الحالة: مسدد بالكامل — لا توجد ذمة متبقية'}
                </div>
              </div>

              {/* ب) ملخص: إجمالي الفواتير، إجمالي المدفوع، المتبقي */}
              <div className="print-avoid-break grid grid-cols-1 sm:grid-cols-3 gap-3 border border-[#e5e1d8] rounded-xl p-4 bg-[#f6f4ef]">
                <div className="text-center sm:text-right sm:border-l sm:border-[#e5e1d8] sm:pl-3">
                  <div className="text-xs font-bold text-[#6b7280] mb-1">إجمالي الفواتير</div>
                  <div className="text-lg sm:text-xl font-black text-[#1f2a37] tabular-nums">
                    {formatJOD(totalInvoices)} <span className="text-xs font-semibold">دينار</span>
                  </div>
                </div>

                <div className="text-center sm:text-right sm:border-l sm:border-[#e5e1d8] sm:pl-3">
                  <div className="text-xs font-bold text-[#15803d] mb-1">إجمالي المدفوع</div>
                  <div className="text-lg sm:text-xl font-black text-[#15803d] tabular-nums">
                    {formatJOD(totalPaid)} <span className="text-xs font-semibold">دينار</span>
                  </div>
                </div>

                <div className="text-center sm:text-right">
                  <div
                    className="text-xs font-bold mb-1"
                    style={{ color: hasDebt ? '#b91c1c' : '#15803d' }}
                  >
                    المتبقي
                  </div>
                  <div
                    className="text-lg sm:text-xl font-black tabular-nums"
                    style={{ color: hasDebt ? '#b91c1c' : '#15803d' }}
                  >
                    {formatJOD(balance)} <span className="text-xs font-semibold">دينار</span>
                  </div>
                </div>
              </div>

              {/* ج) جدول الفواتير (التاريخ، البيان، المبلغ، رقم المستند) */}
              <div>
                <div className="flex items-center justify-between mb-2.5">
                  <h3 className="text-sm sm:text-base font-extrabold text-[#1f2a37]">
                    جدول الفواتير ({invoices.length})
                  </h3>
                </div>

                <div className="overflow-x-auto border border-[#e5e1d8] rounded-xl">
                  <table className="w-full text-right text-xs sm:text-sm border-collapse">
                    <thead>
                      <tr className="bg-[#f6f4ef] border-b border-[#e5e1d8] text-[#1f2a37]">
                        <th className="py-2.5 px-3 font-bold whitespace-nowrap border-l border-[#e5e1d8]">
                          التاريخ
                        </th>
                        <th className="py-2.5 px-3 font-bold border-l border-[#e5e1d8]">
                          البيان
                        </th>
                        <th className="py-2.5 px-3 font-bold whitespace-nowrap border-l border-[#e5e1d8] text-left">
                          المبلغ (دينار)
                        </th>
                        <th className="py-2.5 px-3 font-bold whitespace-nowrap">رقم المستند</th>
                        <th
                          data-html2canvas-ignore="true"
                          className="no-print py-2.5 px-2 font-bold text-center w-20"
                        >
                          إجراء
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#e5e1d8]">
                      {invoices.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-6 px-3 text-center text-xs text-[#6b7280]">
                            لا توجد فواتير مسجلة لهذا الطرف حتى الآن.
                          </td>
                        </tr>
                      ) : (
                        invoices.map((inv) => (
                          <tr key={inv.id} className="bg-[#ffffff]">
                            <td className="py-2 px-3 whitespace-nowrap font-mono text-xs text-[#4b5563] border-l border-[#e5e1d8] tabular-nums">
                              {inv.date || '—'}
                            </td>
                            <td className="py-2 px-3 font-semibold text-[#1f2a37] border-l border-[#e5e1d8]">
                              {inv.description || '—'}
                            </td>
                            <td className="py-2 px-3 whitespace-nowrap font-mono font-bold text-[#1f2a37] text-left border-l border-[#e5e1d8] tabular-nums">
                              {formatJOD(inv.amount)}
                            </td>
                            <td className="py-2 px-3 whitespace-nowrap font-mono text-xs text-[#4b5563]">
                              {inv.docNumber || '—'}
                            </td>
                            <td
                              data-html2canvas-ignore="true"
                              className="no-print py-2 px-2 text-center whitespace-nowrap"
                            >
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  title="تعديل الفاتورة"
                                  onClick={() => onOpenModal({ type: 'invoice', item: inv })}
                                  className="p-1.5 rounded-lg text-[#8a5a2b] hover:bg-[#f6f4ef] cursor-pointer"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  title="حذف الفاتورة"
                                  onClick={() =>
                                    onRequestAuth(() =>
                                      setConfirmDelete({
                                        kind: 'invoice',
                                        id: inv.id,
                                        label: `${inv.description} (${formatJOD(inv.amount)} د)`,
                                      })
                                    )
                                  }
                                  className="p-1.5 rounded-lg text-[#b91c1c] hover:bg-[#fef2f2] cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                    {invoices.length > 0 && (
                      <tfoot>
                        <tr className="bg-[#f6f4ef] border-t-2 border-[#8a5a2b] font-black text-xs sm:text-sm">
                          <td colSpan={2} className="py-2.5 px-3 border-l border-[#e5e1d8]">
                            مجموع الفواتير
                          </td>
                          <td className="py-2.5 px-3 text-left font-mono text-[#1f2a37] border-l border-[#e5e1d8] tabular-nums whitespace-nowrap">
                            {formatJOD(totalInvoices)} دينار
                          </td>
                          <td colSpan={2} />
                        </tr>
                      </tfoot>
                    )}
                  </table>
                </div>
              </div>

              {/* د) جدول الدفعات (التاريخ، المبلغ، طريقة الدفع، ملاحظة) */}
              <div>
                <div className="flex items-center justify-between mb-2.5">
                  <h3 className="text-sm sm:text-base font-extrabold text-[#1f2a37]">
                    جدول الدفعات ({payments.length})
                  </h3>
                </div>

                <div className="overflow-x-auto border border-[#e5e1d8] rounded-xl">
                  <table className="w-full text-right text-xs sm:text-sm border-collapse">
                    <thead>
                      <tr className="bg-[#f0fdf4] border-b border-[#bbf7d0] text-[#1f2a37]">
                        <th className="py-2.5 px-3 font-bold whitespace-nowrap border-l border-[#e5e1d8]">
                          التاريخ
                        </th>
                        <th className="py-2.5 px-3 font-bold whitespace-nowrap border-l border-[#e5e1d8] text-left">
                          المبلغ (دينار)
                        </th>
                        <th className="py-2.5 px-3 font-bold whitespace-nowrap border-l border-[#e5e1d8]">
                          طريقة الدفع
                        </th>
                        <th className="py-2.5 px-3 font-bold">ملاحظة</th>
                        <th
                          data-html2canvas-ignore="true"
                          className="no-print py-2.5 px-2 font-bold text-center w-20"
                        >
                          إجراء
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#e5e1d8]">
                      {payments.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-6 px-3 text-center text-xs text-[#6b7280]">
                            لا توجد دفعات مسجلة لهذا الطرف حتى الآن.
                          </td>
                        </tr>
                      ) : (
                        payments.map((pay) => (
                          <tr key={pay.id} className="bg-[#ffffff]">
                            <td className="py-2 px-3 whitespace-nowrap font-mono text-xs text-[#4b5563] border-l border-[#e5e1d8] tabular-nums">
                              {pay.date || '—'}
                            </td>
                            <td className="py-2 px-3 whitespace-nowrap font-mono font-bold text-[#15803d] text-left border-l border-[#e5e1d8] tabular-nums">
                              {formatJOD(pay.amount)}
                            </td>
                            <td className="py-2 px-3 whitespace-nowrap font-semibold text-[#1f2a37] border-l border-[#e5e1d8]">
                              {pay.method || '—'}
                            </td>
                            <td className="py-2 px-3 text-xs text-[#4b5563]">
                              {pay.note || '—'}
                            </td>
                            <td
                              data-html2canvas-ignore="true"
                              className="no-print py-2 px-2 text-center whitespace-nowrap"
                            >
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  title="تعديل الدفعة"
                                  onClick={() => onOpenModal({ type: 'payment', item: pay })}
                                  className="p-1.5 rounded-lg text-[#8a5a2b] hover:bg-[#f6f4ef] cursor-pointer"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  title="حذف الدفعة"
                                  onClick={() =>
                                    onRequestAuth(() =>
                                      setConfirmDelete({
                                        kind: 'payment',
                                        id: pay.id,
                                        label: `${formatJOD(pay.amount)} دينار (${pay.date})`,
                                      })
                                    )
                                  }
                                  className="p-1.5 rounded-lg text-[#b91c1c] hover:bg-[#fef2f2] cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                    {payments.length > 0 && (
                      <tfoot>
                        <tr className="bg-[#f0fdf4] border-t-2 border-[#15803d] font-black text-xs sm:text-sm">
                          <td className="py-2.5 px-3 border-l border-[#e5e1d8]">مجموع الدفعات</td>
                          <td className="py-2.5 px-3 text-left font-mono text-[#15803d] border-l border-[#e5e1d8] tabular-nums whitespace-nowrap">
                            {formatJOD(totalPaid)} دينار
                          </td>
                          <td colSpan={3} />
                        </tr>
                      </tfoot>
                    )}
                  </table>
                </div>
              </div>

              {/* خانة التوقيع بالأسفل (Signature Block) */}
              <div className="print-avoid-break pt-6 mt-5 border-t border-[#e5e1d8]">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-8 items-end text-xs sm:text-sm">
                  <div className="relative text-center sm:text-right">
                    <div className="font-bold text-[#6b7280] mb-1">
                      توقيع وختم المسؤول:
                    </div>
                    <div className="font-black text-[#1f2a37] text-sm sm:text-base">
                      {SUPERVISOR_NAME}
                    </div>
                    <div className="mt-8 border-b border-dashed border-[#8a5a2b] w-56 mx-auto sm:mx-0" />
                    <div className="mt-1 text-[11px] text-[#6b7280]">التوقيع والاعتماد</div>
                    <div className="hidden sm:block absolute -top-2 left-4 pointer-events-none opacity-90">
                      <OfficialStamp size="sm" color="blue" rotate={-8} showSignature={true} />
                    </div>
                  </div>

                  <div className="text-center sm:text-left">
                    <div className="font-bold text-[#6b7280] mb-1">توقيع الطرف / المستلم:</div>
                    <div className="font-extrabold text-[#1f2a37] text-sm sm:text-base">
                      {party.name}
                    </div>
                    <div className="mt-8 border-b border-dashed border-[#9ca3af] w-56 mx-auto sm:mr-auto sm:ml-0" />
                    <div className="mt-1 text-[11px] text-[#6b7280]">
                      التوقيع والتاريخ: ____ / ____ / 202_
                    </div>
                  </div>
                </div>

                <div className="mt-4 text-center text-[10px] leading-tight text-[#9ca3af]">
                  مهند القيسي | محلل نظم وبيانات
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
