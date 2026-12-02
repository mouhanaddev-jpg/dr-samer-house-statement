import React, { useMemo, useState } from 'react';
import { formatJOD, PartyBalanceRecord } from '../types/ledger';
import { Search, X, UserCheck } from 'lucide-react';

interface PartySearchBarProps {
  parties: PartyBalanceRecord[];
  selectedPartyId: string | null;
  onSelectParty: (partyId: string) => void;
  onClearParty: () => void;
}

export const PartySearchBar: React.FC<PartySearchBarProps> = ({
  parties,
  selectedPartyId,
  onSelectParty,
  onClearParty,
}) => {
  const [query, setQuery] = useState('');
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  const selectedParty = useMemo(
    () => parties.find((p) => p.partyId === selectedPartyId) || null,
    [parties, selectedPartyId]
  );

  const suggestions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return parties;
    return parties.filter(
      (p) => p.name.toLowerCase().includes(q) || p.phone.toLowerCase().includes(q)
    );
  }, [parties, query]);

  const handleChoose = (party: PartyBalanceRecord) => {
    setQuery(party.name);
    setDropdownOpen(false);
    setActiveIndex(-1);
    onSelectParty(party.partyId);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!dropdownOpen && (e.key === 'ArrowDown' || e.key === 'Enter')) {
      setDropdownOpen(true);
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => Math.min(prev + 1, suggestions.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => Math.max(prev - 1, 0));
    } else if (e.key === 'Enter') {
      if (activeIndex >= 0 && suggestions[activeIndex]) {
        e.preventDefault();
        handleChoose(suggestions[activeIndex]);
      } else if (suggestions.length === 1) {
        e.preventDefault();
        handleChoose(suggestions[0]);
      }
    } else if (e.key === 'Escape') {
      setDropdownOpen(false);
    }
  };

  return (
    <div className="no-print bg-white dark:bg-[#20252b] border border-[#e5e1d8] dark:border-[#333a42] rounded-2xl p-3 sm:p-4 mb-4 shadow-xs">
      <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
        <div className="relative flex-1">
          <Search className="w-4 h-4 sm:w-5 sm:h-5 text-[#8a5a2b] dark:text-[#d9a066] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onFocus={() => setDropdownOpen(true)}
            onBlur={() => setTimeout(() => setDropdownOpen(false), 160)}
            onChange={(e) => {
              setQuery(e.target.value);
              setDropdownOpen(true);
              setActiveIndex(0);
            }}
            onKeyDown={handleKeyDown}
            placeholder="بحث بالاسم لعرض كشف الحساب الرسمي والدين المتبقي فوراً (مثال: د. نزار الشيخ، محمد غازي...)"
            autoComplete="off"
            className="w-full pr-10 sm:pr-11 pl-10 py-2.5 min-h-[44px] rounded-xl border border-[#e5e1d8] dark:border-[#333a42] focus:border-[#8a5a2b] dark:focus:border-[#d9a066] bg-[#f6f4ef] dark:bg-[#16191d] text-xs sm:text-sm font-bold text-[#1f2a37] dark:text-[#eceff3] placeholder:font-normal focus:outline-none transition"
          />

          {(query || selectedParty) && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setActiveIndex(-1);
                onClearParty();
              }}
              aria-label="مسح وإغلاق كشف الشخص"
              className="absolute left-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-[#6b7280] hover:bg-[#e5e1d8]/60 dark:hover:bg-[#252b33] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}

          {/* Autocomplete Dropdown */}
          {dropdownOpen && parties.length > 0 && (
            <div className="absolute left-0 right-0 top-[calc(100%+6px)] z-40 bg-white dark:bg-[#20252b] border border-[#e5e1d8] dark:border-[#333a42] rounded-2xl shadow-xl max-h-72 overflow-y-auto divide-y divide-[#e5e1d8]/60 dark:divide-[#333a42]">
              {suggestions.length === 0 ? (
                <div className="p-3.5 text-center text-xs sm:text-sm text-[#6b7280] dark:text-[#9aa3ad]">
                  لا توجد أسماء مطابقة للبحث «{query}»
                </div>
              ) : (
                suggestions.map((p, idx) => {
                  const hasDebt = p.balance > 0.0005;
                  const isHighlighted = idx === activeIndex;
                  return (
                    <button
                      key={p.partyId}
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        handleChoose(p);
                      }}
                      className={`w-full px-4 py-2.5 text-right flex items-center justify-between gap-3 transition cursor-pointer ${
                        isHighlighted
                          ? 'bg-[#8a5a2b]/10 dark:bg-[#8a5a2b]/20'
                          : 'hover:bg-[#f6f4ef] dark:hover:bg-[#16191d]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs sm:text-sm font-extrabold text-[#1f2a37] dark:text-[#eceff3] truncate">
                          {p.name}
                        </div>
                        <div className="text-[11px] text-[#6b7280] dark:text-[#9aa3ad] tabular-nums">
                          {p.phone ? `${p.phone} · ` : ''}
                          فواتير: {formatJOD(p.totalInvoices)} د · مدفوع: {formatJOD(p.totalPaid)} د
                        </div>
                      </div>
                      <div className="shrink-0 text-left">
                        <div
                          className={`text-xs sm:text-sm font-black font-mono tabular-nums ${
                            hasDebt
                              ? 'text-[#b91c1c] dark:text-red-400'
                              : 'text-[#15803d] dark:text-emerald-400'
                          }`}
                        >
                          {formatJOD(p.balance)} د
                        </div>
                        <div
                          className={`text-[10px] font-bold ${
                            hasDebt
                              ? 'text-[#b91c1c] dark:text-red-400'
                              : 'text-[#15803d] dark:text-emerald-400'
                          }`}
                        >
                          {hasDebt ? 'عليه دين' : 'مسدد'}
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          )}
        </div>

        {selectedParty && (
          <div className="flex items-center justify-between sm:justify-start gap-2 px-3 py-2 rounded-xl bg-[#8a5a2b]/10 text-[#8a5a2b] dark:text-[#d9a066] text-xs font-bold whitespace-nowrap">
            <span className="inline-flex items-center gap-1.5">
              <UserCheck className="w-4 h-4" />
              <span>كشف: {selectedParty.name}</span>
            </span>
            <button
              type="button"
              onClick={() => {
                setQuery('');
                onClearParty();
              }}
              className="underline hover:opacity-80 cursor-pointer"
            >
              إغلاق
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
