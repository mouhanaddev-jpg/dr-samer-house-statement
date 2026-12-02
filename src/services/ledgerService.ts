import { supabase } from '../lib/supabase';
import {
  CATEGORIES,
  getCategoryGroup,
  RawTransaction,
} from '../data/constructionData';
import {
  InvoiceInput,
  InvoiceRecord,
  PartyBalanceRecord,
  PartyInput,
  PartyRecord,
  PaymentInput,
  PaymentRecord,
} from '../types/ledger';

type AnyRow = Record<string, unknown>;

const formatSupabaseError = (prefix: string, err: { code?: string; message: string }): string => {
  return `${prefix}: ${err.message}`;
};

interface InvoiceColumnMap {
  dateCol: string;
  descCol: string;
  docCol: string;
}

interface PaymentColumnMap {
  dateCol: string;
  methodCol: string;
  noteCol: string;
}

interface PartyColumnMap {
  hasNotes: boolean;
  notesCol: string;
}

interface ExpenseColumnMap {
  categoryCol: string;
  groupCol: string;
  nameCol: string;
  amountCol: string;
  dateCol: string;
  supplierCol: string;
  notesCol: string;
  auditNoteCol: string;
}

const detectedInvoiceCols: InvoiceColumnMap = {
  dateCol: 'date',
  descCol: 'description',
  docCol: 'doc_number',
};

const detectedPaymentCols: PaymentColumnMap = {
  dateCol: 'date',
  methodCol: 'method',
  noteCol: 'note',
};

const detectedPartyCols: PartyColumnMap = {
  hasNotes: true,
  notesCol: 'notes',
};

const detectedExpenseCols: ExpenseColumnMap = {
  categoryCol: 'category',
  groupCol: 'axis',
  nameCol: 'item',
  amountCol: 'amount',
  dateCol: 'date',
  supplierCol: 'supplier',
  notesCol: 'notes',
  auditNoteCol: 'source_ref',
};

const pickString = (row: AnyRow, keys: string[], fallback = ''): string => {
  for (const k of keys) {
    const val = row[k];
    if (typeof val === 'string' && val.trim() !== '') return val;
    if (typeof val === 'number') return String(val);
  }
  return fallback;
};

const pickNumber = (row: AnyRow, keys: string[], fallback = 0): number => {
  for (const k of keys) {
    const val = row[k];
    if (typeof val === 'number' && Number.isFinite(val)) return val;
    if (typeof val === 'string' && val.trim() !== '') {
      const parsed = Number(val);
      if (Number.isFinite(parsed)) return parsed;
    }
  }
  return fallback;
};

const detectInvoiceColumnsFromRow = (row: AnyRow) => {
  if ('invoice_date' in row) detectedInvoiceCols.dateCol = 'invoice_date';
  else if ('date' in row) detectedInvoiceCols.dateCol = 'date';

  if ('description' in row) detectedInvoiceCols.descCol = 'description';
  else if ('statement' in row) detectedInvoiceCols.descCol = 'statement';
  else if ('title' in row) detectedInvoiceCols.descCol = 'title';
  else if ('notes' in row) detectedInvoiceCols.descCol = 'notes';

  if ('doc_number' in row) detectedInvoiceCols.docCol = 'doc_number';
  else if ('document_number' in row) detectedInvoiceCols.docCol = 'document_number';
  else if ('invoice_number' in row) detectedInvoiceCols.docCol = 'invoice_number';
  else if ('reference' in row) detectedInvoiceCols.docCol = 'reference';
};

const detectPaymentColumnsFromRow = (row: AnyRow) => {
  if ('payment_date' in row) detectedPaymentCols.dateCol = 'payment_date';
  else if ('date' in row) detectedPaymentCols.dateCol = 'date';

  if ('payment_method' in row) detectedPaymentCols.methodCol = 'payment_method';
  else if ('method' in row) detectedPaymentCols.methodCol = 'method';

  if ('note' in row) detectedPaymentCols.noteCol = 'note';
  else if ('notes' in row) detectedPaymentCols.noteCol = 'notes';
};

const detectPartyColumnsFromRow = (row: AnyRow) => {
  if ('notes' in row) {
    detectedPartyCols.hasNotes = true;
    detectedPartyCols.notesCol = 'notes';
  } else if ('note' in row) {
    detectedPartyCols.hasNotes = true;
    detectedPartyCols.notesCol = 'note';
  } else {
    detectedPartyCols.hasNotes = false;
  }
};

const detectExpenseColumnsFromRow = (row: AnyRow) => {
  if ('category' in row) detectedExpenseCols.categoryCol = 'category';
  else if ('category_name' in row) detectedExpenseCols.categoryCol = 'category_name';

  if ('axis' in row) detectedExpenseCols.groupCol = 'axis';
  else if ('group_name' in row) detectedExpenseCols.groupCol = 'group_name';
  else if ('group' in row) detectedExpenseCols.groupCol = 'group';

  if ('item' in row) detectedExpenseCols.nameCol = 'item';
  else if ('name' in row) detectedExpenseCols.nameCol = 'name';
  else if ('title' in row) detectedExpenseCols.nameCol = 'title';
  else if ('description' in row) detectedExpenseCols.nameCol = 'description';

  if ('expense_date' in row) detectedExpenseCols.dateCol = 'expense_date';
  else if ('date' in row) detectedExpenseCols.dateCol = 'date';

  if ('supplier' in row) detectedExpenseCols.supplierCol = 'supplier';
  else if ('vendor' in row) detectedExpenseCols.supplierCol = 'vendor';

  if ('notes' in row) detectedExpenseCols.notesCol = 'notes';
  else if ('note' in row) detectedExpenseCols.notesCol = 'note';

  if ('source_ref' in row) detectedExpenseCols.auditNoteCol = 'source_ref';
  else if ('audit_note' in row) detectedExpenseCols.auditNoteCol = 'audit_note';
  else if ('auditNote' in row) detectedExpenseCols.auditNoteCol = 'auditNote';
};

const normalizeParty = (row: AnyRow): PartyRecord => {
  detectPartyColumnsFromRow(row);
  return {
    id: String(row.id ?? row.party_id ?? ''),
    name: pickString(row, ['name', 'party_name']),
    phone: pickString(row, ['phone', 'mobile', 'phone_number']),
    notes: pickString(row, ['notes', 'note']),
    createdAt: pickString(row, ['created_at']),
  };
};

const normalizeInvoice = (row: AnyRow): InvoiceRecord => {
  detectInvoiceColumnsFromRow(row);
  return {
    id: String(row.id ?? ''),
    partyId: String(row.party_id ?? ''),
    date: pickString(row, ['date', 'invoice_date', 'created_at']).slice(0, 10),
    description: pickString(row, ['description', 'statement', 'title', 'item', 'notes']),
    amount: pickNumber(row, ['amount', 'total']),
    docNumber: pickString(row, ['doc_number', 'document_number', 'invoice_number', 'reference']),
    createdAt: pickString(row, ['created_at']),
  };
};

const normalizePayment = (row: AnyRow): PaymentRecord => {
  detectPaymentColumnsFromRow(row);
  return {
    id: String(row.id ?? ''),
    partyId: String(row.party_id ?? ''),
    date: pickString(row, ['date', 'payment_date', 'created_at']).slice(0, 10),
    amount: pickNumber(row, ['amount', 'paid_amount']),
    method: pickString(row, ['method', 'payment_method']),
    note: pickString(row, ['note', 'notes']),
    createdAt: pickString(row, ['created_at']),
  };
};

const normalizeExpense = (row: AnyRow, idx = 0): RawTransaction => {
  detectExpenseColumnsFromRow(row);
  const rawCatIndex = pickNumber(row, ['cat_index', 'catIndex', 'category_index'], -1);
  const rawCategoryName = pickString(row, ['category', 'category_name']);

  let catIndex = rawCatIndex;
  if (catIndex < 0 || catIndex >= CATEGORIES.length) {
    const matchedIdx = CATEGORIES.findIndex((c) => c === rawCategoryName.trim());
    catIndex = matchedIdx >= 0 ? matchedIdx : 0;
  }

  const category = rawCategoryName || CATEGORIES[catIndex] || 'أخرى';
  const group = pickString(row, ['axis', 'group_name', 'group']) || getCategoryGroup(category);
  const rawDate = pickString(row, ['date', 'expense_date', 'created_at']);
  const date = rawDate ? rawDate.slice(0, 10) : '';
  const rawId = row.id;

  return {
    id: typeof rawId === 'number' && Number.isFinite(rawId) ? rawId : idx + 1,
    remoteId: rawId !== undefined && rawId !== null ? String(rawId) : undefined,
    catIndex,
    category,
    name: pickString(row, ['item', 'name', 'title', 'description'], 'بند مصروف'),
    amount: pickNumber(row, ['amount', 'cost', 'total'], 0),
    date,
    supplier: pickString(row, ['supplier', 'vendor']),
    notes: pickString(row, ['notes', 'note']),
    auditNote: pickString(row, ['source_ref', 'audit_note', 'auditNote']),
    group,
  };
};

const assertClient = () => {
  if (!supabase) {
    throw new Error('إعدادات Supabase غير متوفرة.');
  }
  return supabase;
};

export interface ExpenseInput {
  catIndex: number;
  category: string;
  name: string;
  amount: number;
  date: string;
  supplier: string;
  notes: string;
  auditNote: string;
}

export async function fetchExpenses(): Promise<RawTransaction[]> {
  const client = assertClient();
  const { data, error } = await client
    .from('expenses')
    .select('*')
    .range(0, 2999);

  if (error) {
    throw new Error(formatSupabaseError('تعذر تحميل جدول المصاريف', error));
  }

  return (data || []).map((raw, idx) => normalizeExpense(raw as AnyRow, idx));
}

export async function createExpense(input: ExpenseInput): Promise<RawTransaction> {
  const client = assertClient();
  const group = getCategoryGroup(input.category);
  const payload: AnyRow = {
    [detectedExpenseCols.categoryCol]: input.category,
    [detectedExpenseCols.groupCol]: group,
    [detectedExpenseCols.nameCol]: input.name.trim(),
    [detectedExpenseCols.amountCol]: Number(input.amount),
    [detectedExpenseCols.dateCol]: input.date.trim() || null,
    [detectedExpenseCols.supplierCol]: input.supplier.trim() || null,
    [detectedExpenseCols.notesCol]: input.notes.trim() || null,
    [detectedExpenseCols.auditNoteCol]: input.auditNote.trim() || null,
  };

  const { data, error } = await client.from('expenses').insert(payload).select('*').single();
  if (error) throw new Error(formatSupabaseError('تعذر إضافة المصروف', error));
  return normalizeExpense(data as AnyRow);
}

export async function updateExpense(
  id: string | number,
  input: ExpenseInput
): Promise<RawTransaction> {
  const client = assertClient();
  const group = getCategoryGroup(input.category);
  const payload: AnyRow = {
    [detectedExpenseCols.categoryCol]: input.category,
    [detectedExpenseCols.groupCol]: group,
    [detectedExpenseCols.nameCol]: input.name.trim(),
    [detectedExpenseCols.amountCol]: Number(input.amount),
    [detectedExpenseCols.dateCol]: input.date.trim() || null,
    [detectedExpenseCols.supplierCol]: input.supplier.trim() || null,
    [detectedExpenseCols.notesCol]: input.notes.trim() || null,
    [detectedExpenseCols.auditNoteCol]: input.auditNote.trim() || null,
  };

  const { data, error } = await client
    .from('expenses')
    .update(payload)
    .eq('id', id)
    .select('*')
    .single();
  if (error) throw new Error(formatSupabaseError('تعذر تعديل المصروف', error));
  return normalizeExpense(data as AnyRow);
}

export async function deleteExpense(id: string | number): Promise<void> {
  const client = assertClient();
  const { error } = await client.from('expenses').delete().eq('id', id);
  if (error) throw new Error(formatSupabaseError('تعذر حذف المصروف', error));
}

const isPermissionDeniedError = (err: { code?: string; message: string } | null): boolean => {
  if (!err) return false;
  return (
    err.code === '42501' ||
    err.message.toLowerCase().includes('permission denied') ||
    err.message.toLowerCase().includes('row-level security')
  );
};

async function fetchServerLedger(): Promise<{
  parties: PartyRecord[];
  invoices: InvoiceRecord[];
  payments: PaymentRecord[];
  balances: PartyBalanceRecord[];
}> {
  const res = await fetch('/api/debts-ledger', { cache: 'no-store' });
  if (!res.ok) {
    throw new Error('تعذر تحميل سجل الديون والسداد.');
  }
  return res.json();
}

async function callServerLedger<T>(
  path: string,
  method: 'POST' | 'PATCH' | 'DELETE',
  actionToken?: string | null,
  body?: unknown
): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (actionToken) {
    headers.Authorization = `Bearer ${actionToken}`;
  }
  const res = await fetch(path, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || 'تعذر حفظ التعديلات.');
  }
  return data as T;
}

export async function fetchParties(): Promise<PartyRecord[]> {
  const client = assertClient();
  const { data, error } = await client.from('parties').select('*').order('name', { ascending: true });
  if (error) throw new Error(formatSupabaseError('تعذر تحميل قائمة الأشخاص', error));
  const list = (data || []).map((row) => normalizeParty(row as AnyRow));
  if (list.length > 0) return list;

  const fallback = await fetchServerLedger();
  return fallback.parties;
}

export async function fetchAllInvoices(): Promise<InvoiceRecord[]> {
  const client = assertClient();
  const [invRes, partiesRes] = await Promise.all([
    client.from('invoices').select('*').range(0, 4999),
    client.from('parties').select('id').limit(1),
  ]);
  if (invRes.error) throw new Error(formatSupabaseError('تعذر تحميل الفواتير', invRes.error));
  const rows = (invRes.data || [])
    .map((r) => normalizeInvoice(r as AnyRow))
    .sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  if (rows.length > 0 || (partiesRes.data && partiesRes.data.length > 0)) {
    return rows;
  }

  const fallback = await fetchServerLedger();
  return [...fallback.invoices].sort((a, b) => (a.date || '').localeCompare(b.date || ''));
}

export async function fetchAllPayments(): Promise<PaymentRecord[]> {
  const client = assertClient();
  const [payRes, partiesRes] = await Promise.all([
    client.from('payments').select('*').range(0, 4999),
    client.from('parties').select('id').limit(1),
  ]);
  if (payRes.error) throw new Error(formatSupabaseError('تعذر تحميل الدفعات', payRes.error));
  const rows = (payRes.data || [])
    .map((r) => normalizePayment(r as AnyRow))
    .sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  if (rows.length > 0 || (partiesRes.data && partiesRes.data.length > 0)) {
    return rows;
  }

  const fallback = await fetchServerLedger();
  return [...fallback.payments].sort((a, b) => (a.date || '').localeCompare(b.date || ''));
}

export async function fetchPartyBalances(): Promise<PartyBalanceRecord[]> {
  const client = assertClient();

  const [balancesRes, partiesRes] = await Promise.all([
    client.from('party_balances').select('*').order('balance', { ascending: false }),
    client.from('parties').select('*'),
  ]);

  if (balancesRes.error) {
    throw new Error(
      formatSupabaseError('تعذر تحميل أرصدة الأطراف (party_balances)', balancesRes.error)
    );
  }

  const partyById = new Map<string, PartyRecord>();
  if (partiesRes.data) {
    for (const raw of partiesRes.data) {
      const p = normalizeParty(raw as AnyRow);
      if (p.id) partyById.set(p.id, p);
    }
  }

  const normalized = (balancesRes.data || []).map((raw): PartyBalanceRecord => {
    const row = raw as AnyRow;
    const partyId = String(row.party_id ?? row.id ?? '');
    const party = partyById.get(partyId);
    const totalInvoices = pickNumber(row, [
      'total_invoices',
      'total_invoiced',
      'invoices_total',
      'total_debt',
      'invoiced',
    ]);
    const totalPaid = pickNumber(row, [
      'total_paid',
      'payments_total',
      'paid_total',
      'paid',
    ]);
    const balance = pickNumber(
      row,
      ['balance', 'remaining', 'remaining_balance'],
      totalInvoices - totalPaid
    );

    return {
      partyId,
      name: pickString(row, ['name', 'party_name'], party?.name || ''),
      phone: pickString(row, ['phone', 'mobile', 'phone_number'], party?.phone || ''),
      notes: pickString(row, ['notes', 'note'], party?.notes || ''),
      totalInvoices,
      totalPaid,
      balance,
    };
  });

  // Include any parties not returned by view yet (e.g. 0 invoices/0 payments)
  for (const p of partyById.values()) {
    if (!normalized.some((b) => b.partyId === p.id)) {
      normalized.push({
        partyId: p.id,
        name: p.name,
        phone: p.phone,
        notes: p.notes,
        totalInvoices: 0,
        totalPaid: 0,
        balance: 0,
      });
    }
  }

  if (normalized.length === 0) {
    const fallback = await fetchServerLedger();
    return fallback.balances;
  }

  normalized.sort((a, b) => b.balance - a.balance);
  return normalized;
}

export async function fetchPartyStatement(partyId: string): Promise<{
  invoices: InvoiceRecord[];
  payments: PaymentRecord[];
}> {
  if (partyId.startsWith('debt-')) {
    const fallback = await fetchServerLedger();
    return {
      invoices: fallback.invoices
        .filter((r) => r.partyId === partyId)
        .sort((a, b) => (a.date || '').localeCompare(b.date || '')),
      payments: fallback.payments
        .filter((r) => r.partyId === partyId)
        .sort((a, b) => (a.date || '').localeCompare(b.date || '')),
    };
  }

  const client = assertClient();
  const [invRes, payRes] = await Promise.all([
    client.from('invoices').select('*').eq('party_id', partyId),
    client.from('payments').select('*').eq('party_id', partyId),
  ]);

  if (invRes.error) throw new Error(formatSupabaseError('تعذر تحميل الفواتير', invRes.error));
  if (payRes.error) throw new Error(formatSupabaseError('تعذر تحميل الدفعات', payRes.error));

  const invoices = (invRes.data || [])
    .map((r) => normalizeInvoice(r as AnyRow))
    .sort((a, b) => (a.date || '').localeCompare(b.date || ''));

  const payments = (payRes.data || [])
    .map((r) => normalizePayment(r as AnyRow))
    .sort((a, b) => (a.date || '').localeCompare(b.date || ''));

  return { invoices, payments };
}

export async function createParty(
  input: PartyInput,
  actionToken?: string | null
): Promise<PartyRecord> {
  const client = assertClient();
  const payload: AnyRow = {
    name: input.name.trim(),
    phone: input.phone.trim() || null,
  };
  if (detectedPartyCols.hasNotes && input.notes?.trim()) {
    payload[detectedPartyCols.notesCol] = input.notes.trim();
  }

  let res = await client.from('parties').insert(payload).select('*').single();
  if (res.error && res.error.message.toLowerCase().includes('notes')) {
    detectedPartyCols.hasNotes = false;
    delete payload[detectedPartyCols.notesCol];
    res = await client.from('parties').insert(payload).select('*').single();
  }
  if (res.error) {
    if (isPermissionDeniedError(res.error)) {
      return callServerLedger<PartyRecord>('/api/debts-ledger/parties', 'POST', actionToken, input);
    }
    throw new Error(formatSupabaseError('تعذر إضافة الشخص', res.error));
  }
  return normalizeParty(res.data as AnyRow);
}

export async function updateParty(
  id: string,
  input: PartyInput,
  actionToken?: string | null
): Promise<PartyRecord> {
  if (id.startsWith('debt-')) {
    return callServerLedger<PartyRecord>(
      `/api/debts-ledger/parties/${encodeURIComponent(id)}`,
      'PATCH',
      actionToken,
      input
    );
  }

  const client = assertClient();
  const payload: AnyRow = {
    name: input.name.trim(),
    phone: input.phone.trim() || null,
  };
  if (detectedPartyCols.hasNotes) {
    payload[detectedPartyCols.notesCol] = input.notes?.trim() || null;
  }

  let res = await client
    .from('parties')
    .update(payload)
    .eq('id', id)
    .select('*')
    .single();
  if (res.error && res.error.message.toLowerCase().includes('notes')) {
    detectedPartyCols.hasNotes = false;
    delete payload[detectedPartyCols.notesCol];
    res = await client.from('parties').update(payload).eq('id', id).select('*').single();
  }
  if (res.error) {
    if (isPermissionDeniedError(res.error)) {
      return callServerLedger<PartyRecord>(
        `/api/debts-ledger/parties/${encodeURIComponent(id)}`,
        'PATCH',
        actionToken,
        input
      );
    }
    throw new Error(formatSupabaseError('تعذر تعديل بيانات الشخص', res.error));
  }
  return normalizeParty(res.data as AnyRow);
}

export async function deleteParty(id: string, actionToken?: string | null): Promise<void> {
  if (id.startsWith('debt-')) {
    await callServerLedger(`/api/debts-ledger/parties/${encodeURIComponent(id)}`, 'DELETE', actionToken);
    return;
  }
  const client = assertClient();
  const { error } = await client.from('parties').delete().eq('id', id);
  if (error) {
    if (isPermissionDeniedError(error)) {
      await callServerLedger(`/api/debts-ledger/parties/${encodeURIComponent(id)}`, 'DELETE', actionToken);
      return;
    }
    throw new Error(formatSupabaseError('تعذر حذف الشخص', error));
  }
}

export async function createInvoice(
  input: InvoiceInput,
  actionToken?: string | null
): Promise<InvoiceRecord> {
  if (input.partyId.startsWith('debt-')) {
    return callServerLedger<InvoiceRecord>('/api/debts-ledger/invoices', 'POST', actionToken, input);
  }

  const client = assertClient();
  const payload: AnyRow = {
    party_id: input.partyId,
    [detectedInvoiceCols.dateCol]: input.date,
    [detectedInvoiceCols.descCol]: input.description.trim(),
    amount: Number(input.amount),
    [detectedInvoiceCols.docCol]: input.docNumber.trim() || null,
  };

  const { data, error } = await client.from('invoices').insert(payload).select('*').single();
  if (error) {
    if (isPermissionDeniedError(error)) {
      return callServerLedger<InvoiceRecord>('/api/debts-ledger/invoices', 'POST', actionToken, input);
    }
    throw new Error(formatSupabaseError('تعذر إضافة الفاتورة', error));
  }
  return normalizeInvoice(data as AnyRow);
}

export async function updateInvoice(
  id: string,
  input: InvoiceInput,
  actionToken?: string | null
): Promise<InvoiceRecord> {
  if (id.startsWith('inv-') || input.partyId.startsWith('debt-')) {
    return callServerLedger<InvoiceRecord>(
      `/api/debts-ledger/invoices/${encodeURIComponent(id)}`,
      'PATCH',
      actionToken,
      input
    );
  }

  const client = assertClient();
  const payload: AnyRow = {
    party_id: input.partyId,
    [detectedInvoiceCols.dateCol]: input.date,
    [detectedInvoiceCols.descCol]: input.description.trim(),
    amount: Number(input.amount),
    [detectedInvoiceCols.docCol]: input.docNumber.trim() || null,
  };

  const { data, error } = await client
    .from('invoices')
    .update(payload)
    .eq('id', id)
    .select('*')
    .single();
  if (error) {
    if (isPermissionDeniedError(error)) {
      return callServerLedger<InvoiceRecord>(
        `/api/debts-ledger/invoices/${encodeURIComponent(id)}`,
        'PATCH',
        actionToken,
        input
      );
    }
    throw new Error(formatSupabaseError('تعذر تعديل الفاتورة', error));
  }
  return normalizeInvoice(data as AnyRow);
}

export async function deleteInvoice(id: string, actionToken?: string | null): Promise<void> {
  if (id.startsWith('inv-')) {
    await callServerLedger(`/api/debts-ledger/invoices/${encodeURIComponent(id)}`, 'DELETE', actionToken);
    return;
  }
  const client = assertClient();
  const { error } = await client.from('invoices').delete().eq('id', id);
  if (error) {
    if (isPermissionDeniedError(error)) {
      await callServerLedger(`/api/debts-ledger/invoices/${encodeURIComponent(id)}`, 'DELETE', actionToken);
      return;
    }
    throw new Error(formatSupabaseError('تعذر حذف الفاتورة', error));
  }
}

export async function createPayment(
  input: PaymentInput,
  actionToken?: string | null
): Promise<PaymentRecord> {
  if (input.partyId.startsWith('debt-')) {
    return callServerLedger<PaymentRecord>('/api/debts-ledger/payments', 'POST', actionToken, input);
  }

  const client = assertClient();
  const payload: AnyRow = {
    party_id: input.partyId,
    [detectedPaymentCols.dateCol]: input.date,
    amount: Number(input.amount),
    [detectedPaymentCols.methodCol]: input.method.trim() || 'نقداً',
    [detectedPaymentCols.noteCol]: input.note.trim() || null,
  };

  const { data, error } = await client.from('payments').insert(payload).select('*').single();
  if (error) {
    if (isPermissionDeniedError(error)) {
      return callServerLedger<PaymentRecord>('/api/debts-ledger/payments', 'POST', actionToken, input);
    }
    throw new Error(formatSupabaseError('تعذر إضافة الدفعة', error));
  }
  return normalizePayment(data as AnyRow);
}

export async function updatePayment(
  id: string,
  input: PaymentInput,
  actionToken?: string | null
): Promise<PaymentRecord> {
  if (id.startsWith('pay-') || input.partyId.startsWith('debt-')) {
    return callServerLedger<PaymentRecord>(
      `/api/debts-ledger/payments/${encodeURIComponent(id)}`,
      'PATCH',
      actionToken,
      input
    );
  }

  const client = assertClient();
  const payload: AnyRow = {
    party_id: input.partyId,
    [detectedPaymentCols.dateCol]: input.date,
    amount: Number(input.amount),
    [detectedPaymentCols.methodCol]: input.method.trim() || 'نقداً',
    [detectedPaymentCols.noteCol]: input.note.trim() || null,
  };

  const { data, error } = await client
    .from('payments')
    .update(payload)
    .eq('id', id)
    .select('*')
    .single();
  if (error) {
    if (isPermissionDeniedError(error)) {
      return callServerLedger<PaymentRecord>(
        `/api/debts-ledger/payments/${encodeURIComponent(id)}`,
        'PATCH',
        actionToken,
        input
      );
    }
    throw new Error(formatSupabaseError('تعذر تعديل الدفعة', error));
  }
  return normalizePayment(data as AnyRow);
}

export async function deletePayment(id: string, actionToken?: string | null): Promise<void> {
  if (id.startsWith('pay-')) {
    await callServerLedger(`/api/debts-ledger/payments/${encodeURIComponent(id)}`, 'DELETE', actionToken);
    return;
  }
  const client = assertClient();
  const { error } = await client.from('payments').delete().eq('id', id);
  if (error) {
    if (isPermissionDeniedError(error)) {
      await callServerLedger(`/api/debts-ledger/payments/${encodeURIComponent(id)}`, 'DELETE', actionToken);
      return;
    }
    throw new Error(formatSupabaseError('تعذر حذف الدفعة', error));
  }
}
