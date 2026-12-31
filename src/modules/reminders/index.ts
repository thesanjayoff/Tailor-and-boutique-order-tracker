/**
 * Reusable respectful reminder & messaging library.
 * - Click-to-chat WhatsApp (wa.me) and SMS links from the shop's own phone
 * - Enforces quiet hours, daily per-customer caps, and opt-out respect
 * - Logs only template key + timestamp (never stores sent message bodies)
 * - Optional WhatsApp Business / SMS DLT adapters included OFF by default
 */
import type { Locale, MessageLogEntry, MessageTemplate } from '../../types/domain';

export interface ReminderVariables {
  customerName: string;
  shopName: string;
  orderNumber?: string;
  tagNumber?: string;
  deliveryDate?: string;
  trialDate?: string;
  balance?: string;
  reason?: string;
  newDate?: string;
  festivalName?: string;
  cutoffDate?: string;
  statusUrl?: string;
}

export interface ReminderPolicy {
  quietHoursStart: string; // HH:mm
  quietHoursEnd: string;   // HH:mm
  dailyCapPerCustomer: number;
  respectOptOut: boolean;
}

export function sanitizePhoneForIndia(phone?: string): string {
  if (!phone) return '';
  const digits = phone.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 11 && digits.startsWith('0')) return `91${digits.slice(1)}`;
  return digits;
}

export function isWithinQuietHours(now: Date, startHHmm: string, endHHmm: string): boolean {
  const [sh, sm] = startHHmm.split(':').map(Number);
  const [eh, em] = endHHmm.split(':').map(Number);
  if ([sh, sm, eh, em].some((n) => !Number.isFinite(n))) return false;
  const cur = now.getHours() * 60 + now.getMinutes();
  const start = sh * 60 + sm;
  const end = eh * 60 + em;
  if (start === end) return false;
  // Overnight quiet window (e.g. 21:00 to 08:30)
  if (start > end) {
    return cur >= start || cur < end;
  }
  return cur >= start && cur < end;
}

export function countMessagesSentToday(
  customerId: string,
  logs: MessageLogEntry[],
  now: Date = new Date()
): number {
  const ymd = now.toISOString().slice(0, 10);
  return logs.filter((l) => l.customerId === customerId && l.sentAt.startsWith(ymd)).length;
}

export function checkReminderAllowed(params: {
  customerId: string;
  optedOut?: boolean;
  logs: MessageLogEntry[];
  policy: ReminderPolicy;
  now?: Date;
}): { allowed: boolean; reason?: 'opted_out' | 'quiet_hours' | 'daily_cap' } {
  const now = params.now ?? new Date();
  if (params.policy.respectOptOut && params.optedOut) {
    return { allowed: false, reason: 'opted_out' };
  }
  if (isWithinQuietHours(now, params.policy.quietHoursStart, params.policy.quietHoursEnd)) {
    return { allowed: false, reason: 'quiet_hours' };
  }
  if (countMessagesSentToday(params.customerId, params.logs, now) >= params.policy.dailyCapPerCustomer) {
    return { allowed: false, reason: 'daily_cap' };
  }
  return { allowed: true };
}

export function renderTemplate(
  template: MessageTemplate,
  locale: Locale,
  vars: ReminderVariables
): string {
  const raw = locale === 'ta' ? template.bodyTa : template.bodyEn;
  return raw.replace(/\{(\w+)\}/g, (_, key: string) => {
    const val = (vars as unknown as Record<string, string | undefined>)[key];
    return val !== undefined && val !== '' ? String(val) : '';
  }).replace(/\s{2,}/g, ' ').trim();
}

export function buildWhatsAppLink(phone: string, message: string): string {
  const normalized = sanitizePhoneForIndia(phone);
  const encoded = encodeURIComponent(message);
  if (!normalized) {
    return `https://wa.me/?text=${encoded}`;
  }
  return `https://wa.me/${normalized}?text=${encoded}`;
}

export function buildSmsLink(phone: string, message: string): string {
  const normalized = sanitizePhoneForIndia(phone);
  const encoded = encodeURIComponent(message);
  const num = normalized ? `+${normalized}` : '';
  return `sms:${num}?body=${encoded}`;
}

/**
 * Optional provider adapter interface for shops that separately register
 * WhatsApp Business API (Meta opt-in) or commercial SMS (TRAI DLT).
 * Strictly OFF by default.
 */
export interface MessagingProviderAdapter {
  id: 'whatsapp_business' | 'sms_dlt';
  requiresRegistrationNote: string;
  send(params: {
    toPhone: string;
    templateKey: MessageTemplate['key'];
    renderedMessage: string;
    consentConfirmed: boolean;
  }): Promise<{ ok: boolean; status: string; providerMessageId?: string }>;
}

export function createDisabledMessagingAdapter(
  id: 'whatsapp_business' | 'sms_dlt'
): MessagingProviderAdapter {
  return {
    id,
    requiresRegistrationNote:
      id === 'sms_dlt'
        ? 'Requires TRAI DLT Principal Entity, Header, and Template registration in India.'
        : 'Requires Meta WhatsApp Business API approval, explicit opt-in consent, and opt-out button.',
    async send({ consentConfirmed }) {
      if (!consentConfirmed) {
        return { ok: false, status: 'blocked: explicit customer opt-in consent required' };
      }
      return {
        ok: false,
        status: 'disabled: bulk messaging provider adapters are off by default; use click-to-chat from your own phone',
      };
    },
  };
}
