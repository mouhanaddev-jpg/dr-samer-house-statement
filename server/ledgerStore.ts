import fs from 'node:fs/promises';
import path from 'node:path';
import { RAW_DEBTS } from '../src/data/constructionData.ts';
import {
  InvoiceInput,
  InvoiceRecord,
  PartyBalanceRecord,
  PartyInput,
  PartyRecord,
  PaymentInput,
  PaymentRecord,
} from '../src/types/ledger.ts';

const LEDGER_FILE_PATH = path.resolve(process.cwd(), '.debts-ledger.json');

export interface LedgerPersistedData {
  parties: PartyRecord[];
  invoices: InvoiceRecord[];
  payments: PaymentRecord[];
}

function buildInitialLedgerFromImage(): LedgerPersistedData {
  const parties: PartyRecord[] = [];
  const invoices: InvoiceRecord[] = [];
  const payments: PaymentRecord[] = [];

  RAW_DEBTS.forEach(([name, originalDebt, paid, note], idx) => {
    const num = idx + 1;
    const partyId = `debt-${num}`;
    parties.push({
      id: partyId,
      name,
      phone: '',
      notes: note,
      createdAt: '2026-10-11T00:00:00.000Z',
    });

    if (originalDebt > 0) {
      invoices.push({
        id: `inv-init-${num}`,
        partyId,
        date: '2026-10-11',
        description: `أصل الدين — ${name}`,
        amount: originalDebt,
        docNumber: `DEBT-${String(num).padStart(2, '0')}`,
        createdAt: '2026-10-11T00:00:00.000Z',
      });
    }

    if (paid > 0) {
      if (name === 'محمد الهنيني' && paid === 10000) {
        payments.push(
          {
            id: `pay-init-${num}-1`,
            partyId,
            date: '2026-05-15',
            amount: 5000,
            method: 'تحويل بنكي',
            note: 'الدفعة الأولى تحويل بنكي سنة 2026',
            createdAt: '2026-05-15T00:00:00.000Z',
          },
          {
            id: `pay-init-${num}-2`,
            partyId,
            date: '2026-09-15',
            amount: 5000,
            method: 'تحويل بنكي',
            note: 'الدفعة الثانية تحويل بنكي سنة 2026',
            createdAt: '2026-09-15T00:00:00.000Z',
          }
        );
      } else {
        payments.push({
          id: `pay-init-${num}`,
          partyId,
          date: '2026-10-11',
          amount: paid,
          method: 'مسدد سابقاً',
          note: note || 'دفعة منقولة من كشف الذمم',
          createdAt: '2026-10-11T00:00:00.000Z',
        });
      }
    }
  });

  return { parties, invoices, payments };
}

export async function readLedgerStore(): Promise<LedgerPersistedData> {
  try {
    const raw = await fs.readFile(LEDGER_FILE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<LedgerPersistedData>;
    if (Array.isArray(parsed.parties) && Array.isArray(parsed.invoices) && Array.isArray(parsed.payments)) {
      return {
        parties: parsed.parties,
        invoices: parsed.invoices,
        payments: parsed.payments,
      };
    }
  } catch {
    // Initialize from exact image baseline if file doesn't exist yet
  }
  const initial = buildInitialLedgerFromImage();
  await writeLedgerStore(initial);
  return initial;
}

async function writeLedgerStore(data: LedgerPersistedData): Promise<void> {
  await fs.writeFile(LEDGER_FILE_PATH, JSON.stringify(data, null, 2), 'utf8');
}

export function computeBalancesFromStore(data: LedgerPersistedData): PartyBalanceRecord[] {
  const invTotals = new Map<string, number>();
  for (const inv of data.invoices) {
    invTotals.set(inv.partyId, (invTotals.get(inv.partyId) || 0) + Number(inv.amount || 0));
  }

  const payTotals = new Map<string, number>();
  for (const pay of data.payments) {
    payTotals.set(pay.partyId, (payTotals.get(pay.partyId) || 0) + Number(pay.amount || 0));
  }

  return data.parties
    .map((p): PartyBalanceRecord => {
      const totalInvoices = Number((invTotals.get(p.id) || 0).toFixed(3));
      const totalPaid = Number((payTotals.get(p.id) || 0).toFixed(3));
      const balance = Number((totalInvoices - totalPaid).toFixed(3));
      return {
        partyId: p.id,
        name: p.name,
        phone: p.phone,
        notes: p.notes,
        totalInvoices,
        totalPaid,
        balance,
      };
    })
    .sort((a, b) => b.balance - a.balance);
}

export async function createLedgerParty(input: PartyInput): Promise<PartyRecord> {
  const data = await readLedgerStore();
  const created: PartyRecord = {
    id: `debt-${Date.now()}`,
    name: input.name.trim(),
    phone: input.phone.trim(),
    notes: (input.notes || '').trim(),
    createdAt: new Date().toISOString(),
  };
  data.parties.push(created);
  await writeLedgerStore(data);
  return created;
}

export async function updateLedgerParty(id: string, input: PartyInput): Promise<PartyRecord> {
  const data = await readLedgerStore();
  const idx = data.parties.findIndex((p) => p.id === id);
  if (idx === -1) throw new Error('الشخص غير موجود.');
  data.parties[idx] = {
    ...data.parties[idx],
    name: input.name.trim(),
    phone: input.phone.trim(),
    notes: (input.notes || '').trim(),
  };
  await writeLedgerStore(data);
  return data.parties[idx];
}

export async function deleteLedgerParty(id: string): Promise<void> {
  const data = await readLedgerStore();
  data.parties = data.parties.filter((p) => p.id !== id);
  data.invoices = data.invoices.filter((i) => i.partyId !== id);
  data.payments = data.payments.filter((p) => p.partyId !== id);
  await writeLedgerStore(data);
}

export async function createLedgerInvoice(input: InvoiceInput): Promise<InvoiceRecord> {
  const data = await readLedgerStore();
  const created: InvoiceRecord = {
    id: `inv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    partyId: input.partyId,
    date: input.date,
    description: input.description.trim(),
    amount: Number(input.amount),
    docNumber: input.docNumber.trim(),
    createdAt: new Date().toISOString(),
  };
  data.invoices.push(created);
  await writeLedgerStore(data);
  return created;
}

export async function updateLedgerInvoice(id: string, input: InvoiceInput): Promise<InvoiceRecord> {
  const data = await readLedgerStore();
  const idx = data.invoices.findIndex((inv) => inv.id === id);
  if (idx === -1) throw new Error('الفاتورة غير موجودة.');
  data.invoices[idx] = {
    ...data.invoices[idx],
    partyId: input.partyId,
    date: input.date,
    description: input.description.trim(),
    amount: Number(input.amount),
    docNumber: input.docNumber.trim(),
  };
  await writeLedgerStore(data);
  return data.invoices[idx];
}

export async function deleteLedgerInvoice(id: string): Promise<void> {
  const data = await readLedgerStore();
  data.invoices = data.invoices.filter((inv) => inv.id !== id);
  await writeLedgerStore(data);
}

export async function createLedgerPayment(input: PaymentInput): Promise<PaymentRecord> {
  const data = await readLedgerStore();
  const created: PaymentRecord = {
    id: `pay-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    partyId: input.partyId,
    date: input.date,
    amount: Number(input.amount),
    method: input.method.trim() || 'نقداً',
    note: input.note.trim(),
    createdAt: new Date().toISOString(),
  };
  data.payments.push(created);
  await writeLedgerStore(data);
  return created;
}

export async function updateLedgerPayment(id: string, input: PaymentInput): Promise<PaymentRecord> {
  const data = await readLedgerStore();
  const idx = data.payments.findIndex((pay) => pay.id === id);
  if (idx === -1) throw new Error('الدفعة غير موجودة.');
  data.payments[idx] = {
    ...data.payments[idx],
    partyId: input.partyId,
    date: input.date,
    amount: Number(input.amount),
    method: input.method.trim() || 'نقداً',
    note: input.note.trim(),
  };
  await writeLedgerStore(data);
  return data.payments[idx];
}

export async function deleteLedgerPayment(id: string): Promise<void> {
  const data = await readLedgerStore();
  data.payments = data.payments.filter((pay) => pay.id !== id);
  await writeLedgerStore(data);
}
