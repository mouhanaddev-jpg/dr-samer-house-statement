export interface PartyRecord {
  id: string;
  name: string;
  phone: string;
  notes: string;
  createdAt?: string;
}

export interface PartyBalanceRecord {
  partyId: string;
  name: string;
  phone: string;
  notes: string;
  totalInvoices: number;
  totalPaid: number;
  balance: number;
}

export interface InvoiceRecord {
  id: string;
  partyId: string;
  date: string;
  description: string;
  amount: number;
  docNumber: string;
  createdAt?: string;
}

export interface PaymentRecord {
  id: string;
  partyId: string;
  date: string;
  amount: number;
  method: string;
  note: string;
  createdAt?: string;
}

export interface PartyInput {
  name: string;
  phone: string;
  notes?: string;
}

export interface InvoiceInput {
  partyId: string;
  date: string;
  description: string;
  amount: number;
  docNumber: string;
}

export interface PaymentInput {
  partyId: string;
  date: string;
  amount: number;
  method: string;
  note: string;
}

export const SUPERVISOR_NAME = 'الدكتور سامر محمود عبدالله المناصرة';

export const formatJOD = (value: number): string => {
  const num = Number.isFinite(value) ? value : 0;
  return num.toLocaleString('en-US', {
    minimumFractionDigits: 3,
    maximumFractionDigits: 3,
  });
};

export const normalizePhoneForWhatsApp = (phone: string): string => {
  const digits = phone.replace(/[^\d+]/g, '');
  if (!digits) return '';
  if (digits.startsWith('+')) {
    return digits.slice(1);
  }
  if (digits.startsWith('00')) {
    return digits.slice(2);
  }
  if (digits.startsWith('07') && digits.length === 10) {
    return `962${digits.slice(1)}`;
  }
  return digits.replace(/\D/g, '');
};
