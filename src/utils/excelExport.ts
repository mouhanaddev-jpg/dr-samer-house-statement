import type { CellObject, WorkBook, WorkSheet } from 'xlsx';
import { RawTransaction } from '../data/constructionData';
import {
  fetchAllInvoices,
  fetchAllPayments,
  fetchExpenses,
  fetchParties,
  fetchPartyBalances,
} from '../services/ledgerService';
import {
  InvoiceRecord,
  PartyBalanceRecord,
  PartyRecord,
  PaymentRecord,
  SUPERVISOR_NAME,
} from '../types/ledger';

const NUM_FORMAT = '#,##0.000';
const PCT_FORMAT = '0.0%';

const moneyCell = (value: number): CellObject => ({
  t: 'n',
  v: Number((Number.isFinite(value) ? value : 0).toFixed(3)),
  z: NUM_FORMAT,
});

const pctCell = (value: number): CellObject => ({
  t: 'n',
  v: Number.isFinite(value) ? value : 0,
  z: PCT_FORMAT,
});

const sanitizeSheetTitle = (name: string): string => {
  return name.replace(/[\\/?*[\]:]/g, '').trim().slice(0, 31) || 'كشف';
};

const sanitizeFileNamePart = (name: string): string => {
  return (
    name
      .replace(/[\\/:*?"<>|]/g, '')
      .trim()
      .replace(/\s+/g, '_') || 'طرف'
  );
};

const buildRtlSheet = (
  XLSX: typeof import('xlsx'),
  rows: (string | number | CellObject)[][],
  colWidths: number[]
): WorkSheet => {
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!views'] = [{ rightToLeft: true }];
  ws['!cols'] = colWidths.map((wch) => ({ wch }));
  return ws;
};

const appendRtlWorkbookAndDownload = (
  XLSX: typeof import('xlsx'),
  sheets: { name: string; ws: WorkSheet }[],
  filename: string
) => {
  const wb: WorkBook = XLSX.utils.book_new();
  wb.Workbook = { Views: [{ RTL: true }] };
  sheets.forEach(({ name, ws }) => {
    XLSX.utils.book_append_sheet(wb, ws, sanitizeSheetTitle(name));
  });
  XLSX.writeFile(wb, filename);
};

export async function exportWorkbookToXlsx(
  fallbackExpenses: RawTransaction[] = [],
  fallbackParties: PartyBalanceRecord[] = []
): Promise<void> {
  const [XLSX, balancesRes, partiesRes, invoicesRes, paymentsRes, expensesRes] =
    await Promise.all([
      import('xlsx'),
      fetchPartyBalances().catch(() => fallbackParties),
      fetchParties().catch((): PartyRecord[] => []),
      fetchAllInvoices().catch((): InvoiceRecord[] => []),
      fetchAllPayments().catch((): PaymentRecord[] => []),
      fetchExpenses().catch(() => fallbackExpenses),
    ]);

  const sortedBalances = [...balancesRes].sort((a, b) => b.balance - a.balance);
  const partyMap = new Map<string, PartyRecord>();
  partiesRes.forEach((p) => {
    if (p.id) partyMap.set(p.id, p);
  });
  const balanceNameById = new Map<string, string>();
  sortedBalances.forEach((b) => {
    balanceNameById.set(b.partyId, b.name);
    if (!partyMap.has(b.partyId)) {
      partyMap.set(b.partyId, {
        id: b.partyId,
        name: b.name,
        phone: b.phone,
        notes: b.notes,
      });
    }
  });

  const totalOrigin = sortedBalances.reduce((s, p) => s + p.totalInvoices, 0);
  const totalPaid = sortedBalances.reduce((s, p) => s + p.totalPaid, 0);
  const totalRemaining = sortedBalances.reduce((s, p) => s + p.balance, 0);
  const totalRatio = totalOrigin > 0 ? totalPaid / totalOrigin : 0;

  // 1) الديون والسداد (مرتبة من الأعلى دين)
  const debtsRows: (string | number | CellObject)[][] = [
    ['الاسم', 'أصل الدين (د)', 'المسدد (د)', 'المتبقي (د)', 'نسبة السداد', 'الحالة', 'ملاحظات'],
    ...sortedBalances.map((p) => {
      const ratio = p.totalInvoices > 0 ? p.totalPaid / p.totalInvoices : p.balance <= 0 ? 1 : 0;
      const isSettled = p.balance <= 0.0005;
      const isUnpaid = p.totalPaid <= 0.0005 && p.balance > 0.0005;
      const status = isSettled ? 'مسدد بالكامل' : isUnpaid ? 'لم يسدد' : 'مسدد جزئياً';
      return [
        p.name,
        moneyCell(p.totalInvoices),
        moneyCell(p.totalPaid),
        moneyCell(p.balance),
        pctCell(ratio),
        status,
        p.notes || '',
      ];
    }),
    [
      'الإجمالي العام',
      moneyCell(totalOrigin),
      moneyCell(totalPaid),
      moneyCell(totalRemaining),
      pctCell(totalRatio),
      '',
      '',
    ],
  ];

  // 2) الأشخاص
  const peopleRows: (string | number | CellObject)[][] = [
    ['الاسم', 'رقم الهاتف', 'أصل الدين (د)', 'المسدد (د)', 'المتبقي (د)', 'ملاحظات'],
    ...sortedBalances.map((p) => {
      const partyInfo = partyMap.get(p.partyId);
      return [
        p.name,
        partyInfo?.phone || p.phone || '',
        moneyCell(p.totalInvoices),
        moneyCell(p.totalPaid),
        moneyCell(p.balance),
        partyInfo?.notes || p.notes || '',
      ];
    }),
  ];

  // 3) الفواتير
  const invoicesTotal = invoicesRes.reduce((s, inv) => s + inv.amount, 0);
  const invoicesRows: (string | number | CellObject)[][] = [
    ['الشخص', 'التاريخ', 'البيان', 'المبلغ (د)', 'رقم المستند'],
    ...invoicesRes.map((inv) => [
      balanceNameById.get(inv.partyId) || partyMap.get(inv.partyId)?.name || inv.partyId,
      inv.date || '',
      inv.description || '',
      moneyCell(inv.amount),
      inv.docNumber || '',
    ]),
    ['الإجمالي', '', '', moneyCell(invoicesTotal), ''],
  ];

  // 4) الدفعات
  const paymentsTotal = paymentsRes.reduce((s, pay) => s + pay.amount, 0);
  const paymentsRows: (string | number | CellObject)[][] = [
    ['الشخص', 'التاريخ', 'المبلغ (د)', 'طريقة الدفع', 'ملاحظة'],
    ...paymentsRes.map((pay) => [
      balanceNameById.get(pay.partyId) || partyMap.get(pay.partyId)?.name || pay.partyId,
      pay.date || '',
      moneyCell(pay.amount),
      pay.method || '',
      pay.note || '',
    ]),
    ['الإجمالي', '', moneyCell(paymentsTotal), '', ''],
  ];

  // 5) المصاريف
  const expensesTotal = expensesRes.reduce((s, exp) => s + exp.amount, 0);
  const expensesRows: (string | number | CellObject)[][] = [
    ['الفئة', 'المحور', 'البند', 'المبلغ (د)', 'التاريخ', 'المورّد', 'ملاحظات', 'ملاحظة التدقيق'],
    ...expensesRes.map((r) => [
      r.category,
      r.group,
      r.name,
      moneyCell(r.amount),
      r.date || '',
      r.supplier || '',
      r.notes || '',
      r.auditNote || '',
    ]),
    ['الإجمالي', '', '', moneyCell(expensesTotal), '', '', '', ''],
  ];

  const today = new Date().toISOString().slice(0, 10);
  appendRtlWorkbookAndDownload(
    XLSX,
    [
      {
        name: 'الديون والسداد',
        ws: buildRtlSheet(XLSX, debtsRows, [28, 18, 18, 18, 14, 16, 36]),
      },
      {
        name: 'الأشخاص',
        ws: buildRtlSheet(XLSX, peopleRows, [28, 18, 18, 18, 18, 36]),
      },
      {
        name: 'الفواتير',
        ws: buildRtlSheet(XLSX, invoicesRows, [26, 14, 34, 18, 18]),
      },
      {
        name: 'الدفعات',
        ws: buildRtlSheet(XLSX, paymentsRows, [26, 14, 18, 18, 32]),
      },
      {
        name: 'المصاريف',
        ws: buildRtlSheet(XLSX, expensesRows, [20, 20, 32, 18, 14, 22, 28, 24]),
      },
    ],
    `كشف_حساب_المشروع_${today}.xlsx`
  );
}

export async function exportPartyStatementToXlsx(
  party: PartyBalanceRecord,
  invoices: InvoiceRecord[],
  payments: PaymentRecord[]
): Promise<void> {
  const XLSX = await import('xlsx');
  const today = new Date().toISOString().slice(0, 10);

  const totalInvoices =
    invoices.length === 0 && payments.length === 0 && party.totalInvoices > 0
      ? party.totalInvoices
      : invoices.reduce((s, r) => s + r.amount, 0);
  const totalPaid =
    invoices.length === 0 && payments.length === 0 && party.totalPaid > 0
      ? party.totalPaid
      : payments.reduce((s, r) => s + r.amount, 0);
  const remaining = totalInvoices - totalPaid;
  const ratio = totalInvoices > 0 ? totalPaid / totalInvoices : remaining <= 0 ? 1 : 0;

  const summaryRows: (string | number | CellObject)[][] = [
    ['البيان', 'القيمة'],
    ['المشروع / المسؤول', SUPERVISOR_NAME],
    ['اسم الشخص / الطرف', party.name],
    ['رقم الهاتف', party.phone || '—'],
    ['تاريخ الكشف', today],
    ['الدين المتبقي (د)', moneyCell(remaining)],
    ['أصل الدين / إجمالي الفواتير (د)', moneyCell(totalInvoices)],
    ['إجمالي المسدد (د)', moneyCell(totalPaid)],
    ['نسبة السداد', pctCell(ratio)],
    ['الحالة', remaining > 0.0005 ? 'عليه دين قيد السداد' : 'مسدد بالكامل'],
    ['ملاحظات', party.notes || '—'],
  ];

  const invoiceRows: (string | number | CellObject)[][] = [
    ['التاريخ', 'البيان', 'المبلغ (د)', 'رقم المستند'],
    ...invoices.map((inv) => [
      inv.date || '',
      inv.description || '',
      moneyCell(inv.amount),
      inv.docNumber || '',
    ]),
    ['مجموع الفواتير', '', moneyCell(totalInvoices), ''],
  ];

  const paymentRows: (string | number | CellObject)[][] = [
    ['التاريخ', 'المبلغ (د)', 'طريقة الدفع', 'ملاحظة'],
    ...payments.map((pay) => [
      pay.date || '',
      moneyCell(pay.amount),
      pay.method || '',
      pay.note || '',
    ]),
    ['مجموع الدفعات', moneyCell(totalPaid), '', ''],
  ];

  const safeName = sanitizeFileNamePart(party.name);
  appendRtlWorkbookAndDownload(
    XLSX,
    [
      {
        name: 'ملخص الكشف',
        ws: buildRtlSheet(XLSX, summaryRows, [32, 34]),
      },
      {
        name: 'الفواتير',
        ws: buildRtlSheet(XLSX, invoiceRows, [14, 38, 18, 20]),
      },
      {
        name: 'الدفعات',
        ws: buildRtlSheet(XLSX, paymentRows, [14, 18, 20, 36]),
      },
    ],
    `كشف_حساب_${safeName}_${today}.xlsx`
  );
}
