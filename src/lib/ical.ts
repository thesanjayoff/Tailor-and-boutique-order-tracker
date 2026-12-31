/**
 * RFC 5545 compliant iCalendar (.ics) generator for trial appointments and delivery dates.
 */
import type { Customer, Order, TrialAppointment } from '../types/domain';
import { APP_NAME } from '../config/app';

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

function foldLine(line: string): string {
  // RFC 5545 recommends folding lines at 75 octets
  if (line.length <= 74) return line;
  const parts: string[] = [];
  let i = 0;
  while (i < line.length) {
    parts.push(i === 0 ? line.slice(i, i + 74) : ` ${line.slice(i, i + 73)}`);
    i += i === 0 ? 74 : 73;
  }
  return parts.join('\r\n');
}

function formatUtcStamp(iso: string): string {
  return iso.replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

function formatLocalDateTime(dateYmd: string, slotHHmm: string): string {
  const d = dateYmd.replace(/-/g, '');
  const t = slotHHmm.replace(':', '');
  return `${d}T${t}00`;
}

function addMinutesToDateTime(dateYmd: string, slotHHmm: string, mins: number): string {
  const [y, m, d] = dateYmd.split('-').map(Number);
  const [hh, mm] = slotHHmm.split(':').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, hh, mm + mins));
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${dt.getUTCFullYear()}${pad(dt.getUTCMonth() + 1)}${pad(dt.getUTCDate())}T${pad(dt.getUTCHours())}${pad(dt.getUTCMinutes())}00`;
}

export function generateIcsFeed(params: {
  shopName: string;
  trials: TrialAppointment[];
  orders: Order[];
  customers: Customer[];
  nowIso?: string;
}): string {
  const dtstamp = formatUtcStamp(params.nowIso ?? new Date().toISOString());
  const customerMap = new Map(params.customers.map((c) => [c.id, c]));
  const orderMap = new Map(params.orders.map((o) => [o.id, o]));

  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    `PRODID:-//${escapeIcsText(APP_NAME)}//Trial Schedule//EN`,
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(params.shopName)} - Trials & Deliveries`,
  ];

  for (const trial of params.trials) {
    if (trial.status === 'cancelled') continue;
    const customer = customerMap.get(trial.customerId);
    const order = orderMap.get(trial.orderId);
    const summary = `Trial: ${order?.orderNumber ?? trial.orderId} - ${customer?.nameEn ?? 'Customer'}`;
    lines.push('BEGIN:VEVENT');
    lines.push(foldLine(`UID:trial-${trial.id}@thaiyalkanakku.local`));
    lines.push(`DTSTAMP:${dtstamp}`);
    lines.push(`DTSTART:${formatLocalDateTime(trial.date, trial.slot)}`);
    lines.push(`DTEND:${addMinutesToDateTime(trial.date, trial.slot, trial.durationMinutes || 30)}`);
    lines.push(foldLine(`SUMMARY:${escapeIcsText(summary)}`));
    if (trial.notes) lines.push(foldLine(`DESCRIPTION:${escapeIcsText(trial.notes)}`));
    lines.push('STATUS:CONFIRMED');
    lines.push('END:VEVENT');
  }

  for (const order of params.orders) {
    if (order.deletedAt || !order.deliveryDate) continue;
    const customer = customerMap.get(order.customerId);
    const dateCompact = order.deliveryDate.replace(/-/g, '');
    const summary = `Delivery: ${order.orderNumber} (${order.tagNumber}) - ${customer?.nameEn ?? 'Customer'}`;
    lines.push('BEGIN:VEVENT');
    lines.push(foldLine(`UID:delivery-${order.id}@thaiyalkanakku.local`));
    lines.push(`DTSTAMP:${dtstamp}`);
    lines.push(`DTSTART;VALUE=DATE:${dateCompact}`);
    lines.push(foldLine(`SUMMARY:${escapeIcsText(summary)}`));
    if (order.notes) lines.push(foldLine(`DESCRIPTION:${escapeIcsText(order.notes)}`));
    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n') + '\r\n';
}
