import 'dotenv/config';
import express, { Request, Response } from 'express';
import crypto from 'node:crypto';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import {
  generateMonthlyDebtReport,
  getAmmanParts,
  getNextRunDisplay,
  isExternalDispatchConfigured,
  readMonthlyState,
  startMonthlyReportScheduler,
  updateMonthlySchedule,
} from './server/monthlyReport.ts';
import {
  computeBalancesFromStore,
  createLedgerInvoice,
  createLedgerParty,
  createLedgerPayment,
  deleteLedgerInvoice,
  deleteLedgerParty,
  deleteLedgerPayment,
  readLedgerStore,
  updateLedgerInvoice,
  updateLedgerParty,
  updateLedgerPayment,
} from './server/ledgerStore.ts';

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

const PASSCODE_SALT = '66368ace5755c31a8c27ab5a7d3cd709';
const PASSCODE_HASH_HEX =
  '77bb375db049afd8b96f21cd2f8394930e582e5a989df00622db706d11323a9d7ce8cfbe2e467bb54396a7a5f4190003e521644fe5ca8acda3774c187e7c8a32';

const TOKEN_TTL_MS = 30 * 60 * 1000;
const MAX_FAILED_ATTEMPTS = 10;
const LOCKOUT_WINDOW_MS = 5 * 60 * 1000;

const activeTokens = new Map<string, number>();
const failedAttemptsByIp = new Map<string, { count: number; resetAt: number }>();

function cleanupExpiredState() {
  const now = Date.now();
  for (const [token, expiresAt] of activeTokens.entries()) {
    if (expiresAt <= now) {
      activeTokens.delete(token);
    }
  }
  for (const [ip, record] of failedAttemptsByIp.entries()) {
    if (record.resetAt <= now) {
      failedAttemptsByIp.delete(ip);
    }
  }
}

function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || 'unknown';
}

function verifyPasscodeValue(candidate: string): boolean {
  const normalized = candidate.trim();
  if (!normalized || normalized.length > 128) return false;

  const envPasscode = process.env.ACTION_PASSCODE?.trim();
  if (envPasscode) {
    const candidateDigest = crypto.createHash('sha256').update(normalized, 'utf8').digest();
    const expectedDigest = crypto.createHash('sha256').update(envPasscode, 'utf8').digest();
    return crypto.timingSafeEqual(candidateDigest, expectedDigest);
  }

  const derived = crypto.scryptSync(normalized, PASSCODE_SALT, 64);
  const expected = Buffer.from(PASSCODE_HASH_HEX, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || typeof authHeader !== 'string') return null;
  if (!authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  return token || null;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '16kb' }));

  app.post('/api/action-auth/verify', (req: Request, res: Response) => {
    cleanupExpiredState();
    res.setHeader('Cache-Control', 'no-store');

    const ip = getClientIp(req);
    const attemptState = failedAttemptsByIp.get(ip);
    const now = Date.now();

    if (attemptState && attemptState.count >= MAX_FAILED_ATTEMPTS && attemptState.resetAt > now) {
      res.status(429).json({
        error: 'تم تجاوز عدد المحاولات المسموح به. يرجى الانتظار بضع دقائق ثم المحاولة مجدداً.',
      });
      return;
    }

    const passcode = req.body?.passcode;
    if (typeof passcode !== 'string' || !passcode.trim()) {
      res.status(400).json({ error: 'يرجى إدخال كلمة السر.' });
      return;
    }

    if (!verifyPasscodeValue(passcode)) {
      const current = failedAttemptsByIp.get(ip);
      if (!current || current.resetAt <= now) {
        failedAttemptsByIp.set(ip, { count: 1, resetAt: now + LOCKOUT_WINDOW_MS });
      } else {
        failedAttemptsByIp.set(ip, { count: current.count + 1, resetAt: current.resetAt });
      }
      res.status(401).json({ error: 'كلمة السر غير صحيحة.' });
      return;
    }

    failedAttemptsByIp.delete(ip);
    const token = crypto.randomBytes(32).toString('hex');
    activeTokens.set(token, now + TOKEN_TTL_MS);

    res.json({
      token,
      expiresInSeconds: Math.floor(TOKEN_TTL_MS / 1000),
    });
  });

  app.get('/api/action-auth/status', (req: Request, res: Response) => {
    cleanupExpiredState();
    res.setHeader('Cache-Control', 'no-store');

    const token = extractBearerToken(req);
    if (!token) {
      res.json({ unlocked: false });
      return;
    }

    const expiresAt = activeTokens.get(token);
    if (!expiresAt || expiresAt <= Date.now()) {
      activeTokens.delete(token);
      res.json({ unlocked: false });
      return;
    }

    // Refresh sliding TTL while actively working
    activeTokens.set(token, Date.now() + TOKEN_TTL_MS);
    res.json({ unlocked: true });
  });

  app.post('/api/action-auth/lock', (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const token = extractBearerToken(req);
    if (token) {
      activeTokens.delete(token);
    }
    res.json({ locked: true });
  });

  app.get('/api/monthly-report/status', async (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const state = await readMonthlyState();
      const ammanNow = getAmmanParts(new Date());
      res.json({
        schedule: state.schedule,
        lastAutoRunMonth: state.lastAutoRunMonth,
        latestReport: state.latestReport,
        nextRunDisplay: getNextRunDisplay(state.schedule),
        ammanNow,
        externalDispatch: isExternalDispatchConfigured(),
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'تعذر قراءة حالة الملخص الشهري.',
      });
    }
  });

  app.post('/api/monthly-report/generate', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const threshold =
        typeof req.body?.threshold === 'number' && Number.isFinite(req.body.threshold)
          ? req.body.threshold
          : undefined;
      const snapshot = await generateMonthlyDebtReport('manual', threshold);
      const state = await readMonthlyState();
      res.json({
        snapshot,
        nextRunDisplay: getNextRunDisplay(state.schedule),
        externalDispatch: isExternalDispatchConfigured(),
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'تعذر توليد الملخص الشهري.',
      });
    }
  });

  app.post('/api/monthly-report/settings', async (req: Request, res: Response) => {
    cleanupExpiredState();
    res.setHeader('Cache-Control', 'no-store');

    const token = extractBearerToken(req);
    const expiresAt = token ? activeTokens.get(token) : undefined;
    if (!token || !expiresAt || expiresAt <= Date.now()) {
      res.status(401).json({ error: 'يرجى التحقق من كلمة السر أولاً لتعديل الإعدادات.' });
      return;
    }

    try {
      const updated = await updateMonthlySchedule({
        enabled: req.body?.enabled,
        phoneDisplay: req.body?.phoneDisplay,
        dayOfMonth: req.body?.dayOfMonth,
        hour: req.body?.hour,
        minute: req.body?.minute,
        debtAlertThreshold: req.body?.debtAlertThreshold,
      });
      res.json({
        schedule: updated.schedule,
        nextRunDisplay: getNextRunDisplay(updated.schedule),
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'تعذر حفظ إعدادات الملخص الشهري.',
      });
    }
  });

  const requireValidActionToken = (req: Request, res: Response): boolean => {
    cleanupExpiredState();
    const token = extractBearerToken(req);
    const expiresAt = token ? activeTokens.get(token) : undefined;
    if (!token || !expiresAt || expiresAt <= Date.now()) {
      res.status(401).json({ error: 'يرجى التحقق من كلمة السر أولاً لإجراء أي تعديل.' });
      return false;
    }
    return true;
  };

  app.get('/api/debts-ledger', async (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const store = await readLedgerStore();
      const balances = computeBalancesFromStore(store);
      res.json({
        parties: store.parties,
        invoices: store.invoices,
        payments: store.payments,
        balances,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'تعذر تحميل سجل الديون والسداد.',
      });
    }
  });

  app.post('/api/debts-ledger/parties', async (req: Request, res: Response) => {
    if (!requireValidActionToken(req, res)) return;
    try {
      const created = await createLedgerParty({
        name: String(req.body?.name || ''),
        phone: String(req.body?.phone || ''),
        notes: String(req.body?.notes || ''),
      });
      res.json(created);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'تعذر إضافة الشخص.' });
    }
  });

  app.patch('/api/debts-ledger/parties/:id', async (req: Request, res: Response) => {
    if (!requireValidActionToken(req, res)) return;
    try {
      const updated = await updateLedgerParty(String(req.params.id), {
        name: String(req.body?.name || ''),
        phone: String(req.body?.phone || ''),
        notes: String(req.body?.notes || ''),
      });
      res.json(updated);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'تعذر تعديل الشخص.' });
    }
  });

  app.delete('/api/debts-ledger/parties/:id', async (req: Request, res: Response) => {
    if (!requireValidActionToken(req, res)) return;
    try {
      await deleteLedgerParty(String(req.params.id));
      res.json({ deleted: true });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'تعذر حذف الشخص.' });
    }
  });

  app.post('/api/debts-ledger/invoices', async (req: Request, res: Response) => {
    if (!requireValidActionToken(req, res)) return;
    try {
      const created = await createLedgerInvoice({
        partyId: String(req.body?.partyId || ''),
        date: String(req.body?.date || ''),
        description: String(req.body?.description || ''),
        amount: Number(req.body?.amount || 0),
        docNumber: String(req.body?.docNumber || ''),
      });
      res.json(created);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'تعذر إضافة الفاتورة.' });
    }
  });

  app.patch('/api/debts-ledger/invoices/:id', async (req: Request, res: Response) => {
    if (!requireValidActionToken(req, res)) return;
    try {
      const updated = await updateLedgerInvoice(String(req.params.id), {
        partyId: String(req.body?.partyId || ''),
        date: String(req.body?.date || ''),
        description: String(req.body?.description || ''),
        amount: Number(req.body?.amount || 0),
        docNumber: String(req.body?.docNumber || ''),
      });
      res.json(updated);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'تعذر تعديل الفاتورة.' });
    }
  });

  app.delete('/api/debts-ledger/invoices/:id', async (req: Request, res: Response) => {
    if (!requireValidActionToken(req, res)) return;
    try {
      await deleteLedgerInvoice(String(req.params.id));
      res.json({ deleted: true });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'تعذر حذف الفاتورة.' });
    }
  });

  app.post('/api/debts-ledger/payments', async (req: Request, res: Response) => {
    if (!requireValidActionToken(req, res)) return;
    try {
      const created = await createLedgerPayment({
        partyId: String(req.body?.partyId || ''),
        date: String(req.body?.date || ''),
        amount: Number(req.body?.amount || 0),
        method: String(req.body?.method || 'نقداً'),
        note: String(req.body?.note || ''),
      });
      res.json(created);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'تعذر إضافة الدفعة.' });
    }
  });

  app.patch('/api/debts-ledger/payments/:id', async (req: Request, res: Response) => {
    if (!requireValidActionToken(req, res)) return;
    try {
      const updated = await updateLedgerPayment(String(req.params.id), {
        partyId: String(req.body?.partyId || ''),
        date: String(req.body?.date || ''),
        amount: Number(req.body?.amount || 0),
        method: String(req.body?.method || 'نقداً'),
        note: String(req.body?.note || ''),
      });
      res.json(updated);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'تعذر تعديل الدفعة.' });
    }
  });

  app.delete('/api/debts-ledger/payments/:id', async (req: Request, res: Response) => {
    if (!requireValidActionToken(req, res)) return;
    try {
      await deleteLedgerPayment(String(req.params.id));
      res.json({ deleted: true });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'تعذر حذف الدفعة.' });
    }
  });

  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(import.meta.dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  startMonthlyReportScheduler();

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
