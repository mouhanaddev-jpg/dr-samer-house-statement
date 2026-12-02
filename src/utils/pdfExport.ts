import {
  formatJOD,
  normalizePhoneForWhatsApp,
  PartyBalanceRecord,
  SUPERVISOR_NAME,
} from '../types/ledger';

function stripUnsupportedColorFunctions(clonedDoc: Document, rootEl: HTMLElement) {
  // Force light mode inside cloned PDF document
  clonedDoc.documentElement.classList.remove('dark');
  clonedDoc.body.style.background = '#ffffff';
  clonedDoc.body.style.color = '#1f2a37';

  // Ensure crisp A4 proportions regardless of current viewport width
  rootEl.style.width = '794px';
  rootEl.style.maxWidth = '794px';
  rootEl.style.minWidth = '794px';
  rootEl.style.padding = '34px';
  rootEl.style.backgroundColor = '#ffffff';
  rootEl.style.color = '#1f2a37';
  rootEl.style.borderRadius = '0px';
  rootEl.style.border = 'none';
  rootEl.style.boxShadow = 'none';

  // Guard against Tailwind v4 oklch/oklab computed colors that html2canvas 1.x cannot parse
  const allElements = rootEl.querySelectorAll<HTMLElement>('*');
  allElements.forEach((el) => {
    const computed = clonedDoc.defaultView?.getComputedStyle(el);
    if (!computed) return;

    const colorProps: Array<keyof CSSStyleDeclaration> = [
      'color',
      'backgroundColor',
      'borderColor',
      'borderTopColor',
      'borderRightColor',
      'borderBottomColor',
      'borderLeftColor',
    ];

    for (const prop of colorProps) {
      const val = computed[prop];
      if (typeof val === 'string' && (val.includes('oklch') || val.includes('oklab'))) {
        if (prop === 'color') el.style.color = '#1f2a37';
        else if (prop === 'backgroundColor') el.style.backgroundColor = 'transparent';
        else (el.style as unknown as Record<string, string>)[prop as string] = '#e5e1d8';
      }
    }
  });
}

export async function generateStatementA4Pdf(
  element: HTMLElement,
  partyName: string
): Promise<{ blob: Blob; fileName: string }> {
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
    import('html2canvas'),
    import('jspdf'),
  ]);

  const safeName = (partyName || 'statement')
    .replace(/[\\/:*?"<>|]/g, '-')
    .replace(/\s+/g, '_');
  const today = new Date().toISOString().slice(0, 10);
  const fileName = `كشف_حساب_${safeName}_${today}.pdf`;

  const canvas = await html2canvas(element, {
    scale: 2,
    useCORS: true,
    backgroundColor: '#ffffff',
    windowWidth: 900,
    onclone: (clonedDoc, clonedEl) => {
      stripUnsupportedColorFunctions(clonedDoc, clonedEl);
    },
  });

  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageWidthMm = 210;
  const pageHeightMm = 297;
  const imgWidthMm = pageWidthMm;
  const imgHeightMm = (canvas.height * imgWidthMm) / canvas.width;

  const imgData = canvas.toDataURL('image/jpeg', 0.95);

  let remainingHeight = imgHeightMm;
  let positionY = 0;

  pdf.addImage(imgData, 'JPEG', 0, positionY, imgWidthMm, imgHeightMm);
  remainingHeight -= pageHeightMm;

  while (remainingHeight > 2) {
    positionY -= pageHeightMm;
    pdf.addPage();
    pdf.addImage(imgData, 'JPEG', 0, positionY, imgWidthMm, imgHeightMm);
    remainingHeight -= pageHeightMm;
  }

  const blob = pdf.output('blob');
  return { blob, fileName };
}

export type WhatsAppSendResult =
  | { mode: 'shared' }
  | { mode: 'cancelled' }
  | { mode: 'fallback_wa'; hasPhone: boolean };

export async function sendStatementViaWhatsApp(
  element: HTMLElement,
  party: PartyBalanceRecord
): Promise<WhatsAppSendResult> {
  const { blob, fileName } = await generateStatementA4Pdf(element, party.name);

  const balanceText =
    party.balance > 0
      ? `الدين المتبقي: ${formatJOD(party.balance)} دينار`
      : `الحالة: مسدد بالكامل (${formatJOD(party.balance)} دينار)`;

  const message = [
    `السلام عليكم ${party.name}،`,
    `مرفق كشف الحساب الرسمي الصادر من ${SUPERVISOR_NAME}.`,
    `إجمالي الفواتير: ${formatJOD(party.totalInvoices)} دينار`,
    `إجمالي المدفوع: ${formatJOD(party.totalPaid)} دينار`,
    balanceText,
  ].join('\n');

  const file = new File([blob], fileName, { type: 'application/pdf' });

  // Primary path: Web Share API with file attachment (mobile / supported browsers -> choose WhatsApp directly)
  if (
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files: [file] })
  ) {
    try {
      await navigator.share({
        title: `كشف حساب — ${party.name}`,
        text: message,
        files: [file],
      });
      return { mode: 'shared' };
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return { mode: 'cancelled' };
      }
      // If native file share failed for another reason, fall through to download + wa.me
    }
  }

  // Fallback: Download PDF + open wa.me with stored phone number and summary message
  const url = URL.createObjectURL(blob);
  const downloadAnchor = document.createElement('a');
  downloadAnchor.href = url;
  downloadAnchor.download = fileName;
  document.body.appendChild(downloadAnchor);
  downloadAnchor.click();
  downloadAnchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);

  const cleanPhone = normalizePhoneForWhatsApp(party.phone || '');
  const encodedText = encodeURIComponent(message);
  const waHref = cleanPhone
    ? `https://wa.me/${cleanPhone}?text=${encodedText}`
    : `https://wa.me/?text=${encodedText}`;

  const waAnchor = document.createElement('a');
  waAnchor.href = waHref;
  waAnchor.target = '_blank';
  waAnchor.rel = 'noopener noreferrer';
  document.body.appendChild(waAnchor);
  waAnchor.click();
  waAnchor.remove();

  return { mode: 'fallback_wa', hasPhone: Boolean(cleanPhone) };
}
