/**
 * Reusable append-only khata ledger module.
 * All money amounts are strictly positive safe integers in paise (₹1 = 100 paise).
 * Entries are never mutated or deleted; corrections are recorded as reversing entries.
 */
import type { LedgerEntry, LedgerEntryType, Order, PaymentMode } from '../../types/domain';

export function assertSafePaise(amountPaise: number, label = 'amountPaise'): number {
  if (!Number.isInteger(amountPaise) || !Number.isSafeInteger(amountPaise)) {
    throw new Error(`${label} must be a safe integer in paise, got ${amountPaise}`);
  }
  if (amountPaise < 0) {
    throw new Error(`${label} must be non-negative, got ${amountPaise}`);
  }
  return amountPaise;
}

export function rupeesToPaise(rupees: number | string): number {
  const num = typeof rupees === 'string' ? Number(rupees.replace(/[₹,\s]/g, '')) : rupees;
  if (!Number.isFinite(num) || num < 0) {
    throw new Error(`Invalid rupee amount: ${rupees}`);
  }
  return Math.round(num * 100);
}

export function formatPaise(amountPaise: number, locale: 'en' | 'ta' = 'en'): string {
  const safe = Number.isFinite(amountPaise) ? Math.trunc(amountPaise) : 0;
  const sign = safe < 0 ? '-' : '';
  const abs = Math.abs(safe);
  const rupees = Math.floor(abs / 100);
  const paise = abs % 100;
  const formattedRupees = new Intl.NumberFormat(locale === 'ta' ? 'en-IN' : 'en-IN').format(rupees);
  return paise === 0
    ? `${sign}₹${formattedRupees}`
    : `${sign}₹${formattedRupees}.${String(paise).padStart(2, '0')}`;
}

export function calculateOrderGrossPaise(order: Pick<Order, 'garments' | 'discountPaise' | 'isAlteration' | 'alterationWaived'>): number {
  if (order.isAlteration && order.alterationWaived) return 0;
  const itemsTotal = order.garments.reduce((sum, g) => {
    const unit = assertSafePaise(g.unitPricePaise, 'unitPricePaise');
    const qty = Math.max(0, Math.trunc(g.quantity));
    const extra = assertSafePaise(g.extraChargesPaise || 0, 'extraChargesPaise');
    return sum + unit * qty + extra;
  }, 0);
  const discount = assertSafePaise(order.discountPaise || 0, 'discountPaise');
  return Math.max(0, itemsTotal - discount);
}

/**
 * Signed delta applied to customer balance (positive = increases amount due, negative = reduces amount due).
 * For a `reversal`, the delta is the exact inverse of the reversed entry.
 */
export function getLedgerEntrySignedDelta(
  entry: LedgerEntry,
  entriesById: Map<string, LedgerEntry>
): number {
  const amt = assertSafePaise(entry.amountPaise, 'entry.amountPaise');
  switch (entry.type) {
    case 'charge':
    case 'refund':
      return amt;
    case 'advance':
    case 'part_payment':
    case 'balance':
    case 'discount':
    case 'waiver':
      return -amt;
    case 'reversal': {
      if (!entry.reversesEntryId) return 0;
      const original = entriesById.get(entry.reversesEntryId);
      if (!original) return 0;
      return -getLedgerEntrySignedDelta(original, entriesById);
    }
    default:
      return 0;
  }
}

export function isPaymentType(type: LedgerEntryType): boolean {
  return type === 'advance' || type === 'part_payment' || type === 'balance';
}

export function createLedgerEntry(input: {
  id: string;
  orderId: string;
  customerId: string;
  type: LedgerEntryType;
  amountPaise: number;
  paymentMode?: PaymentMode;
  reference?: string;
  note: string;
  reversesEntryId?: string;
  createdBy: string;
  createdAt?: string;
}): LedgerEntry {
  const amountPaise = assertSafePaise(input.amountPaise);
  if (amountPaise === 0 && input.type !== 'waiver') {
    throw new Error('Ledger entry amount must be greater than zero');
  }
  if (input.type === 'reversal' && !input.reversesEntryId) {
    throw new Error('Reversal entry must specify reversesEntryId');
  }
  return {
    id: input.id,
    orderId: input.orderId,
    customerId: input.customerId,
    type: input.type,
    amountPaise,
    paymentMode: input.paymentMode,
    reference: input.reference?.trim() || undefined,
    note: input.note.trim() || input.type,
    reversesEntryId: input.reversesEntryId,
    createdBy: input.createdBy,
    createdAt: input.createdAt ?? new Date().toISOString(),
  };
}

export function createReversalEntry(
  original: LedgerEntry,
  options: { id: string; reason: string; createdBy: string; createdAt?: string },
  existingEntries: LedgerEntry[]
): LedgerEntry {
  const alreadyReversed = existingEntries.some(
    (e) => e.type === 'reversal' && e.reversesEntryId === original.id
  );
  if (alreadyReversed) {
    throw new Error(`Entry ${original.id} has already been reversed`);
  }
  if (original.type === 'reversal') {
    throw new Error('Cannot reverse a reversal entry directly; create a new entry instead');
  }
  return createLedgerEntry({
    id: options.id,
    orderId: original.orderId,
    customerId: original.customerId,
    type: 'reversal',
    amountPaise: original.amountPaise,
    paymentMode: original.paymentMode,
    reference: original.reference,
    note: `Reversal of ${original.type}: ${options.reason}`,
    reversesEntryId: original.id,
    createdBy: options.createdBy,
    createdAt: options.createdAt,
  });
}

export interface StatementLine {
  entry: LedgerEntry;
  signedDeltaPaise: number;
  runningBalancePaise: number;
  reversed: boolean;
}

export interface OrderBalanceSummary {
  orderId: string;
  chargedPaise: number;
  paidPaise: number;
  discountsAndWaiversPaise: number;
  refundsPaise: number;
  balanceDuePaise: number;
  lines: StatementLine[];
}

export function buildEntriesMap(entries: LedgerEntry[]): Map<string, LedgerEntry> {
  const map = new Map<string, LedgerEntry>();
  for (const e of entries) map.set(e.id, e);
  return map;
}

export function sortLedgerChronologically(entries: LedgerEntry[]): LedgerEntry[] {
  return [...entries].sort((a, b) => {
    const dt = a.createdAt.localeCompare(b.createdAt);
    return dt !== 0 ? dt : a.id.localeCompare(b.id);
  });
}

export function computeStatementLines(
  entries: LedgerEntry[],
  allEntriesForLookup?: LedgerEntry[]
): StatementLine[] {
  const lookup = buildEntriesMap(allEntriesForLookup ?? entries);
  const reversedIds = new Set(
    (allEntriesForLookup ?? entries)
      .filter((e) => e.type === 'reversal' && e.reversesEntryId)
      .map((e) => e.reversesEntryId as string)
  );
  const sorted = sortLedgerChronologically(entries);
  let running = 0;
  return sorted.map((entry) => {
    const delta = getLedgerEntrySignedDelta(entry, lookup);
    running += delta;
    return {
      entry,
      signedDeltaPaise: delta,
      runningBalancePaise: running,
      reversed: reversedIds.has(entry.id),
    };
  });
}

export function getOrderBalanceSummary(
  orderId: string,
  allEntries: LedgerEntry[]
): OrderBalanceSummary {
  const orderEntries = allEntries.filter((e) => e.orderId === orderId);
  const lookup = buildEntriesMap(allEntries);
  const lines = computeStatementLines(orderEntries, allEntries);

  let chargedPaise = 0;
  let paidPaise = 0;
  let discountsAndWaiversPaise = 0;
  let refundsPaise = 0;

  for (const e of orderEntries) {
    const amt = assertSafePaise(e.amountPaise);
    if (e.type === 'charge') chargedPaise += amt;
    else if (isPaymentType(e.type)) paidPaise += amt;
    else if (e.type === 'discount' || e.type === 'waiver') discountsAndWaiversPaise += amt;
    else if (e.type === 'refund') refundsPaise += amt;
    else if (e.type === 'reversal' && e.reversesEntryId) {
      const orig = lookup.get(e.reversesEntryId);
      if (!orig) continue;
      if (orig.type === 'charge') chargedPaise -= orig.amountPaise;
      else if (isPaymentType(orig.type)) paidPaise -= orig.amountPaise;
      else if (orig.type === 'discount' || orig.type === 'waiver') discountsAndWaiversPaise -= orig.amountPaise;
      else if (orig.type === 'refund') refundsPaise -= orig.amountPaise;
    }
  }

  const balanceDuePaise = lines.length > 0 ? lines[lines.length - 1].runningBalancePaise : 0;
  return {
    orderId,
    chargedPaise,
    paidPaise,
    discountsAndWaiversPaise,
    refundsPaise,
    balanceDuePaise,
    lines,
  };
}

export function getCustomerStatement(customerId: string, allEntries: LedgerEntry[]) {
  const customerEntries = allEntries.filter((e) => e.customerId === customerId);
  const lines = computeStatementLines(customerEntries, allEntries);
  const totalBalancePaise = lines.length > 0 ? lines[lines.length - 1].runningBalancePaise : 0;
  const orderIds = Array.from(new Set(customerEntries.map((e) => e.orderId)));
  const orderSummaries = orderIds.map((oid) => getOrderBalanceSummary(oid, allEntries));
  const reconciledSum = orderSummaries.reduce((sum, s) => sum + s.balanceDuePaise, 0);
  return {
    customerId,
    lines,
    orderSummaries,
    totalBalancePaise,
    reconciles: totalBalancePaise === reconciledSum,
  };
}

export interface DailyCashBook {
  date: string;
  byMode: Record<PaymentMode, number>;
  totalCollectedPaise: number;
  refundsPaise: number;
  netPaise: number;
  entryCount: number;
}

export function computeDailyCashBook(dateYmd: string, allEntries: LedgerEntry[]): DailyCashBook {
  const lookup = buildEntriesMap(allEntries);
  const byMode: Record<PaymentMode, number> = { cash: 0, upi: 0, bank: 0, card: 0 };
  let totalCollectedPaise = 0;
  let refundsPaise = 0;
  let entryCount = 0;

  for (const e of allEntries) {
    if (!e.createdAt.startsWith(dateYmd)) continue;
    const mode = e.paymentMode ?? 'cash';
    if (isPaymentType(e.type)) {
      byMode[mode] += e.amountPaise;
      totalCollectedPaise += e.amountPaise;
      entryCount++;
    } else if (e.type === 'refund') {
      byMode[mode] -= e.amountPaise;
      refundsPaise += e.amountPaise;
      entryCount++;
    } else if (e.type === 'reversal' && e.reversesEntryId) {
      const orig = lookup.get(e.reversesEntryId);
      if (orig && isPaymentType(orig.type)) {
        const origMode = orig.paymentMode ?? 'cash';
        byMode[origMode] -= orig.amountPaise;
        totalCollectedPaise -= orig.amountPaise;
        entryCount++;
      } else if (orig && orig.type === 'refund') {
        const origMode = orig.paymentMode ?? 'cash';
        byMode[origMode] += orig.amountPaise;
        refundsPaise -= orig.amountPaise;
        entryCount++;
      }
    }
  }

  return {
    date: dateYmd,
    byMode,
    totalCollectedPaise,
    refundsPaise,
    netPaise: totalCollectedPaise - refundsPaise,
    entryCount,
  };
}

export function computeOutstandingTotalPaise(allEntries: LedgerEntry[]): number {
  const orderIds = Array.from(new Set(allEntries.map((e) => e.orderId)));
  return orderIds.reduce((sum, oid) => {
    const bal = getOrderBalanceSummary(oid, allEntries).balanceDuePaise;
    return sum + (bal > 0 ? bal : 0);
  }, 0);
}
