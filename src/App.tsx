/**
 * @license
 * كشف حساب وفواتير بناء المنزل — الدكتور سامر محمود عبدالله المناصرة
 * Progressive Web Application (PWA)
 */

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  CATEGORIES,
  RawTransaction,
  formatCurrency,
} from './data/constructionData';
import {
  deleteExpense,
  fetchAllPayments,
  fetchExpenses,
  fetchPartyBalances,
  fetchPartyStatement,
} from './services/ledgerService';
import {
  InvoiceRecord,
  PartyBalanceRecord,
  PaymentRecord,
} from './types/ledger';
import {
  buildLastPaymentMap,
  DEBT_THRESHOLD_STORAGE_KEY,
  DEFAULT_DEBT_ALERT_THRESHOLD,
} from './utils/debtAlerts';
import { exportWorkbookToXlsx } from './utils/excelExport';
import { OverviewTab } from './components/OverviewTab';
import { CategoriesTab } from './components/CategoriesTab';
import { TimelineTab } from './components/TimelineTab';
import { DebtsTab } from './components/DebtsTab';
import { DataTableTab } from './components/DataTableTab';
import { InvoiceStatementTab } from './components/InvoiceStatementTab';
import { TransactionDetailModal } from './components/TransactionDetailModal';
import { PartySearchBar } from './components/PartySearchBar';
import { HomePartiesSection } from './components/HomePartiesSection';
import { PartyStatementA4 } from './components/PartyStatementA4';
import { EntryModal, ModalMode } from './components/EntryModal';
import {
  MonthlyReportModal,
  MonthlyStatusResponse,
} from './components/MonthlyReportModal';
import { PasscodeModal } from './components/PasscodeModal';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import {
  Home,
  LayoutDashboard,
  Layers,
  Calendar,
  CalendarClock,
  Scale,
  TableProperties,
  FileSpreadsheet,
  RotateCcw,
  Search,
  Sun,
  Moon,
  AlertCircle,
  Loader2,
  RefreshCw,
  X,
  CheckCircle2,
  Lock,
} from 'lucide-react';

export default function App() {
  const [activeTab, setActiveTab] = useState<number>(0);
  const [selectedCategory, setSelectedCategory] = useState<number | null>(null);
  const [fromMonth, setFromMonth] = useState<string>('');
  const [toMonth, setToMonth] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [detailModalTx, setDetailModalTx] = useState<RawTransaction | null>(null);

  // Supabase Live Data States
  const [expenses, setExpenses] = useState<RawTransaction[]>([]);
  const [parties, setParties] = useState<PartyBalanceRecord[]>([]);
  const [allPayments, setAllPayments] = useState<PaymentRecord[]>([]);
  const [loadingData, setLoadingData] = useState<boolean>(true);
  const [dataError, setDataError] = useState<string | null>(null);
  const [showErrorBanner, setShowErrorBanner] = useState<boolean>(true);
  const [exportingExcel, setExportingExcel] = useState<boolean>(false);
  const [toastNotice, setToastNotice] = useState<string | null>(null);

  // Debt Alert Threshold (persisted locally)
  const [debtThreshold, setDebtThreshold] = useState<number>(() => {
    if (typeof window !== 'undefined') {
      const saved = Number(localStorage.getItem(DEBT_THRESHOLD_STORAGE_KEY));
      if (Number.isFinite(saved) && saved >= 0) return saved;
    }
    return DEFAULT_DEBT_ALERT_THRESHOLD;
  });

  // Monthly Report Scheduler State
  const [monthlyModalOpen, setMonthlyModalOpen] = useState<boolean>(false);
  const [monthlyStatus, setMonthlyStatus] = useState<MonthlyStatusResponse | null>(null);
  const [ackedMonthlyKey, setAckedMonthlyKey] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('manasra_monthly_wa_ack') || '';
    }
    return '';
  });

  // Selected Party Official A4 Statement State
  const [selectedPartyId, setSelectedPartyId] = useState<string | null>(null);
  const [statementInvoices, setStatementInvoices] = useState<InvoiceRecord[]>([]);
  const [statementPayments, setStatementPayments] = useState<PaymentRecord[]>([]);
  const [loadingStatement, setLoadingStatement] = useState<boolean>(false);
  const [statementError, setStatementError] = useState<string | null>(null);
  const [modalMode, setModalMode] = useState<ModalMode>(null);

  // Action Passcode Gate State (stored strictly in React memory, never in Web Storage)
  const [actionToken, setActionToken] = useState<string | null>(null);
  const [passcodeModalOpen, setPasscodeModalOpen] = useState<boolean>(false);
  const pendingActionRef = useRef<((token: string) => void | Promise<void>) | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastNotice(msg);
    setTimeout(() => {
      setToastNotice((prev) => (prev === msg ? null : prev));
    }, 4000);
  }, []);

  const requireEditAuthWithToken = useCallback(
    async (action: (token: string) => void | Promise<void>) => {
      if (actionToken) {
        try {
          const res = await fetch('/api/action-auth/status', {
            headers: { Authorization: `Bearer ${actionToken}` },
          });
          const data = await res.json().catch(() => ({}));
          if (res.ok && data?.unlocked) {
            await action(actionToken);
            return;
          }
        } catch {
          // Fall through to passcode prompt if verification call failed
        }
        setActionToken(null);
      }
      pendingActionRef.current = action;
      setPasscodeModalOpen(true);
    },
    [actionToken]
  );

  const requireEditAuth = useCallback(
    async (action: () => void | Promise<void>) => {
      await requireEditAuthWithToken(() => action());
    },
    [requireEditAuthWithToken]
  );

  const openProtectedModal = useCallback(
    (mode: ModalMode) => {
      if (!mode) {
        setModalMode(null);
        return;
      }
      requireEditAuth(() => setModalMode(mode));
    },
    [requireEditAuth]
  );

  const handlePasscodeVerified = useCallback(async (token: string) => {
    setActionToken(token);
    setPasscodeModalOpen(false);
    const pending = pendingActionRef.current;
    pendingActionRef.current = null;
    if (pending) {
      await pending(token);
    }
  }, []);

  const handleLockEditing = useCallback(async () => {
    const token = actionToken;
    setActionToken(null);
    pendingActionRef.current = null;
    if (token) {
      await fetch('/api/action-auth/lock', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => {});
    }
    showToast('تم قفل الإضافة والتعديل والحذف.');
  }, [actionToken, showToast]);

  // Theme management: Light / Dark
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('manasra_theme');
      if (saved === 'dark' || saved === 'light') return saved;
      return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    return 'light';
  });

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
      root.setAttribute('data-theme', 'dark');
      localStorage.setItem('manasra_theme', 'dark');
    } else {
      root.classList.remove('dark');
      root.setAttribute('data-theme', 'light');
      localStorage.setItem('manasra_theme', 'light');
    }
  }, [theme]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  };

  const handleChangeDebtThreshold = useCallback((value: number) => {
    setDebtThreshold(value);
    if (typeof window !== 'undefined') {
      localStorage.setItem(DEBT_THRESHOLD_STORAGE_KEY, String(value));
    }
  }, []);

  const loadAllSupabaseData = useCallback(async () => {
    setLoadingData(true);
    setDataError(null);

    const [expensesResult, partiesResult, paymentsResult] = await Promise.allSettled([
      fetchExpenses(),
      fetchPartyBalances(),
      fetchAllPayments(),
    ]);

    const errors: string[] = [];

    if (expensesResult.status === 'fulfilled') {
      setExpenses(expensesResult.value);
    } else {
      errors.push(expensesResult.reason?.message || 'تعذر تحميل المصاريف.');
    }

    if (partiesResult.status === 'fulfilled') {
      setParties(partiesResult.value);
    } else {
      errors.push(partiesResult.reason?.message || 'تعذر تحميل الأرصدة والديون.');
    }

    if (paymentsResult.status === 'fulfilled') {
      setAllPayments(paymentsResult.value);
    }

    if (errors.length > 0) {
      setDataError(errors[0]);
      setShowErrorBanner(true);
    }

    setLoadingData(false);
  }, []);

  const fetchMonthlyStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/monthly-report/status');
      if (res.ok) {
        const data = (await res.json()) as MonthlyStatusResponse;
        setMonthlyStatus(data);
      }
    } catch {
      // Ignore background poll error
    }
  }, []);

  useEffect(() => {
    loadAllSupabaseData();
    void fetchMonthlyStatus();
    const timer = setInterval(() => {
      void fetchMonthlyStatus();
    }, 60 * 1000);
    return () => clearInterval(timer);
  }, [loadAllSupabaseData, fetchMonthlyStatus]);

  const loadPartyStatement = useCallback(async (partyId: string | null) => {
    if (!partyId) return;
    setLoadingStatement(true);
    setStatementError(null);
    try {
      const res = await fetchPartyStatement(partyId);
      setStatementInvoices(res.invoices);
      setStatementPayments(res.payments);
    } catch (err) {
      setStatementError(err instanceof Error ? err.message : 'تعذر تحميل كشف الحساب.');
    } finally {
      setLoadingStatement(false);
    }
  }, []);

  useEffect(() => {
    if (selectedPartyId) {
      loadPartyStatement(selectedPartyId);
    } else {
      setStatementInvoices([]);
      setStatementPayments([]);
    }
  }, [selectedPartyId, loadPartyStatement]);

  const handleRefreshAfterMutation = useCallback(
    async (affectedPartyId?: string) => {
      await loadAllSupabaseData();
      const targetId = affectedPartyId || selectedPartyId;
      if (targetId && selectedPartyId === targetId) {
        await loadPartyStatement(targetId);
      }
      showToast('تم الحفظ');
    },
    [loadAllSupabaseData, loadPartyStatement, selectedPartyId, showToast]
  );

  const handleDeleteExpense = useCallback(
    async (tx: RawTransaction) => {
      try {
        await deleteExpense(tx.remoteId || tx.id);
        await loadAllSupabaseData();
        showToast(`تم حذف بند «${tx.name}» بنجاح.`);
      } catch (err) {
        setDataError(err instanceof Error ? err.message : 'تعذر حذف المصروف.');
        setShowErrorBanner(true);
      }
    },
    [loadAllSupabaseData, showToast]
  );

  const handleExportExcel = useCallback(async () => {
    setExportingExcel(true);
    try {
      await exportWorkbookToXlsx(expenses, parties);
      showToast('تم تنزيل ملف Excel بنجاح.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'تعذر تنزيل ملف Excel.');
    } finally {
      setExportingExcel(false);
    }
  }, [expenses, parties, showToast]);

  const lastPaymentByPartyId = useMemo(
    () => buildLastPaymentMap(allPayments),
    [allPayments]
  );

  const hasPendingMonthlyAlert = Boolean(
    monthlyStatus?.latestReport &&
      monthlyStatus.latestReport.trigger === 'auto_schedule' &&
      monthlyStatus.latestReport.dispatchStatus === 'ready_for_whatsapp' &&
      ackedMonthlyKey !== monthlyStatus.latestReport.monthKey
  );

  const handleMarkWhatsAppSent = useCallback((monthKey: string) => {
    setAckedMonthlyKey(monthKey);
    if (typeof window !== 'undefined') {
      localStorage.setItem('manasra_monthly_wa_ack', monthKey);
    }
  }, []);

  const selectedParty = useMemo(() => {
    if (!selectedPartyId) return null;
    return parties.find((p) => p.partyId === selectedPartyId) || null;
  }, [parties, selectedPartyId]);

  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    expenses.forEach((r) => {
      if (r.date) set.add(r.date.slice(0, 7));
    });
    return Array.from(set).sort();
  }, [expenses]);

  const filteredRows = useMemo(() => {
    return expenses.filter((r) => {
      if (selectedCategory !== null && r.catIndex !== selectedCategory) {
        return false;
      }
      if (fromMonth || toMonth) {
        if (!r.date) return false;
        const m = r.date.slice(0, 7);
        if (fromMonth && m < fromMonth) return false;
        if (toMonth && m > toMonth) return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const matched =
          r.name.toLowerCase().includes(q) ||
          r.supplier.toLowerCase().includes(q) ||
          r.notes.toLowerCase().includes(q) ||
          r.category.toLowerCase().includes(q) ||
          r.auditNote.toLowerCase().includes(q) ||
          String(r.amount).includes(q);
        if (!matched) return false;
      }
      return true;
    });
  }, [expenses, selectedCategory, fromMonth, toMonth, searchQuery]);

  const filteredTotal = useMemo(
    () => filteredRows.reduce((acc, r) => acc + r.amount, 0),
    [filteredRows]
  );

  const totalAllExpenses = useMemo(
    () => expenses.reduce((acc, r) => acc + r.amount, 0),
    [expenses]
  );

  const handleResetFilters = () => {
    setSelectedCategory(null);
    setFromMonth('');
    setToMonth('');
    setSearchQuery('');
  };

  const tabs = [
    { label: 'نظرة عامة', icon: LayoutDashboard },
    { label: 'الفئات', icon: Layers },
    { label: 'الزمن', icon: Calendar },
    { label: 'الديون والسداد', icon: Scale },
    { label: 'البيانات', icon: TableProperties },
    { label: 'الفواتير والكشف', icon: FileSpreadsheet },
  ];

  return (
    <div className="min-h-screen bg-[#f6f4ef] text-[#1f2a37] dark:bg-[#16191d] dark:text-[#eceff3] flex flex-col font-sans transition-colors duration-200">
      <OfflineIndicator />

      {/* Main App Header */}
      <header className="no-print sticky top-0 z-40 bg-white/95 dark:bg-[#20252b]/95 backdrop-blur-md border-b border-[#e5e1d8] dark:border-[#333a42] px-4 py-3 sm:px-6 shadow-xs">
        <div className="max-w-7xl mx-auto">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-gradient-to-br from-[#8a5a2b] to-[#2f6f62] flex items-center justify-center text-white shadow-sm flex-shrink-0">
                <Home className="w-5 h-5 sm:w-6 sm:h-6" />
              </div>
              <div>
                <h1 className="text-base sm:text-lg font-black text-[#8a5a2b] dark:text-[#d9a066] leading-tight flex items-center gap-1.5">
                  <span>كشف حساب وفواتير بناء المنزل</span>
                </h1>
                <div className="text-xs text-[#6b7280] dark:text-[#9aa3ad] mt-0.5 leading-relaxed">
                  المسؤول:{' '}
                  <strong className="text-[#1f2a37] dark:text-[#eceff3]">
                    الدكتور سامر محمود عبدالله المناصرة
                  </strong>{' '}
                  · المبالغ بالدينار · قاعدة البيانات المباشرة
                </div>
              </div>
            </div>

            {/* Quick Actions */}
            <div className="flex flex-wrap items-center gap-2 self-end md:self-auto">
              <button
                type="button"
                onClick={() => setMonthlyModalOpen(true)}
                className="relative inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#8a5a2b]/30 bg-[#8a5a2b]/10 text-[#8a5a2b] dark:text-[#d9a066] hover:bg-[#8a5a2b]/20 text-xs font-bold transition cursor-pointer"
                title="الملخص الشهري الكامل للديون الساعة 06:00 مساءً على 00962797977604"
              >
                <CalendarClock className="w-3.5 h-3.5" />
                <span>الملخص الشهري</span>
                {hasPendingMonthlyAlert && (
                  <span className="w-2 h-2 rounded-full bg-[#b91c1c] animate-pulse" />
                )}
              </button>

              <button
                type="button"
                onClick={handleExportExcel}
                disabled={exportingExcel}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#2f6f62] hover:bg-[#25584e] disabled:opacity-60 text-white text-xs font-bold shadow-xs transition cursor-pointer"
                title="تنزيل ملف Excel مباشرة"
              >
                {exportingExcel ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                )}
                <span>{exportingExcel ? 'جاري التنزيل...' : 'تنزيل Excel'}</span>
              </button>

              {actionToken && (
                <button
                  type="button"
                  onClick={handleLockEditing}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300 hover:bg-amber-500/20 text-xs font-bold transition cursor-pointer"
                  title="قفل صلاحية الإضافة والتعديل والحذف"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>قفل التعديل</span>
                </button>
              )}

              <PWAInstallButton />

              <button
                onClick={toggleTheme}
                aria-label="تبديل الوضع الليلي والنهاري"
                className="p-2 rounded-xl border border-[#e5e1d8] dark:border-[#333a42] bg-[#f6f4ef] dark:bg-[#16191d] text-[#1f2a37] dark:text-[#eceff3] hover:bg-gray-100 dark:hover:bg-[#252b33] active:scale-95 transition cursor-pointer"
                title={theme === 'dark' ? 'التحويل للوضع الفاتح' : 'التحويل للوضع الداكن'}
              >
                {theme === 'dark' ? (
                  <Sun className="w-4 h-4 text-amber-400" />
                ) : (
                  <Moon className="w-4 h-4 text-[#8a5a2b]" />
                )}
              </button>
            </div>
          </div>

          {/* Navigation Bar (Original 6 Tabs) */}
          <nav className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto pt-3 pb-1 -mx-4 px-4 sm:mx-0 sm:px-0 scrollbar-none">
            {tabs.map((tab, idx) => {
              const Icon = tab.icon;
              const isActive = activeTab === idx && !selectedParty;
              return (
                <button
                  key={idx}
                  onClick={() => {
                    setSelectedPartyId(null);
                    setActiveTab(idx);
                  }}
                  className={`flex items-center gap-2 px-3.5 py-2 rounded-full text-xs sm:text-sm font-bold whitespace-nowrap transition-all duration-150 cursor-pointer active:scale-95 ${
                    isActive
                      ? 'bg-[#8a5a2b] text-white shadow-xs'
                      : 'bg-[#f6f4ef] dark:bg-[#16191d] text-[#6b7280] dark:text-[#9aa3ad] hover:bg-[#8a5a2b]/10 hover:text-[#8a5a2b] dark:hover:text-[#d9a066] border border-[#e5e1d8] dark:border-[#333a42]'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-3.5 sm:p-6 pb-20 sm:pb-12">
        {/* Top Search by Name Bar -> Opens Person's Official A4 Statement Directly */}
        <PartySearchBar
          parties={parties}
          selectedPartyId={selectedPartyId}
          onSelectParty={(partyId) => {
            setSelectedPartyId(partyId);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onClearParty={() => setSelectedPartyId(null)}
        />

        {/* Toast feedback */}
        {toastNotice && (
          <div className="no-print mb-4 p-3 rounded-2xl bg-[#f0fdf4] dark:bg-emerald-950/40 border border-[#bbf7d0] dark:border-emerald-800/50 text-xs sm:text-sm text-[#15803d] dark:text-emerald-300 font-bold flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{toastNotice}</span>
            </div>
            <button
              type="button"
              onClick={() => setToastNotice(null)}
              className="p-1 rounded-lg hover:bg-black/5 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Data Error Notice */}
        {dataError && showErrorBanner && (
          <div className="no-print mb-4 p-3.5 rounded-2xl bg-[#fef2f2] dark:bg-red-950/40 border border-[#fecaca] dark:border-red-800/50 text-xs sm:text-sm text-[#b91c1c] dark:text-red-200 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span className="font-semibold">{dataError}</span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={loadAllSupabaseData}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-[#20252b] border border-[#fecaca] dark:border-red-800 text-xs font-bold cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>تحديث</span>
              </button>
              <button
                type="button"
                onClick={() => setShowErrorBanner(false)}
                aria-label="إخفاء التنبيه"
                className="p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Scheduled Monthly Debt Report Banner */}
        {hasPendingMonthlyAlert && monthlyStatus?.latestReport && (
          <div className="no-print mb-4 p-3.5 rounded-2xl bg-[#fffbeb] dark:bg-amber-950/40 border border-[#fde68a] dark:border-amber-800/50 text-xs sm:text-sm text-[#92400e] dark:text-amber-200 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2 font-bold">
              <CalendarClock className="w-4 h-4 shrink-0 text-[#8a5a2b] dark:text-amber-400" />
              <span>
                الملخص الشهري الكامل للديون ({monthlyStatus.latestReport.monthKey} · 06:00 مساءً) جاهز للإرسال إلى{' '}
                <span className="font-mono dir-ltr inline-block">
                  {monthlyStatus.latestReport.phoneDisplay}
                </span>
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setMonthlyModalOpen(true)}
                className="px-3 py-1.5 rounded-xl bg-[#15803d] hover:bg-[#166534] text-white text-xs font-bold cursor-pointer"
              >
                عرض وإرسال واتساب
              </button>
              <button
                type="button"
                onClick={() => handleMarkWhatsAppSent(monthlyStatus.latestReport!.monthKey)}
                aria-label="إغلاق التنبيه"
                className="p-1.5 rounded-lg hover:bg-black/5 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* If a Person is Selected -> Show Official A4 Statement Immediately */}
        {selectedParty ? (
          <PartyStatementA4
            party={selectedParty}
            invoices={statementInvoices}
            payments={statementPayments}
            loading={loadingStatement}
            error={statementError}
            actionToken={actionToken}
            onBack={() => setSelectedPartyId(null)}
            onOpenModal={openProtectedModal}
            onRefresh={() => handleRefreshAfterMutation(selectedParty.partyId)}
            onRequestAuth={requireEditAuth}
          />
        ) : (
          <>
            {/* Home Page: People Sorted from Highest Debt directly under Search Bar */}
            {activeTab === 0 && (
              <HomePartiesSection
                parties={parties}
                lastPaymentByPartyId={lastPaymentByPartyId}
                debtThreshold={debtThreshold}
                onChangeDebtThreshold={handleChangeDebtThreshold}
                loading={loadingData}
                onSelectParty={(partyId) => {
                  setSelectedPartyId(partyId);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                onOpenModal={openProtectedModal}
              />
            )}

            {/* Dynamic Global Filter Bar */}
            <div className="no-print bg-white dark:bg-[#20252b] border border-[#e5e1d8] dark:border-[#333a42] rounded-2xl p-3 sm:p-4 mb-5 shadow-xs">
              <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
                <div className="flex items-center gap-1.5 text-xs sm:text-sm">
                  <span className="font-semibold text-[#6b7280] dark:text-[#9aa3ad]">الفئة:</span>
                  <select
                    value={selectedCategory === null ? '' : String(selectedCategory)}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSelectedCategory(val === '' ? null : Number(val));
                    }}
                    className="px-2.5 py-1.5 rounded-xl border border-[#e5e1d8] dark:border-[#333a42] bg-[#f6f4ef] dark:bg-[#16191d] text-xs sm:text-sm font-bold text-[#1f2a37] dark:text-[#eceff3] cursor-pointer"
                  >
                    <option value="">كل الفئات ({CATEGORIES.length} فئة)</option>
                    {CATEGORIES.map((c, i) => (
                      <option key={i} value={i}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-1.5 text-xs sm:text-sm">
                  <span className="font-semibold text-[#6b7280] dark:text-[#9aa3ad]">من:</span>
                  <select
                    value={fromMonth}
                    onChange={(e) => setFromMonth(e.target.value)}
                    className="px-2.5 py-1.5 rounded-xl border border-[#e5e1d8] dark:border-[#333a42] bg-[#f6f4ef] dark:bg-[#16191d] text-xs sm:text-sm font-bold text-[#1f2a37] dark:text-[#eceff3] cursor-pointer"
                  >
                    <option value="">— البداية —</option>
                    {availableMonths.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-1.5 text-xs sm:text-sm">
                  <span className="font-semibold text-[#6b7280] dark:text-[#9aa3ad]">إلى:</span>
                  <select
                    value={toMonth}
                    onChange={(e) => setToMonth(e.target.value)}
                    className="px-2.5 py-1.5 rounded-xl border border-[#e5e1d8] dark:border-[#333a42] bg-[#f6f4ef] dark:bg-[#16191d] text-xs sm:text-sm font-bold text-[#1f2a37] dark:text-[#eceff3] cursor-pointer"
                  >
                    <option value="">— النهاية —</option>
                    {availableMonths.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="relative flex-1 min-w-[180px]">
                  <Search className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-gray-400" />
                  <input
                    type="text"
                    placeholder="بحث في البنود، الموردين، الملاحظات..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pr-9 pl-3 py-1.5 rounded-xl border border-[#e5e1d8] dark:border-[#333a42] bg-[#f6f4ef] dark:bg-[#16191d] text-xs sm:text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#8a5a2b]/30"
                  />
                </div>

                {(selectedCategory !== null || fromMonth || toMonth || searchQuery) && (
                  <button
                    onClick={handleResetFilters}
                    className="flex items-center gap-1 px-3 py-1.5 rounded-xl border border-[#8a5a2b]/30 bg-[#8a5a2b]/10 text-[#8a5a2b] dark:text-[#d9a066] hover:bg-[#8a5a2b]/20 active:scale-95 text-xs font-bold transition cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>إعادة ضبط</span>
                  </button>
                )}

                <div className="mr-auto text-xs font-bold text-[#8a5a2b] dark:text-[#d9a066] px-3 py-1.5 rounded-xl bg-[#8a5a2b]/10 whitespace-nowrap tabular-nums">
                  {filteredRows.length} عملية · {formatCurrency(filteredTotal)} د
                </div>
              </div>
            </div>

            {loadingData && expenses.length === 0 && parties.length === 0 ? (
              <div className="py-20 flex flex-col items-center justify-center gap-3 text-[#6b7280] dark:text-[#9aa3ad]">
                <Loader2 className="w-7 h-7 animate-spin text-[#8a5a2b]" />
                <span className="text-sm font-bold">جاري تحميل البيانات من Supabase...</span>
              </div>
            ) : (
              <>
                {activeTab === 0 && (
                  <OverviewTab
                    filteredRows={filteredRows}
                    parties={parties}
                    onSelectCategory={(catIdx) => {
                      setSelectedCategory(catIdx);
                      setActiveTab(1);
                    }}
                    onOpenDetail={(tx) => setDetailModalTx(tx)}
                  />
                )}

                {activeTab === 1 && (
                  <CategoriesTab
                    filteredRows={filteredRows}
                    selectedCategory={selectedCategory}
                    onSelectCategory={(catIdx) => setSelectedCategory(catIdx)}
                  />
                )}

                {activeTab === 2 && <TimelineTab filteredRows={filteredRows} />}

                {activeTab === 3 && (
                  <DebtsTab
                    parties={parties}
                    totalExpenses={totalAllExpenses}
                    loading={loadingData}
                    onSelectParty={(partyId) => {
                      setSelectedPartyId(partyId);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    onOpenModal={openProtectedModal}
                  />
                )}

                {activeTab === 4 && (
                  <DataTableTab
                    filteredRows={filteredRows}
                    onOpenDetail={(tx) => setDetailModalTx(tx)}
                    onAddExpense={() => openProtectedModal({ type: 'expense' })}
                    onEditExpense={(tx) => openProtectedModal({ type: 'expense', item: tx })}
                    onDeleteExpense={handleDeleteExpense}
                    onExportExcel={handleExportExcel}
                    onRequestAuth={requireEditAuth}
                  />
                )}

                {activeTab === 5 && (
                  <InvoiceStatementTab
                    filteredRows={filteredRows}
                    selectedCategory={selectedCategory}
                    onSelectCategory={(catIdx) => setSelectedCategory(catIdx)}
                  />
                )}
              </>
            )}
          </>
        )}
      </main>

      {/* Transaction Details Modal */}
      <TransactionDetailModal
        transaction={detailModalTx}
        onClose={() => setDetailModalTx(null)}
        onFilterCategory={(catIdx) => {
          setSelectedCategory(catIdx);
          setActiveTab(4);
        }}
      />

      {/* Party / Invoice / Payment / Expense Add & Edit Modal */}
      <EntryModal
        mode={modalMode}
        parties={parties}
        actionToken={actionToken}
        onClose={() => setModalMode(null)}
        onSaved={(affectedPartyId) => handleRefreshAfterMutation(affectedPartyId)}
      />

      {/* Monthly Debt Summary Modal */}
      <MonthlyReportModal
        open={monthlyModalOpen}
        onClose={() => setMonthlyModalOpen(false)}
        debtThreshold={debtThreshold}
        statusData={monthlyStatus}
        onStatusUpdated={(next) => setMonthlyStatus(next)}
        onExportExcel={handleExportExcel}
        onMarkWhatsAppSent={handleMarkWhatsAppSent}
        onRequestAuthWithToken={requireEditAuthWithToken}
      />

      {/* Action Passcode Modal for Add/Edit/Delete */}
      <PasscodeModal
        open={passcodeModalOpen}
        onClose={() => {
          pendingActionRef.current = null;
          setPasscodeModalOpen(false);
        }}
        onVerified={handlePasscodeVerified}
      />
    </div>
  );
}
