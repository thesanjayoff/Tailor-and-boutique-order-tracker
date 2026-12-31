/**
 * Export utilities: Excel (.xlsx), JSON backup (plain or AES-256-GCM encrypted),
 * and CSV helpers for reports and accounting hand-off.
 */
import * as XLSX from 'xlsx';
import type { AppState } from '../types/domain';
import {
  calculateOrderGrossPaise,
  formatPaise,
  getOrderBalanceSummary,
} from '../modules/ledger';
import { downloadTextFile } from './utils';
import {
  decryptJson,
  deriveAesKeyFromPassphrase,
  encryptJson,
  generateSaltBase64,
  type EncryptedEnvelope,
} from './crypto';

export function exportOrdersToExcel(state: AppState, filename = 'thaiyal-orders.xlsx'): void {
  const custMap = new Map(state.customers.map((c) => [c.id, c]));
  const stageMap = new Map(state.stages.map((s) => [s.id, s]));
  const workerMap = new Map(state.workers.map((w) => [w.id, w]));

  const rows = state.orders
    .filter((o) => !o.deletedAt)
    .map((o) => {
      const c = custMap.get(o.customerId);
      const bal = getOrderBalanceSummary(o.id, state.ledger);
      return {
        OrderNumber: o.orderNumber,
        TagNumber: o.tagNumber,
        CustomerEn: c?.nameEn ?? '',
        CustomerTa: c?.nameTa ?? '',
        Phone: c?.phone ?? '',
        Stage: stageMap.get(o.stageId)?.nameEn ?? o.stageId,
        DeliveryDate: o.deliveryDate,
        TrialDate: o.trialDate ?? '',
        Urgency: o.urgency,
        Worker: workerMap.get(o.assignedWorkerId ?? '')?.name ?? '',
        Pieces: o.garments.reduce((s, g) => s + g.quantity, 0),
        OrderTotalINR: (calculateOrderGrossPaise(o) / 100).toFixed(2),
        PaidINR: (bal.paidPaise / 100).toFixed(2),
        BalanceINR: (bal.balanceDuePaise / 100).toFixed(2),
      };
    });

  const ledgerRows = state.ledger.map((e) => ({
    Id: e.id,
    Date: e.createdAt,
    OrderId: e.orderId,
    Type: e.type,
    Mode: e.paymentMode ?? '',
    AmountINR: (e.amountPaise / 100).toFixed(2),
    AmountPaise: e.amountPaise,
    Reference: e.reference ?? '',
    Note: e.note,
    CreatedBy: e.createdBy,
    ReversesEntryId: e.reversesEntryId ?? '',
  }));

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Orders');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(ledgerRows), 'Ledger');
  XLSX.writeFile(wb, filename);
}

export async function createEncryptedBackup(state: AppState, passphrase: string): Promise<string> {
  if (!passphrase || passphrase.length < 6) {
    throw new Error('Backup passphrase must be at least 6 characters');
  }
  const salt = generateSaltBase64(16);
  const key = await deriveAesKeyFromPassphrase(passphrase, salt);
  const envelope = await encryptJson(
    { exportedAt: new Date().toISOString(), appVersion: '1.0.0', state },
    key,
    salt
  );
  return JSON.stringify(envelope, null, 2);
}

export async function restoreEncryptedBackup(
  rawJson: string,
  passphrase: string
): Promise<AppState> {
  const envelope = JSON.parse(rawJson) as EncryptedEnvelope;
  if (!envelope.salt) {
    throw new Error('Invalid encrypted backup: missing salt');
  }
  const key = await deriveAesKeyFromPassphrase(passphrase, envelope.salt);
  const decoded = await decryptJson<{ state: AppState }>(envelope, key);
  if (!decoded?.state?.orders || !decoded?.state?.customers) {
    throw new Error('Backup payload is corrupted or incomplete');
  }
  return decoded.state;
}

export function exportPlainJsonBackup(state: AppState): void {
  const name = `thaiyal-backup-${new Date().toISOString().slice(0, 10)}.json`;
  downloadTextFile(name, JSON.stringify(state, null, 2), 'application/json;charset=utf-8');
}

export function formatMoneyCsvRow(paise: number): string {
  return formatPaise(paise, 'en').replace(/[₹,]/g, '');
}
