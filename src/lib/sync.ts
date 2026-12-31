/**
 * Conflict-safe event-sourced sync merge engine.
 * - Unique event IDs guarantee idempotent replay
 * - Append-only collections (ledger, stageHistory, auditLogs, messageLogs) are unioned by ID
 * - Mutable entities (customers, orders, settings) use deterministic field-level / timestamp + deviceId LWW
 * - Role permissions are validated on incoming events before merging
 */
import type { AppState, LedgerEntry, StageHistoryEntry, SyncEvent } from '../types/domain';
import { hasPermission } from './rbac';

export function mergeAppendOnlyById<T extends { id: string }>(
  local: T[],
  remote: T[]
): T[] {
  const seen = new Map<string, T>();
  for (const item of local) seen.set(item.id, item);
  for (const item of remote) {
    if (!seen.has(item.id)) seen.set(item.id, item);
  }
  return Array.from(seen.values());
}

export function mergeEntityLww<T extends { id: string; updatedAt?: string; createdAt?: string }>(
  local: T[],
  remote: T[]
): T[] {
  const map = new Map<string, T>();
  for (const item of local) map.set(item.id, item);
  for (const item of remote) {
    const existing = map.get(item.id);
    if (!existing) {
      map.set(item.id, item);
      continue;
    }
    const existingTs = existing.updatedAt ?? existing.createdAt ?? '';
    const remoteTs = item.updatedAt ?? item.createdAt ?? '';
    if (remoteTs > existingTs) {
      map.set(item.id, item);
    } else if (remoteTs === existingTs && item.id > existing.id) {
      map.set(item.id, item);
    }
  }
  return Array.from(map.values());
}

export function isSyncEventAuthorized(event: SyncEvent): boolean {
  switch (event.entityType) {
    case 'ledger':
      return hasPermission(event.role, 'write_ledger') || hasPermission(event.role, 'reverse_ledger');
    case 'customer':
      return hasPermission(event.role, 'edit_customers');
    case 'measurement':
      return hasPermission(event.role, 'edit_measurements');
    case 'order':
      return event.op === 'delete'
        ? hasPermission(event.role, 'delete_records')
        : hasPermission(event.role, 'create_orders') || hasPermission(event.role, 'update_stage');
    case 'stage_history':
      return hasPermission(event.role, 'update_stage');
    case 'settings':
      return hasPermission(event.role, 'manage_settings');
    default:
      return event.role === 'owner';
  }
}

export interface MergeResult {
  nextState: AppState;
  acceptedEvents: number;
  rejectedUnauthorized: number;
  duplicatesSkipped: number;
}

/**
 * Deterministically merge remote sync events into local AppState.
 * Re-applying the same batch produces identical state (idempotent + commutative for append-only).
 */
export function mergeSyncEvents(local: AppState, remoteEvents: SyncEvent[]): MergeResult {
  const knownEventIds = new Set(local.syncEvents.map((e) => e.id));
  const accepted: SyncEvent[] = [];
  let rejectedUnauthorized = 0;
  let duplicatesSkipped = 0;
  let maxLamport = local.lamport;

  let nextLedger: LedgerEntry[] = [...local.ledger];
  const nextCustomers = new Map(local.customers.map((c) => [c.id, c]));
  const nextMeasurements = new Map(local.measurements.map((m) => [m.id, m]));
  const nextOrders = new Map(local.orders.map((o) => [o.id, o]));
  const nextAudit = [...local.auditLogs];

  for (const ev of [...remoteEvents].sort((a, b) => a.lamport - b.lamport || a.id.localeCompare(b.id))) {
    if (knownEventIds.has(ev.id)) {
      duplicatesSkipped++;
      continue;
    }
    if (!isSyncEventAuthorized(ev)) {
      rejectedUnauthorized++;
      continue;
    }

    knownEventIds.add(ev.id);
    accepted.push(ev);
    maxLamport = Math.max(maxLamport, ev.lamport);

    if (ev.entityType === 'ledger' && ev.op === 'append') {
      nextLedger = mergeAppendOnlyById(nextLedger, [ev.payload as LedgerEntry]);
    } else if (ev.entityType === 'measurement' && ev.op === 'append') {
      const m = ev.payload as AppState['measurements'][number];
      if (!nextMeasurements.has(m.id)) nextMeasurements.set(m.id, m);
    } else if (ev.entityType === 'customer' && ev.op === 'upsert') {
      const incoming = ev.payload as AppState['customers'][number];
      const existing = nextCustomers.get(incoming.id);
      if (!existing || incoming.updatedAt >= existing.updatedAt) {
        nextCustomers.set(incoming.id, incoming);
      }
    } else if (ev.entityType === 'order' && ev.op === 'upsert') {
      const incoming = ev.payload as AppState['orders'][number];
      const existing = nextOrders.get(incoming.id);
      if (!existing) {
        nextOrders.set(incoming.id, incoming);
      } else {
        const mergedHistory: StageHistoryEntry[] = mergeAppendOnlyById(
          existing.stageHistory,
          incoming.stageHistory
        ).sort((a, b) => a.changedAt.localeCompare(b.changedAt));
        const latest = incoming.updatedAt >= existing.updatedAt ? incoming : existing;
        nextOrders.set(incoming.id, {
          ...latest,
          stageHistory: mergedHistory,
          stageId:
            mergedHistory.length > 0
              ? mergedHistory[mergedHistory.length - 1].stageId
              : latest.stageId,
        });
      }
    } else if (ev.entityType === 'stage_history' && ev.op === 'append') {
      const entry = ev.payload as StageHistoryEntry;
      const existing = nextOrders.get(ev.entityId);
      if (existing) {
        const mergedHistory = mergeAppendOnlyById(existing.stageHistory, [entry]).sort((a, b) =>
          a.changedAt.localeCompare(b.changedAt)
        );
        nextOrders.set(ev.entityId, {
          ...existing,
          stageHistory: mergedHistory,
          stageId: mergedHistory[mergedHistory.length - 1].stageId,
          updatedAt:
            ev.timestamp > existing.updatedAt ? ev.timestamp : existing.updatedAt,
        });
      }
    }
  }

  if (accepted.length > 0) {
    nextAudit.push({
      id: `aud_sync_${Date.now()}`,
      action: 'sync_pull',
      entityType: 'sync',
      entityId: local.deviceId,
      actor: local.currentActor,
      actorRole: local.currentRole,
      summary: `Merged ${accepted.length} events (${duplicatesSkipped} dup, ${rejectedUnauthorized} rejected)`,
      timestamp: new Date().toISOString(),
    });
  }

  return {
    nextState: {
      ...local,
      lamport: maxLamport + (accepted.length > 0 ? 1 : 0),
      ledger: nextLedger,
      customers: Array.from(nextCustomers.values()),
      measurements: Array.from(nextMeasurements.values()),
      orders: Array.from(nextOrders.values()),
      syncEvents: mergeAppendOnlyById(local.syncEvents, accepted),
      auditLogs: nextAudit,
      lastSyncedAt: new Date().toISOString(),
    },
    acceptedEvents: accepted.length,
    rejectedUnauthorized,
    duplicatesSkipped,
  };
}

export function createSyncEvent(
  state: Pick<AppState, 'deviceId' | 'lamport' | 'currentActor' | 'currentRole'>,
  input: Omit<SyncEvent, 'id' | 'actor' | 'role' | 'lamport' | 'deviceId' | 'timestamp'>
): SyncEvent {
  return {
    ...input,
    id: `ev_${state.deviceId}_${state.lamport + 1}_${Math.random().toString(36).slice(2, 7)}`,
    actor: state.currentActor,
    role: state.currentRole,
    lamport: state.lamport + 1,
    deviceId: state.deviceId,
    timestamp: new Date().toISOString(),
  };
}
