import React, { useEffect, useState } from 'react';
import {
  CATEGORIES,
  getCategoryGroup,
  RawTransaction,
} from '../data/constructionData';
import {
  InvoiceRecord,
  PartyBalanceRecord,
  PartyRecord,
  PaymentRecord,
} from '../types/ledger';
import {
  createExpense,
  createInvoice,
  createParty,
  createPayment,
  updateExpense,
  updateInvoice,
  updateParty,
  updatePayment,
} from '../services/ledgerService';
import { X, Save, AlertCircle } from 'lucide-react';

export type ModalMode =
  | { type: 'party'; item?: PartyRecord }
  | { type: 'invoice'; defaultPartyId?: string; item?: InvoiceRecord }
  | { type: 'payment'; defaultPartyId?: string; item?: PaymentRecord }
  | { type: 'expense'; item?: RawTransaction }
  | null;

interface EntryModalProps {
  mode: ModalMode;
  parties: PartyBalanceRecord[];
  actionToken?: string | null;
  onClose: () => void;
  onSaved: (affectedPartyId?: string) => Promise<void> | void;
}

const PAYMENT_METHODS = ['نقداً', 'تحويل بنكي', 'شيك', 'كليك (CliQ)', 'أخرى'];

export const EntryModal: React.FC<EntryModalProps> = ({
  mode,
  parties,
  actionToken,
  onClose,
  onSaved,
}) => {
  const today = new Date().toISOString().slice(0, 10);

  // Party fields
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [partyNotes, setPartyNotes] = useState('');

  // Invoice / Payment shared fields
  const [partyId, setPartyId] = useState('');
  const [date, setDate] = useState(today);
  const [amount, setAmount] = useState('');

  // Invoice fields
  const [description, setDescription] = useState('');
  const [docNumber, setDocNumber] = useState('');

  // Payment fields
  const [method, setMethod] = useState('نقداً');
  const [note, setNote] = useState('');

  // Expense fields
  const [catIndex, setCatIndex] = useState<number>(0);
  const [expName, setExpName] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expDate, setExpDate] = useState(today);
  const [expSupplier, setExpSupplier] = useState('');
  const [expNotes, setExpNotes] = useState('');
  const [expAuditNote, setExpAuditNote] = useState('');

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!mode) return;
    setErrorMsg(null);
    if (mode.type === 'party') {
      setName(mode.item?.name || '');
      setPhone(mode.item?.phone || '');
      setPartyNotes(mode.item?.notes || '');
    } else if (mode.type === 'invoice') {
      setPartyId(mode.item?.partyId || mode.defaultPartyId || parties[0]?.partyId || '');
      setDate(mode.item?.date || today);
      setAmount(mode.item ? String(mode.item.amount) : '');
      setDescription(mode.item?.description || '');
      setDocNumber(mode.item?.docNumber || '');
    } else if (mode.type === 'payment') {
      setPartyId(mode.item?.partyId || mode.defaultPartyId || parties[0]?.partyId || '');
      setDate(mode.item?.date || today);
      setAmount(mode.item ? String(mode.item.amount) : '');
      setMethod(mode.item?.method || 'نقداً');
      setNote(mode.item?.note || '');
    } else if (mode.type === 'expense') {
      setCatIndex(mode.item?.catIndex ?? 0);
      setExpName(mode.item?.name || '');
      setExpAmount(mode.item ? String(mode.item.amount) : '');
      setExpDate(mode.item ? mode.item.date : today);
      setExpSupplier(mode.item?.supplier || '');
      setExpNotes(mode.item?.notes || '');
      setExpAuditNote(mode.item?.auditNote || '');
    }
  }, [mode]);

  if (!mode) return null;

  const isEdit = Boolean(mode.item);

  const title =
    mode.type === 'party'
      ? isEdit
        ? 'تعديل بيانات الشخص / الطرف'
        : 'إضافة شخص / طرف جديد'
      : mode.type === 'invoice'
      ? isEdit
        ? 'تعديل فاتورة'
        : 'إضافة فاتورة جديدة'
      : mode.type === 'payment'
      ? isEdit
        ? 'تعديل دفعة'
        : 'إضافة دفعة جديدة'
      : isEdit
      ? 'تعديل بند مصروف'
      : 'إضافة مصروف جديد';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSaving(true);

    try {
      if (mode.type === 'party') {
        if (!name.trim()) {
          throw new Error('يرجى إدخال اسم الشخص أو الجهة.');
        }
        if (mode.item) {
          const updated = await updateParty(
            mode.item.id,
            {
              name,
              phone,
              notes: partyNotes,
            },
            actionToken
          );
          await onSaved(updated.id);
        } else {
          const created = await createParty(
            {
              name,
              phone,
              notes: partyNotes,
            },
            actionToken
          );
          await onSaved(created.id);
        }
      } else if (mode.type === 'invoice') {
        const numAmount = Number(amount);
        if (!partyId) throw new Error('يرجى اختيار الشخص.');
        if (!description.trim()) throw new Error('يرجى إدخال البيان.');
        if (!Number.isFinite(numAmount) || numAmount < 0) {
          throw new Error('يرجى إدخال مبلغ صحيح.');
        }
        if (mode.item) {
          await updateInvoice(
            mode.item.id,
            {
              partyId,
              date,
              description,
              amount: numAmount,
              docNumber,
            },
            actionToken
          );
        } else {
          await createInvoice(
            {
              partyId,
              date,
              description,
              amount: numAmount,
              docNumber,
            },
            actionToken
          );
        }
        await onSaved(partyId);
      } else if (mode.type === 'payment') {
        const numAmount = Number(amount);
        if (!partyId) throw new Error('يرجى اختيار الشخص.');
        if (!Number.isFinite(numAmount) || numAmount <= 0) {
          throw new Error('يرجى إدخال مبلغ دفعة أكبر من صفر.');
        }
        if (mode.item) {
          await updatePayment(
            mode.item.id,
            {
              partyId,
              date,
              amount: numAmount,
              method,
              note,
            },
            actionToken
          );
        } else {
          await createPayment(
            {
              partyId,
              date,
              amount: numAmount,
              method,
              note,
            },
            actionToken
          );
        }
        await onSaved(partyId);
      } else if (mode.type === 'expense') {
        const numAmount = Number(expAmount);
        if (!expName.trim()) throw new Error('يرجى إدخال اسم البند.');
        if (!Number.isFinite(numAmount) || numAmount <= 0) {
          throw new Error('يرجى إدخال مبلغ صحيح أكبر من صفر.');
        }
        const category = CATEGORIES[catIndex] || CATEGORIES[0];
        if (mode.item) {
          await updateExpense(mode.item.remoteId || mode.item.id, {
            catIndex,
            category,
            name: expName,
            amount: numAmount,
            date: expDate,
            supplier: expSupplier,
            notes: expNotes,
            auditNote: expAuditNote,
          });
        } else {
          await createExpense({
            catIndex,
            category,
            name: expName,
            amount: numAmount,
            date: expDate,
            supplier: expSupplier,
            notes: expNotes,
            auditNote: expAuditNote,
          });
        }
        await onSaved();
      }
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر حفظ البيانات في Supabase.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#20252b] border border-[#e5e1d8] dark:border-[#333a42] shadow-xl p-5 sm:p-6 text-right max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-3 mb-4 border-b border-[#e5e1d8] dark:border-[#333a42]">
          <h3 className="text-base sm:text-lg font-extrabold text-[#1f2a37] dark:text-[#eceff3]">
            {title}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="p-2 rounded-lg text-[#6b7280] hover:bg-[#f6f4ef] dark:hover:bg-[#16191d] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {errorMsg && (
            <div className="flex items-start gap-2 p-3 rounded-xl bg-[#fef2f2] dark:bg-red-950/40 border border-[#fecaca] dark:border-red-800/50 text-xs sm:text-sm text-[#b91c1c] dark:text-red-300 font-semibold">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {mode.type === 'party' && (
            <>
              <div>
                <label className="block text-xs sm:text-sm font-bold mb-1">الاسم الكامل *</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="مثال: د. نزار الشيخ"
                  className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl border border-[#e5e1d8] dark:border-[#333a42] bg-[#f6f4ef] dark:bg-[#16191d] text-sm focus:outline-none focus:ring-2 focus:ring-[#8a5a2b]/40"
                />
              </div>

              <div>
                <label className="block text-xs sm:text-sm font-bold mb-1">
                  رقم الهاتف (لواتساب)
                </label>
                <input
                  type="tel"
                  dir="ltr"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="96279xxxxxxx"
                  className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl border border-[#e5e1d8] dark:border-[#333a42] bg-[#f6f4ef] dark:bg-[#16191d] text-sm text-left focus:outline-none focus:ring-2 focus:ring-[#8a5a2b]/40"
                />
              </div>

              <div>
                <label className="block text-xs sm:text-sm font-bold mb-1">ملاحظات (اختياري)</label>
                <input
                  type="text"
                  value={partyNotes}
                  onChange={(e) => setPartyNotes(e.target.value)}
                  placeholder="أي ملاحظات عامة عن الطرف"
                  className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl border border-[#e5e1d8] dark:border-[#333a42] bg-[#f6f4ef] dark:bg-[#16191d] text-sm focus:outline-none focus:ring-2 focus:ring-[#8a5a2b]/40"
                />
              </div>
            </>
          )}

          {(mode.type === 'invoice' || mode.type === 'payment') && (
            <div>
              <label className="block text-xs sm:text-sm font-bold mb-1">الشخص / الطرف *</label>
              <select
                required
                value={partyId}
                onChange={(e) => setPartyId(e.target.value)}
                className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl border border-[#e5e1d8] dark:border-[#333a42] bg-[#f6f4ef] dark:bg-[#16191d] text-sm font-bold focus:outline-none focus:ring-2 focus:ring-[#8a5a2b]/40"
              >
                <option value="" disabled>
                  اختر الشخص...
                </option>
                {parties.map((p) => (
                  <option key={p.partyId} value={p.partyId}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {mode.type === 'invoice' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs sm:text-sm font-bold mb-1">التاريخ *</label>
                  <input
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl border border-[#e5e1d8] dark:border-[#333a42] bg-[#f6f4ef] dark:bg-[#16191d] text-sm focus:outline-none focus:ring-2 focus:ring-[#8a5a2b]/40"
                  />
                </div>
                <div>
                  <label className="block text-xs sm:text-sm font-bold mb-1">
                    المبلغ (دينار) *
                  </label>
                  <input
                    type="number"
                    step="0.001"
                    min="0"
                    required
                    dir="ltr"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="0.000"
                    className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl border border-[#e5e1d8] dark:border-[#333a42] bg-[#f6f4ef] dark:bg-[#16191d] text-sm text-left font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-[#8a5a2b]/40"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs sm:text-sm font-bold mb-1">البيان *</label>
                <input
                  type="text"
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="وصف الفاتورة أو البند..."
                  className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl border border-[#e5e1d8] dark:border-[#333a42] bg-[#f6f4ef] dark:bg-[#16191d] text-sm focus:outline-none focus:ring-2 focus:ring-[#8a5a2b]/40"
                />
              </div>

              <div>
                <label className="block text-xs sm:text-sm font-bold mb-1">رقم المستند</label>
                <input
                  type="text"
                  value={docNumber}
                  onChange={(e) => setDocNumber(e.target.value)}
                  placeholder="مثال: INV-104"
                  className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl border border-[#e5e1d8] dark:border-[#333a42] bg-[#f6f4ef] dark:bg-[#16191d] text-sm focus:outline-none focus:ring-2 focus:ring-[#8a5a2b]/40"
                />
              </div>
            </>
          )}

          {mode.type === 'payment' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs sm:text-sm font-bold mb-1">التاريخ *</label>
                  <input
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl border border-[#e5e1d8] dark:border-[#333a42] bg-[#f6f4ef] dark:bg-[#16191d] text-sm focus:outline-none focus:ring-2 focus:ring-[#8a5a2b]/40"
                  />
                </div>
                <div>
                  <label className="block text-xs sm:text-sm font-bold mb-1">
                    المبلغ (دينار) *
                  </label>
                  <input
                    type="number"
                    step="0.001"
                    min="0.001"
                    required
                    dir="ltr"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="0.000"
                    className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl border border-[#e5e1d8] dark:border-[#333a42] bg-[#f6f4ef] dark:bg-[#16191d] text-sm text-left font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-[#8a5a2b]/40"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs sm:text-sm font-bold mb-1">طريقة الدفع</label>
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {PAYMENT_METHODS.map((pm) => (
                    <button
                      key={pm}
                      type="button"
                      onClick={() => setMethod(pm)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer ${
                        method === pm
                          ? 'bg-[#8a5a2b] text-white border-[#8a5a2b]'
                          : 'bg-[#f6f4ef] dark:bg-[#16191d] text-[#6b7280] dark:text-[#9aa3ad] border-[#e5e1d8] dark:border-[#333a42]'
                      }`}
                    >
                      {pm}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  value={method}
                  onChange={(e) => setMethod(e.target.value)}
                  placeholder="أو اكتب طريقة الدفع..."
                  className="w-full px-3.5 py-2 min-h-[42px] rounded-xl border border-[#e5e1d8] dark:border-[#333a42] bg-[#f6f4ef] dark:bg-[#16191d] text-sm focus:outline-none focus:ring-2 focus:ring-[#8a5a2b]/40"
                />
              </div>

              <div>
                <label className="block text-xs sm:text-sm font-bold mb-1">ملاحظة</label>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="مثال: دفعة تحويل بنكي رقم..."
                  className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl border border-[#e5e1d8] dark:border-[#333a42] bg-[#f6f4ef] dark:bg-[#16191d] text-sm focus:outline-none focus:ring-2 focus:ring-[#8a5a2b]/40"
                />
              </div>
            </>
          )}

          {mode.type === 'expense' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs sm:text-sm font-bold mb-1">الفئة *</label>
                  <select
                    required
                    value={catIndex}
                    onChange={(e) => setCatIndex(Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl border border-[#e5e1d8] dark:border-[#333a42] bg-[#f6f4ef] dark:bg-[#16191d] text-sm font-bold focus:outline-none focus:ring-2 focus:ring-[#8a5a2b]/40"
                  >
                    {CATEGORIES.map((c, idx) => (
                      <option key={idx} value={idx}>
                        {c} ({getCategoryGroup(c)})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs sm:text-sm font-bold mb-1">
                    المبلغ (دينار) *
                  </label>
                  <input
                    type="number"
                    step="0.001"
                    min="0.001"
                    required
                    dir="ltr"
                    value={expAmount}
                    onChange={(e) => setExpAmount(e.target.value)}
                    placeholder="0.000"
                    className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl border border-[#e5e1d8] dark:border-[#333a42] bg-[#f6f4ef] dark:bg-[#16191d] text-sm text-left font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-[#8a5a2b]/40"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs sm:text-sm font-bold mb-1">اسم البند / البيان *</label>
                <input
                  type="text"
                  required
                  value={expName}
                  onChange={(e) => setExpName(e.target.value)}
                  placeholder="مثال: اسمنت أو دفعة مقاول"
                  className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl border border-[#e5e1d8] dark:border-[#333a42] bg-[#f6f4ef] dark:bg-[#16191d] text-sm focus:outline-none focus:ring-2 focus:ring-[#8a5a2b]/40"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs sm:text-sm font-bold mb-1">
                    التاريخ (اختياري)
                  </label>
                  <input
                    type="date"
                    value={expDate}
                    onChange={(e) => setExpDate(e.target.value)}
                    className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl border border-[#e5e1d8] dark:border-[#333a42] bg-[#f6f4ef] dark:bg-[#16191d] text-sm focus:outline-none focus:ring-2 focus:ring-[#8a5a2b]/40"
                  />
                </div>
                <div>
                  <label className="block text-xs sm:text-sm font-bold mb-1">المورّد</label>
                  <input
                    type="text"
                    value={expSupplier}
                    onChange={(e) => setExpSupplier(e.target.value)}
                    placeholder="اسم المورد أو الشركة"
                    className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl border border-[#e5e1d8] dark:border-[#333a42] bg-[#f6f4ef] dark:bg-[#16191d] text-sm focus:outline-none focus:ring-2 focus:ring-[#8a5a2b]/40"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs sm:text-sm font-bold mb-1">ملاحظات</label>
                <input
                  type="text"
                  value={expNotes}
                  onChange={(e) => setExpNotes(e.target.value)}
                  placeholder="ملاحظات إضافية عن البند..."
                  className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl border border-[#e5e1d8] dark:border-[#333a42] bg-[#f6f4ef] dark:bg-[#16191d] text-sm focus:outline-none focus:ring-2 focus:ring-[#8a5a2b]/40"
                />
              </div>

              <div>
                <label className="block text-xs sm:text-sm font-bold mb-1">ملاحظة التدقيق</label>
                <input
                  type="text"
                  value={expAuditNote}
                  onChange={(e) => setExpAuditNote(e.target.value)}
                  placeholder="اختياري (مثال: سنة مصححة)"
                  className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl border border-[#e5e1d8] dark:border-[#333a42] bg-[#f6f4ef] dark:bg-[#16191d] text-sm focus:outline-none focus:ring-2 focus:ring-[#8a5a2b]/40"
                />
              </div>
            </>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 min-h-[42px] rounded-xl border border-[#e5e1d8] dark:border-[#333a42] text-xs sm:text-sm font-bold text-[#6b7280] dark:text-[#9aa3ad] hover:bg-[#f6f4ef] dark:hover:bg-[#16191d] cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[42px] rounded-xl bg-[#8a5a2b] hover:bg-[#734a22] disabled:opacity-60 text-white text-xs sm:text-sm font-bold cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'جاري الحفظ...' : 'حفظ'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
