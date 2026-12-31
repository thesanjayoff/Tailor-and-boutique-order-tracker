import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { createDemoState } from '../data/demo';
import { loadEncryptedState, saveEncryptedState, wipeAllLocalData } from '../lib/storage';
import { createSyncEvent } from '../lib/sync';
import { hasPermission } from '../lib/rbac';
import { uid } from '../lib/utils';
import type {
  AppState,
  AuditLogEntry,
  Customer,
  FestivalPeriod,
  GarmentTemplate,
  LedgerEntry,
  Locale,
  MeasurementProfile,
  MessageLogEntry,
  MessageTemplate,
  Order,
  OutsourcedJob,
  PhotoAsset,
  PieceRateEntry,
  PilotMetricEntry,
  PriceList,
  Quote,
  Role,
  ShopSettings,
  StageConfig,
  StatusLinkRecord,
  TrialAppointment,
  Worker,
} from '../types/domain';
import { createLedgerEntry, createReversalEntry } from '../modules/ledger';

interface UndoAction {
  label: string;
  restore: () => void;
}

interface AppContextValue {
  state: AppState;
  hydrated: boolean;
  locked: boolean;
  setLocked: (v: boolean) => void;
  toast: string | null;
  undoAction: UndoAction | null;
  showToast: (msg: string, undo?: UndoAction) => void;
  dismissUndo: () => void;
  setLocale: (locale: Locale) => void;
  setRole: (role: Role, actorName?: string) => void;
  updateSettings: (patch: Partial<ShopSettings>) => void;
  upsertCustomer: (customer: Customer) => void;
  softDeleteCustomer: (id: string) => void;
  addMeasurementProfile: (profile: MeasurementProfile) => void;
  upsertOrder: (order: Order, opts?: { initialChargePaise?: number; advancePaise?: number; advanceMode?: LedgerEntry['paymentMode']; priceOverrideNote?: string }) => void;
  advanceOrderStage: (orderId: string, nextStageId: string, note?: string) => void;
  softDeleteOrder: (id: string) => void;
  addPhoto: (photo: PhotoAsset) => void;
  togglePhotoGalleryConsent: (photoId: string, approved: boolean) => void;
  recordLedgerEntry: (input: Omit<LedgerEntry, 'id' | 'createdAt' | 'createdBy'> & { createdAt?: string }) => void;
  reverseLedgerEntry: (entryId: string, reason: string) => void;
  savePriceList: (pl: PriceList) => void;
  saveQuote: (q: Quote) => void;
  upsertTrial: (t: TrialAppointment) => void;
  upsertOutsourcedJob: (job: OutsourcedJob) => void;
  addPieceRate: (pr: PieceRateEntry) => void;
  upsertWorker: (w: Worker) => void;
  upsertGarmentTemplate: (tpl: GarmentTemplate) => void;
  upsertStage: (st: StageConfig) => void;
  upsertFestival: (f: FestivalPeriod) => void;
  updateMessageTemplate: (tpl: MessageTemplate) => void;
  logMessageSent: (entry: Omit<MessageLogEntry, 'id' | 'sentAt' | 'sentBy'>) => void;
  addStatusLink: (rec: StatusLinkRecord) => void;
  revokeStatusLink: (id: string) => void;
  addPilotMetric: (m: PilotMetricEntry) => void;
  appendAudit: (entry: Omit<AuditLogEntry, 'id' | 'actor' | 'actorRole' | 'timestamp'>) => void;
  replaceFullState: (next: AppState) => void;
  resetToDemo: () => void;
  wipeEverything: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AppState>(() => createDemoState());
  const [hydrated, setHydrated] = useState(false);
  const [locked, setLocked] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [undoAction, setUndoAction] = useState<UndoAction | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    let active = true;
    loadEncryptedState().then((loaded) => {
      if (!active) return;
      if (loaded && loaded.customers && loaded.orders) {
        setState(loaded);
        if (loaded.settings.pinEnabled && loaded.settings.pinHash) {
          setLocked(true);
        }
      }
      setHydrated(true);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      saveEncryptedState(state).catch(() => {
        // Storage quota / restricted context handled silently
      });
    }, 350);
  }, [state, hydrated]);

  const showToast = useCallback((msg: string, undo?: UndoAction) => {
    setToast(msg);
    setUndoAction(undo ?? null);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      setUndoAction(null);
    }, undo ? 6000 : 3200);
  }, []);

  const dismissUndo = useCallback(() => {
    setUndoAction(null);
    setToast(null);
  }, []);

  const mutate = useCallback((updater: (prev: AppState) => AppState) => {
    setState((prev) => updater(prev));
  }, []);

  const appendAudit = useCallback(
    (entry: Omit<AuditLogEntry, 'id' | 'actor' | 'actorRole' | 'timestamp'>) => {
      mutate((prev) => ({
        ...prev,
        auditLogs: [
          {
            ...entry,
            id: uid('aud'),
            actor: prev.currentActor,
            actorRole: prev.currentRole,
            timestamp: new Date().toISOString(),
          },
          ...prev.auditLogs,
        ].slice(0, 500),
      }));
    },
    [mutate]
  );

  const setLocale = useCallback(
    (locale: Locale) => mutate((prev) => ({ ...prev, locale })),
    [mutate]
  );

  const setRole = useCallback(
    (role: Role, actorName?: string) => {
      mutate((prev) => ({
        ...prev,
        currentRole: role,
        currentActor: actorName ?? role.charAt(0).toUpperCase() + role.slice(1),
        auditLogs: [
          {
            id: uid('aud'),
            action: 'role_change',
            entityType: 'session',
            entityId: role,
            actor: actorName ?? prev.currentActor,
            actorRole: role,
            summary: `Switched active device role to ${role}`,
            timestamp: new Date().toISOString(),
          },
          ...prev.auditLogs,
        ],
      }));
      showToast(`Role switched: ${role}`);
    },
    [mutate, showToast]
  );

  const updateSettings = useCallback(
    (patch: Partial<ShopSettings>) => {
      mutate((prev) => ({
        ...prev,
        settings: { ...prev.settings, ...patch },
      }));
      showToast('Settings saved');
    },
    [mutate, showToast]
  );

  const upsertCustomer = useCallback(
    (customer: Customer) => {
      mutate((prev) => {
        if (!hasPermission(prev.currentRole, 'edit_customers')) return prev;
        const exists = prev.customers.some((c) => c.id === customer.id);
        const updated: Customer = { ...customer, updatedAt: new Date().toISOString() };
        const ev = createSyncEvent(prev, {
          entityType: 'customer',
          entityId: customer.id,
          op: 'upsert',
          payload: updated,
        });
        return {
          ...prev,
          lamport: ev.lamport,
          customers: exists
            ? prev.customers.map((c) => (c.id === customer.id ? updated : c))
            : [updated, ...prev.customers],
          syncEvents: [...prev.syncEvents, ev],
        };
      });
    },
    [mutate]
  );

  const softDeleteCustomer = useCallback(
    (id: string) => {
      mutate((prev) => {
        if (!hasPermission(prev.currentRole, 'delete_records')) return prev;
        const now = new Date().toISOString();
        return {
          ...prev,
          customers: prev.customers.map((c) =>
            c.id === id ? { ...c, deletedAt: now, updatedAt: now } : c
          ),
          auditLogs: [
            {
              id: uid('aud'),
              action: 'soft_delete',
              entityType: 'customer',
              entityId: id,
              actor: prev.currentActor,
              actorRole: prev.currentRole,
              summary: `Soft-deleted customer ${id}`,
              timestamp: now,
            },
            ...prev.auditLogs,
          ],
        };
      });
      showToast('Customer archived', {
        label: 'Undo',
        restore: () => {
          mutate((prev) => ({
            ...prev,
            customers: prev.customers.map((c) =>
              c.id === id ? { ...c, deletedAt: undefined, updatedAt: new Date().toISOString() } : c
            ),
          }));
        },
      });
    },
    [mutate, showToast]
  );

  const addMeasurementProfile = useCallback(
    (profile: MeasurementProfile) => {
      mutate((prev) => {
        if (!hasPermission(prev.currentRole, 'edit_measurements')) return prev;
        // Append-only: never overwrite an existing measurement profile version
        const ev = createSyncEvent(prev, {
          entityType: 'measurement',
          entityId: profile.id,
          op: 'append',
          payload: profile,
        });
        return {
          ...prev,
          lamport: ev.lamport,
          measurements: [profile, ...prev.measurements],
          syncEvents: [...prev.syncEvents, ev],
        };
      });
      showToast(`Saved measurement v${profile.version}`);
    },
    [mutate, showToast]
  );

  const upsertOrder = useCallback(
    (
      order: Order,
      opts?: {
        initialChargePaise?: number;
        advancePaise?: number;
        advanceMode?: LedgerEntry['paymentMode'];
        priceOverrideNote?: string;
      }
    ) => {
      mutate((prev) => {
        const exists = prev.orders.some((o) => o.id === order.id);
        const now = new Date().toISOString();
        const updatedOrder: Order = { ...order, updatedAt: now };
        const newLedgerEntries: LedgerEntry[] = [];
        const newAudits: AuditLogEntry[] = [];

        if (!exists && opts?.initialChargePaise && opts.initialChargePaise > 0) {
          newLedgerEntries.push(
            createLedgerEntry({
              id: uid('led'),
              orderId: order.id,
              customerId: order.customerId,
              type: 'charge',
              amountPaise: opts.initialChargePaise,
              note: `Order ${order.orderNumber}`,
              createdBy: prev.currentActor,
              createdAt: now,
            })
          );
        }
        if (!exists && order.discountPaise > 0) {
          newLedgerEntries.push(
            createLedgerEntry({
              id: uid('led'),
              orderId: order.id,
              customerId: order.customerId,
              type: 'discount',
              amountPaise: order.discountPaise,
              note: order.discountReason || 'Order discount',
              createdBy: prev.currentActor,
              createdAt: now,
            })
          );
        }
        if (!exists && opts?.advancePaise && opts.advancePaise > 0) {
          newLedgerEntries.push(
            createLedgerEntry({
              id: uid('led'),
              orderId: order.id,
              customerId: order.customerId,
              type: 'advance',
              amountPaise: opts.advancePaise,
              paymentMode: opts.advanceMode ?? 'cash',
              note: `Advance for ${order.orderNumber}`,
              createdBy: prev.currentActor,
              createdAt: now,
            })
          );
        }
        if (opts?.priceOverrideNote) {
          newAudits.push({
            id: uid('aud'),
            action: 'price_override',
            entityType: 'order',
            entityId: order.id,
            actor: prev.currentActor,
            actorRole: prev.currentRole,
            summary: `${order.orderNumber}: ${opts.priceOverrideNote}`,
            timestamp: now,
          });
        }
        if (order.dateOverrideReason) {
          newAudits.push({
            id: uid('aud'),
            action: 'date_override',
            entityType: 'order',
            entityId: order.id,
            actor: prev.currentActor,
            actorRole: prev.currentRole,
            summary: `${order.orderNumber}: ${order.dateOverrideReason}`,
            timestamp: now,
          });
        }

        const ev = createSyncEvent(prev, {
          entityType: 'order',
          entityId: order.id,
          op: 'upsert',
          payload: updatedOrder,
        });

        return {
          ...prev,
          lamport: ev.lamport,
          orders: exists
            ? prev.orders.map((o) => (o.id === order.id ? updatedOrder : o))
            : [updatedOrder, ...prev.orders],
          ledger: [...prev.ledger, ...newLedgerEntries],
          auditLogs: [...newAudits, ...prev.auditLogs],
          syncEvents: [...prev.syncEvents, ev],
        };
      });
    },
    [mutate]
  );

  const advanceOrderStage = useCallback(
    (orderId: string, nextStageId: string, note?: string) => {
      mutate((prev) => {
        if (!hasPermission(prev.currentRole, 'update_stage')) return prev;
        const now = new Date().toISOString();
        const historyEntry = {
          id: uid('sh'),
          stageId: nextStageId,
          changedBy: prev.currentActor,
          changedAt: now,
          note,
        };
        const ev = createSyncEvent(prev, {
          entityType: 'stage_history',
          entityId: orderId,
          op: 'append',
          payload: historyEntry,
        });
        return {
          ...prev,
          lamport: ev.lamport,
          orders: prev.orders.map((o) =>
            o.id === orderId
              ? {
                  ...o,
                  stageId: nextStageId,
                  stageHistory: [...o.stageHistory, historyEntry],
                  updatedAt: now,
                }
              : o
          ),
          syncEvents: [...prev.syncEvents, ev],
        };
      });
    },
    [mutate]
  );

  const softDeleteOrder = useCallback(
    (id: string) => {
      mutate((prev) => {
        if (!hasPermission(prev.currentRole, 'delete_records')) return prev;
        const now = new Date().toISOString();
        return {
          ...prev,
          orders: prev.orders.map((o) =>
            o.id === id ? { ...o, deletedAt: now, updatedAt: now } : o
          ),
          auditLogs: [
            {
              id: uid('aud'),
              action: 'soft_delete',
              entityType: 'order',
              entityId: id,
              actor: prev.currentActor,
              actorRole: prev.currentRole,
              summary: `Soft-deleted order ${id} (ledger preserved)`,
              timestamp: now,
            },
            ...prev.auditLogs,
          ],
        };
      });
      showToast('Order moved to archive (ledger untouched)', {
        label: 'Undo',
        restore: () => {
          mutate((prev) => ({
            ...prev,
            orders: prev.orders.map((o) =>
              o.id === id ? { ...o, deletedAt: undefined, updatedAt: new Date().toISOString() } : o
            ),
          }));
        },
      });
    },
    [mutate, showToast]
  );

  const addPhoto = useCallback(
    (photo: PhotoAsset) => mutate((prev) => ({ ...prev, photos: [photo, ...prev.photos] })),
    [mutate]
  );

  const togglePhotoGalleryConsent = useCallback(
    (photoId: string, approved: boolean) =>
      mutate((prev) => ({
        ...prev,
        photos: prev.photos.map((p) =>
          p.id === photoId ? { ...p, galleryApproved: approved } : p
        ),
      })),
    [mutate]
  );

  const recordLedgerEntry = useCallback(
    (input: Omit<LedgerEntry, 'id' | 'createdAt' | 'createdBy'> & { createdAt?: string }) => {
      mutate((prev) => {
        if (!hasPermission(prev.currentRole, 'write_ledger')) return prev;
        const entry = createLedgerEntry({
          ...input,
          id: uid('led'),
          createdBy: prev.currentActor,
          createdAt: input.createdAt ?? new Date().toISOString(),
        });
        const ev = createSyncEvent(prev, {
          entityType: 'ledger',
          entityId: entry.id,
          op: 'append',
          payload: entry,
        });
        return {
          ...prev,
          lamport: ev.lamport,
          ledger: [...prev.ledger, entry],
          syncEvents: [...prev.syncEvents, ev],
        };
      });
      showToast('Ledger entry recorded');
    },
    [mutate, showToast]
  );

  const reverseLedgerEntry = useCallback(
    (entryId: string, reason: string) => {
      mutate((prev) => {
        if (!hasPermission(prev.currentRole, 'reverse_ledger')) return prev;
        const orig = prev.ledger.find((e) => e.id === entryId);
        if (!orig) return prev;
        const reversal = createReversalEntry(
          orig,
          { id: uid('led'), reason, createdBy: prev.currentActor },
          prev.ledger
        );
        const ev = createSyncEvent(prev, {
          entityType: 'ledger',
          entityId: reversal.id,
          op: 'append',
          payload: reversal,
        });
        return {
          ...prev,
          lamport: ev.lamport,
          ledger: [...prev.ledger, reversal],
          syncEvents: [...prev.syncEvents, ev],
          auditLogs: [
            {
              id: uid('aud'),
              action: 'ledger_reversal',
              entityType: 'ledger',
              entityId: entryId,
              actor: prev.currentActor,
              actorRole: prev.currentRole,
              summary: `Reversed ${orig.type} (${orig.amountPaise}p): ${reason}`,
              timestamp: new Date().toISOString(),
            },
            ...prev.auditLogs,
          ],
        };
      });
      showToast('Reversing entry added');
    },
    [mutate, showToast]
  );

  const savePriceList = useCallback(
    (pl: PriceList) => {
      mutate((prev) => ({
        ...prev,
        priceLists: [pl, ...prev.priceLists.filter((x) => x.id !== pl.id)],
      }));
      showToast('Price list saved');
    },
    [mutate, showToast]
  );

  const saveQuote = useCallback(
    (q: Quote) => {
      mutate((prev) => ({
        ...prev,
        quotes: [q, ...prev.quotes.filter((x) => x.id !== q.id)],
      }));
    },
    [mutate]
  );

  const upsertTrial = useCallback(
    (t: TrialAppointment) => {
      mutate((prev) => ({
        ...prev,
        trials: [t, ...prev.trials.filter((x) => x.id !== t.id)],
      }));
    },
    [mutate]
  );

  const upsertOutsourcedJob = useCallback(
    (job: OutsourcedJob) => {
      mutate((prev) => ({
        ...prev,
        outsourcedJobs: [job, ...prev.outsourcedJobs.filter((x) => x.id !== job.id)],
      }));
    },
    [mutate]
  );

  const addPieceRate = useCallback(
    (pr: PieceRateEntry) => {
      mutate((prev) => ({ ...prev, pieceRates: [pr, ...prev.pieceRates] }));
      showToast('Piece-rate entry recorded');
    },
    [mutate, showToast]
  );

  const upsertWorker = useCallback(
    (w: Worker) => {
      mutate((prev) => ({
        ...prev,
        workers: [w, ...prev.workers.filter((x) => x.id !== w.id)],
      }));
    },
    [mutate]
  );

  const upsertGarmentTemplate = useCallback(
    (tpl: GarmentTemplate) => {
      mutate((prev) => ({
        ...prev,
        garmentTemplates: [tpl, ...prev.garmentTemplates.filter((x) => x.id !== tpl.id)],
      }));
      showToast('Garment template saved');
    },
    [mutate, showToast]
  );

  const upsertStage = useCallback(
    (st: StageConfig) => {
      mutate((prev) => ({
        ...prev,
        stages: [...prev.stages.filter((x) => x.id !== st.id), st].sort((a, b) => a.order - b.order),
      }));
    },
    [mutate]
  );

  const upsertFestival = useCallback(
    (f: FestivalPeriod) => {
      mutate((prev) => ({
        ...prev,
        festivals: [f, ...prev.festivals.filter((x) => x.id !== f.id)],
      }));
    },
    [mutate]
  );

  const updateMessageTemplate = useCallback(
    (tpl: MessageTemplate) => {
      mutate((prev) => ({
        ...prev,
        messageTemplates: prev.messageTemplates.map((m) => (m.id === tpl.id ? tpl : m)),
      }));
      showToast('Template saved');
    },
    [mutate, showToast]
  );

  const logMessageSent = useCallback(
    (entry: Omit<MessageLogEntry, 'id' | 'sentAt' | 'sentBy'>) => {
      mutate((prev) => ({
        ...prev,
        messageLogs: [
          {
            ...entry,
            id: uid('msglog'),
            sentAt: new Date().toISOString(),
            sentBy: prev.currentActor,
          },
          ...prev.messageLogs,
        ],
      }));
    },
    [mutate]
  );

  const addStatusLink = useCallback(
    (rec: StatusLinkRecord) => {
      mutate((prev) => ({
        ...prev,
        statusLinks: [rec, ...prev.statusLinks],
        auditLogs: [
          {
            id: uid('aud'),
            action: 'status_link_create',
            entityType: 'order',
            entityId: rec.orderId,
            actor: prev.currentActor,
            actorRole: prev.currentRole,
            summary: `Created status link ending ...${rec.tokenPreview}`,
            timestamp: new Date().toISOString(),
          },
          ...prev.auditLogs,
        ],
      }));
    },
    [mutate]
  );

  const revokeStatusLink = useCallback(
    (id: string) => {
      const now = new Date().toISOString();
      mutate((prev) => ({
        ...prev,
        statusLinks: prev.statusLinks.map((l) => (l.id === id ? { ...l, revokedAt: now } : l)),
        auditLogs: [
          {
            id: uid('aud'),
            action: 'status_link_revoke',
            entityType: 'status_link',
            entityId: id,
            actor: prev.currentActor,
            actorRole: prev.currentRole,
            summary: `Revoked status link ${id}`,
            timestamp: now,
          },
          ...prev.auditLogs,
        ],
      }));
      showToast('Status link revoked');
    },
    [mutate, showToast]
  );

  const addPilotMetric = useCallback(
    (m: PilotMetricEntry) => {
      mutate((prev) => ({ ...prev, pilotMetrics: [m, ...prev.pilotMetrics] }));
      showToast('Evaluation metric logged');
    },
    [mutate, showToast]
  );

  const replaceFullState = useCallback(
    (next: AppState) => {
      setState(next);
      showToast('Workspace restored');
    },
    [showToast]
  );

  const resetToDemo = useCallback(() => {
    const demo = createDemoState();
    setState(demo);
    showToast('Demo data reloaded');
  }, [showToast]);

  const wipeEverything = useCallback(async () => {
    await wipeAllLocalData();
    const blank = createDemoState();
    setState({
      ...blank,
      customers: [],
      measurements: [],
      orders: [],
      photos: [],
      ledger: [],
      quotes: [],
      trials: [],
      outsourcedJobs: [],
      pieceRates: [],
      messageLogs: [],
      statusLinks: [],
      auditLogs: [],
      syncEvents: [],
      pilotMetrics: [],
      isDemoData: false,
    });
    showToast('All local data erased');
  }, [showToast]);

  return (
    <AppContext.Provider
      value={{
        state,
        hydrated,
        locked,
        setLocked,
        toast,
        undoAction,
        showToast,
        dismissUndo,
        setLocale,
        setRole,
        updateSettings,
        upsertCustomer,
        softDeleteCustomer,
        addMeasurementProfile,
        upsertOrder,
        advanceOrderStage,
        softDeleteOrder,
        addPhoto,
        togglePhotoGalleryConsent,
        recordLedgerEntry,
        reverseLedgerEntry,
        savePriceList,
        saveQuote,
        upsertTrial,
        upsertOutsourcedJob,
        addPieceRate,
        upsertWorker,
        upsertGarmentTemplate,
        upsertStage,
        upsertFestival,
        updateMessageTemplate,
        logMessageSent,
        addStatusLink,
        revokeStatusLink,
        addPilotMetric,
        appendAudit,
        replaceFullState,
        resetToDemo,
        wipeEverything,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
