import React, { useMemo } from 'react';
import { formatJOD, PartyBalanceRecord, PartyRecord } from '../types/ledger';
import { getAmmanDateString, getPartyAlertInfo } from '../utils/debtAlerts';
import { ModalMode } from './EntryModal';
import {
  Users,
  Plus,
  Pencil,
  Phone,
  FileText,
  Loader2,
  ArrowUpLeft,
  AlertTriangle,
  SlidersHorizontal,
} from 'lucide-react';

interface HomePartiesSectionProps {
  parties: PartyBalanceRecord[];
  lastPaymentByPartyId: Record<string, string>;
  debtThreshold: number;
  onChangeDebtThreshold: (value: number) => void;
  loading: boolean;
  onSelectParty: (partyId: string) => void;
  onOpenModal: (mode: ModalMode) => void;
}

export const HomePartiesSection: React.FC<HomePartiesSectionProps> = ({
  parties,
  lastPaymentByPartyId,
  debtThreshold,
  onChangeDebtThreshold,
  loading,
  onSelectParty,
  onOpenModal,
}) => {
  const todayStr = useMemo(() => getAmmanDateString(), []);

  const sortedParties = useMemo(() => {
    return [...parties].sort((a, b) => b.balance - a.balance);
  }, [parties]);

  const totalRemaining = useMemo(
    () => sortedParties.reduce((sum, p) => sum + p.balance, 0),
    [sortedParties]
  );

  const alertCount = useMemo(() => {
    return sortedParties.filter(
      (p) => getPartyAlertInfo(p, lastPaymentByPartyId[p.partyId], debtThreshold, todayStr).hasAlert
    ).length;
  }, [sortedParties, lastPaymentByPartyId, debtThreshold, todayStr]);

  return (
    <section className="no-print mb-6 space-y-3.5">
      <div className="bg-white dark:bg-[#20252b] border border-[#e5e1d8] dark:border-[#333a42] rounded-2xl p-3.5 sm:p-4 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-[#8a5a2b]/10 text-[#8a5a2b] dark:text-[#d9a066] flex items-center justify-center shrink-0">
            <Users className="w-4 h-4" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm sm:text-base font-extrabold text-[#1f2a37] dark:text-[#eceff3]">
                الأشخاص والذمم (مرتبة من الأعلى دين)
              </h2>
              {alertCount > 0 && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#b91c1c] text-white text-[10px] font-bold">
                  <AlertTriangle className="w-3 h-3" />
                  <span>{alertCount} تنبيه</span>
                </span>
              )}
            </div>
            <p className="text-[11px] sm:text-xs text-[#6b7280] dark:text-[#9aa3ad] tabular-nums">
              {sortedParties.length} شخص · إجمالي الدين المتبقي:{' '}
              <strong className="text-[#b91c1c] dark:text-red-400">
                {formatJOD(totalRemaining)} د
              </strong>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Configurable Debt Threshold for Red Alert Badge */}
          <label
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-[#e5e1d8] dark:border-[#333a42] bg-[#f6f4ef] dark:bg-[#16191d] text-[11px] font-bold text-[#6b7280] dark:text-[#9aa3ad]"
            title="إظهار شارة تنبيه حمراء عند تجاوز الدين هذا المبلغ أو عدم السداد خلال 30 يوماً"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#8a5a2b] dark:text-[#d9a066]" />
            <span>حد التنبيه (د):</span>
            <input
              type="number"
              min="0"
              step="100"
              dir="ltr"
              value={debtThreshold}
              onChange={(e) => {
                const parsed = Number(e.target.value);
                onChangeDebtThreshold(Number.isFinite(parsed) && parsed >= 0 ? parsed : 0);
              }}
              className="w-20 px-1.5 py-0.5 rounded-lg border border-[#e5e1d8] dark:border-[#333a42] bg-white dark:bg-[#20252b] text-xs font-mono font-extrabold text-[#1f2a37] dark:text-[#eceff3] text-left focus:outline-none focus:ring-1 focus:ring-[#8a5a2b]"
            />
          </label>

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
            <span>فاتورة</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenModal({ type: 'payment' })}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#2f6f62]/30 bg-[#2f6f62]/10 text-[#2f6f62] dark:text-[#5cc2ae] hover:bg-[#2f6f62]/20 text-xs font-bold transition cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>دفعة</span>
          </button>
        </div>
      </div>

      {loading && sortedParties.length === 0 ? (
        <div className="bg-white dark:bg-[#20252b] border border-[#e5e1d8] dark:border-[#333a42] rounded-2xl p-8 flex items-center justify-center gap-2 text-xs sm:text-sm font-bold text-[#6b7280] dark:text-[#9aa3ad]">
          <Loader2 className="w-5 h-5 animate-spin text-[#8a5a2b]" />
          <span>جاري تحميل الأشخاص من Supabase...</span>
        </div>
      ) : sortedParties.length === 0 ? (
        <div className="bg-white dark:bg-[#20252b] border border-dashed border-[#e5e1d8] dark:border-[#333a42] rounded-2xl p-6 text-center space-y-3">
          <p className="text-xs sm:text-sm font-bold text-[#6b7280] dark:text-[#9aa3ad]">
            لا يوجد أشخاص مسجلين في جدول <code className="font-mono">parties</code> حتى الآن.
          </p>
          <button
            type="button"
            onClick={() => onOpenModal({ type: 'party' })}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#8a5a2b] hover:bg-[#724a23] text-white text-xs font-bold transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>إضافة أول شخص</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {sortedParties.map((party) => {
            const hasDebt = party.balance > 0.0005;
            const alertInfo = getPartyAlertInfo(
              party,
              lastPaymentByPartyId[party.partyId],
              debtThreshold,
              todayStr
            );

            const partyRecord: PartyRecord = {
              id: party.partyId,
              name: party.name,
              phone: party.phone,
              notes: party.notes,
            };

            return (
              <div
                key={party.partyId}
                onClick={() => onSelectParty(party.partyId)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectParty(party.partyId);
                  }
                }}
                className={`group bg-white dark:bg-[#20252b] border rounded-2xl p-4 shadow-xs hover:shadow-md transition cursor-pointer flex flex-col justify-between gap-3 ${
                  alertInfo.hasAlert
                    ? 'border-[#fecaca] dark:border-red-900/70 hover:border-[#b91c1c]'
                    : 'border-[#e5e1d8] dark:border-[#333a42] hover:border-[#8a5a2b]/60 dark:hover:border-[#d9a066]/60'
                }`}
              >
                {/* 1) FIRST THING IN EVERY CARD: Remaining Debt */}
                <div
                  className={`rounded-xl p-3 border flex items-center justify-between gap-2 ${
                    hasDebt
                      ? 'bg-[#fef2f2] dark:bg-red-950/30 border-[#fecaca] dark:border-red-900/50'
                      : 'bg-[#f0fdf4] dark:bg-emerald-950/30 border-[#bbf7d0] dark:border-emerald-900/50'
                  }`}
                >
                  <div>
                    <div
                      className={`text-[11px] font-bold ${
                        hasDebt
                          ? 'text-[#991b1b] dark:text-red-300'
                          : 'text-[#166534] dark:text-emerald-300'
                      }`}
                    >
                      الدين المتبقي
                    </div>
                    <div
                      className={`text-xl sm:text-2xl font-black font-mono tabular-nums leading-tight ${
                        hasDebt
                          ? 'text-[#b91c1c] dark:text-red-400'
                          : 'text-[#15803d] dark:text-emerald-400'
                      }`}
                    >
                      {formatJOD(party.balance)}{' '}
                      <span className="text-xs font-sans font-bold">د</span>
                    </div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap ${
                      hasDebt
                        ? 'bg-[#b91c1c]/10 text-[#b91c1c] dark:text-red-300'
                        : 'bg-[#15803d]/10 text-[#15803d] dark:text-emerald-300'
                    }`}
                  >
                    {hasDebt ? 'عليه دين' : 'مسدد بالكامل'}
                  </span>
                </div>

                {/* 2) Party Name + Red Alert Badge Next to Name + Phone */}
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                      <h3 className="text-sm sm:text-base font-extrabold text-[#1f2a37] dark:text-[#eceff3] group-hover:text-[#8a5a2b] dark:group-hover:text-[#d9a066] transition">
                        {party.name}
                      </h3>
                      {alertInfo.hasAlert && (
                        <span
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#b91c1c] text-white text-[10px] font-bold shadow-xs whitespace-nowrap"
                          title={alertInfo.badgeText}
                        >
                          <AlertTriangle className="w-3 h-3 shrink-0" />
                          <span>{alertInfo.badgeText}</span>
                        </span>
                      )}
                    </div>
                    <ArrowUpLeft className="w-4 h-4 text-[#8a5a2b] dark:text-[#d9a066] opacity-60 group-hover:opacity-100 shrink-0 mt-0.5" />
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-[#6b7280] dark:text-[#9aa3ad]">
                    {party.phone && (
                      <span className="inline-flex items-center gap-1 font-mono dir-ltr">
                        <Phone className="w-3 h-3 text-[#8a5a2b]" />
                        <span>{party.phone}</span>
                      </span>
                    )}
                    <span className="tabular-nums">
                      آخر سداد: {alertInfo.lastPaymentDate || 'لا يوجد'}
                    </span>
                  </div>
                </div>

                {/* 3) Origin Debt & Paid */}
                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#e5e1d8]/70 dark:border-[#333a42]/70 text-xs">
                  <div>
                    <div className="text-[11px] text-[#6b7280] dark:text-[#9aa3ad]">أصل الدين</div>
                    <div className="font-mono font-bold text-[#1f2a37] dark:text-[#eceff3] tabular-nums">
                      {formatJOD(party.totalInvoices)} د
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#2f6f62] dark:text-[#5cc2ae]">المسدد</div>
                    <div className="font-mono font-bold text-[#2f6f62] dark:text-[#5cc2ae] tabular-nums">
                      {formatJOD(party.totalPaid)} د
                    </div>
                  </div>
                </div>

                {/* 4) Quick Actions */}
                <div
                  className="flex items-center justify-between gap-2 pt-2 border-t border-[#e5e1d8]/70 dark:border-[#333a42]/70"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    onClick={() => onSelectParty(party.partyId)}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-[#8a5a2b] dark:text-[#d9a066] hover:underline cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>كشف الحساب</span>
                  </button>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        onOpenModal({ type: 'payment', defaultPartyId: party.partyId })
                      }
                      className="px-2.5 py-1 rounded-lg bg-[#2f6f62]/10 text-[#2f6f62] dark:text-[#5cc2ae] hover:bg-[#2f6f62]/20 text-[11px] font-bold cursor-pointer"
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
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
