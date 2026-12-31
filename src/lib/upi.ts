/**
 * UPI Deep Link builder & QR generator.
 * Displays the shop's own UPI QR only — the app NEVER processes or handles money.
 */
import QRCode from 'qrcode';

export interface UpiLinkParams {
  vpa: string;
  payeeName: string;
  amountPaise?: number;
  note?: string;
  transactionRef?: string;
}

export function buildUpiUri(params: UpiLinkParams): string {
  const vpa = params.vpa.trim();
  if (!vpa || !vpa.includes('@')) {
    throw new Error('Valid UPI ID (VPA) containing @ is required');
  }
  const search = new URLSearchParams();
  search.set('pa', vpa);
  if (params.payeeName.trim()) {
    search.set('pn', params.payeeName.trim().slice(0, 60));
  }
  if (params.amountPaise !== undefined && params.amountPaise > 0) {
    search.set('am', (params.amountPaise / 100).toFixed(2));
  }
  search.set('cu', 'INR');
  if (params.note?.trim()) {
    search.set('tn', params.note.trim().slice(0, 50));
  }
  if (params.transactionRef?.trim()) {
    search.set('tr', params.transactionRef.trim().slice(0, 35));
  }
  return `upi://pay?${search.toString()}`;
}

export async function generateUpiQrDataUrl(params: UpiLinkParams): Promise<string> {
  const uri = buildUpiUri(params);
  return QRCode.toDataURL(uri, {
    width: 240,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: { dark: '#1C1B22', light: '#FFFFFF' },
  });
}
