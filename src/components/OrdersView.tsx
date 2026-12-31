import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Link2,
  MessageCircle,
  PackageCheck,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import { useApp } from '../state/AppContext';
import { t } from '../i18n/translations';
import { matchesTamilSearch } from '../lib/tamil';
import {
  calculateOrderGrossPaise,
  formatPaise,
  getOrderBalanceSummary,
  rupeesToPaise,
} from '../modules/ledger';
import {
  computeDayWorkload,
  suggestDeliveryDate,
} from '../lib/capacity';
import {
  buildWhatsAppLink,
  buildSmsLink,
  checkReminderAllowed,
  renderTemplate,
} from '../modules/reminders';
import { generateStatusLinkToken, sha256Hex, stripImageMetadata } from '../lib/crypto';
import { checkImageForFaces } from '../lib/face-check';
import { addDaysYmd, formatDateTime, formatShortDate, sanitizeText, todayYmd, uid } from '../lib/utils';
import { APP_CONFIG } from '../config/app';
import type { CustodyItem, Order, PaymentMode, Urgency } from '../types/domain';
import { Badge, Button, Card, Field, Modal, inputClass } from './ui';
import { PrintModal, type PrintDocMode } from './PrintModal';

export function OrdersView({
  selectedOrderId,
  onSelectOrder,
  openNewTrigger,
  preselectedCustomerId,
  onClearNewTrigger,
}: {
  selectedOrderId: string | null;
  onSelectOrder: (id: string | null) => void;
  openNewTrigger?: boolean;
  preselectedCustomerId?: string | null;
  onClearNewTrigger?: () => void;
}) {
  const {
    state,
    upsertOrder,
    advanceOrderStage,
    softDeleteOrder,
    recordLedgerEntry,
    addPhoto,
    logMessageSent,
    addStatusLink,
    revokeStatusLink,
    showToast,
  } = useApp();
  const tr = t(state.locale);

  const [query, setQuery] = useState('');
  const [stageFilter, setStageFilter] = useState<string>('all');
  const [showNew, setShowNew] = useState(false);
  const [printState, setPrintState] = useState<{ mode: PrintDocMode; order: Order } | null>(null);

  const customerMap = useMemo(() => new Map(state.customers.map((c) => [c.id, c])), [state.customers]);
  const stageMap = useMemo(() => new Map(state.stages.map((s) => [s.id, s])), [state.stages]);
  const tplMap = useMemo(() => new Map(state.garmentTemplates.map((g) => [g.id, g])), [state.garmentTemplates]);

  const filteredOrders = useMemo(() => {
    return state.orders
      .filter((o) => !o.deletedAt)
      .filter((o) => (stageFilter === 'all' ? true : o.stageId === stageFilter))
      .filter((o) => {
        const cust = customerMap.get(o.customerId);
        return matchesTamilSearch(query, [
          o.orderNumber,
          o.tagNumber,
          o.deliveryDate,
          cust?.nameEn,
          cust?.nameTa,
          cust?.phone,
        ]);
      })
      .sort((a, b) => a.deliveryDate.localeCompare(b.deliveryDate));
  }, [state.orders, stageFilter, query, customerMap]);

  const selectedOrder = state.orders.find((o) => o.id === selectedOrderId && !o.deletedAt) ?? null;
  const isNewOpen = showNew || Boolean(openNewTrigger);

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <h1 className="text-2xl font-bold text-ink">{tr.nav.orders}</h1>
        <Button onClick={() => setShowNew(true)}>
          <Plus className="w-4 h-4" />
          {tr.actions.newOrder}
        </Button>
      </div>

      {/* Quick Search & Stage Filter */}
      <div className="space-y-2">
        <div className="relative">
          <Search className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            className={`${inputClass} pl-10`}
            placeholder={tr.actions.search}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setStageFilter('all')}
            className={`px-3 min-h-[42px] rounded-full text-xs font-semibold border whitespace-nowrap ${
              stageFilter === 'all' ? 'bg-zari text-white border-zari' : 'bg-card border-hairline text-ink'
            }`}
          >
            All ({state.orders.filter((o) => !o.deletedAt).length})
          </button>
          {state.stages
            .slice()
            .sort((a, b) => a.order - b.order)
            .map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => setStageFilter(st.id)}
                className={`px-3 min-h-[42px] rounded-full text-xs font-semibold border whitespace-nowrap ${
                  stageFilter === st.id
                    ? 'bg-ink text-white border-ink'
                    : 'bg-card border-hairline text-ink'
                }`}
              >
                {state.locale === 'ta' ? st.nameTa : st.nameEn}
              </button>
            ))}
        </div>
      </div>

      {/* Orders List */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        {filteredOrders.slice(0, 60).map((o) => {
          const cust = customerMap.get(o.customerId);
          const stage = stageMap.get(o.stageId);
          const bal = getOrderBalanceSummary(o.id, state.ledger);
          const firstGarment = tplMap.get(o.garments[0]?.garmentTemplateId ?? '');
          const overdue = o.deliveryDate < todayYmd() && !stage?.isDelivery;
          return (
            <Card key={o.id} onClick={() => onSelectOrder(o.id)} className="space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-ink tabular-nums">{o.orderNumber}</span>
                    <span className="text-xs font-semibold text-muted tabular-nums">Tag {o.tagNumber}</span>
                  </div>
                  <div className="text-sm font-medium text-ink mt-0.5">
                    {cust?.nameEn} <span className="font-tamil text-muted text-xs">{cust?.nameTa}</span>
                  </div>
                </div>
                <Badge color={stage?.color}>
                  {state.locale === 'ta' ? stage?.nameTa : stage?.nameEn}
                </Badge>
              </div>
              <div className="flex items-center justify-between text-xs text-muted">
                <span>
                  {firstGarment ? (state.locale === 'ta' ? firstGarment.nameTa : firstGarment.nameEn) : 'Garment'}
                  {o.isAlteration && <span className="ml-1 text-red-700 font-semibold">({tr.orders.alterationBadge})</span>}
                </span>
                <span className={`font-semibold tabular-nums ${overdue ? 'text-red-700' : ''}`}>
                  Due {formatShortDate(o.deliveryDate, state.locale)}
                </span>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-hairline text-xs tabular-nums">
                <span className="text-muted">Total {formatPaise(calculateOrderGrossPaise(o))}</span>
                <span className={`font-bold ${bal.balanceDuePaise > 0 ? 'text-zari' : 'text-sage'}`}>
                  {bal.balanceDuePaise > 0 ? `Due ${formatPaise(bal.balanceDuePaise)}` : 'Settled'}
                </span>
              </div>
            </Card>
          );
        })}
      </div>
      {filteredOrders.length > 60 && (
        <p className="text-xs text-center text-muted">Showing first 60 of {filteredOrders.length} orders. Use search or stage filter to narrow down.</p>
      )}

      {/* New Order Fast Counter Modal */}
      <NewOrderModal
        open={isNewOpen}
        preselectedCustomerId={preselectedCustomerId}
        onClose={() => {
          setShowNew(false);
          onClearNewTrigger?.();
        }}
        onCreate={(order, opts) => {
          upsertOrder(order, opts);
          showToast(`Created ${order.orderNumber} (Tag ${order.tagNumber})`);
          setShowNew(false);
          onClearNewTrigger?.();
          onSelectOrder(order.id);
        }}
        onAddPhoto={addPhoto}
      />

      {/* Order Detail Modal */}
      {selectedOrder && (
        <OrderDetailModal
          order={selectedOrder}
          onClose={() => onSelectOrder(null)}
          onAdvanceStage={(stId, note) => advanceOrderStage(selectedOrder.id, stId, note)}
          onUpdateOrder={(updated) => upsertOrder(updated)}
          onRecordPayment={(amountPaise, mode, type, note) => {
            recordLedgerEntry({
              orderId: selectedOrder.id,
              customerId: selectedOrder.customerId,
              type,
              amountPaise,
              paymentMode: mode,
              note,
            });
          }}
          onDelete={() => {
            softDeleteOrder(selectedOrder.id);
            onSelectOrder(null);
          }}
          onPrint={(mode) => setPrintState({ mode, order: selectedOrder })}
          onCreateAlteration={() => {
            const altNum = `${selectedOrder.orderNumber}-A`;
            const altId = uid('ord');
            const now = new Date().toISOString();
            const altOrder: Order = {
              id: altId,
              orderNumber: altNum,
              tagNumber: `${selectedOrder.tagNumber}R`,
              customerId: selectedOrder.customerId,
              garments: selectedOrder.garments.map((g) => ({ ...g, id: uid('gi'), extraChargesPaise: 0 })),
              custodyItems: [
                {
                  id: uid('cus'),
                  tagNumber: `${selectedOrder.tagNumber}R-A`,
                  itemType: 'alteration_garment',
                  description: `Alteration for ${selectedOrder.orderNumber}`,
                  quantity: 1,
                  unitLabel: 'pcs',
                  receivedAt: now,
                  receivedBy: state.currentActor,
                },
              ],
              stageId: 'alteration',
              stageHistory: [{ id: uid('sh'), stageId: 'alteration', changedBy: state.currentActor, changedAt: now, note: `Linked to ${selectedOrder.orderNumber}` }],
              urgency: 'urgent',
              deliveryDate: addDaysYmd(todayYmd(), 2),
              discountPaise: 0,
              parentOrderId: selectedOrder.id,
              isAlteration: true,
              alterationWaived: true,
              alterationFitNotes: 'Check fit notes from original order',
              createdBy: state.currentActor,
              createdAt: now,
              updatedAt: now,
            };
            upsertOrder(altOrder);
            showToast(`Created waived alteration ${altNum}`);
            onSelectOrder(altId);
          }}
          onSendTemplate={(key, channel) => {
            const cust = customerMap.get(selectedOrder.customerId);
            const tpl = state.messageTemplates.find((m) => m.key === key);
            if (!cust || !tpl) return;
            const check = checkReminderAllowed({
              customerId: cust.id,
              optedOut: cust.optedOutMessages,
              logs: state.messageLogs,
              policy: {
                quietHoursStart: state.settings.quietHoursStart,
                quietHoursEnd: state.settings.quietHoursEnd,
                dailyCapPerCustomer: state.settings.dailyMessageCap,
                respectOptOut: true,
              },
            });
            if (!check.allowed) {
              showToast(`Paused by respectful messaging policy: ${check.reason}`);
              return;
            }
            const bal = getOrderBalanceSummary(selectedOrder.id, state.ledger).balanceDuePaise;
            const msg = renderTemplate(tpl, cust.preferredLanguage, {
              customerName: cust.preferredLanguage === 'ta' ? cust.nameTa : cust.nameEn,
              shopName: cust.preferredLanguage === 'ta' ? state.settings.shopNameTa : state.settings.shopNameEn,
              orderNumber: selectedOrder.orderNumber,
              tagNumber: selectedOrder.tagNumber,
              deliveryDate: formatShortDate(selectedOrder.deliveryDate, cust.preferredLanguage),
              trialDate: selectedOrder.trialDate ? formatShortDate(selectedOrder.trialDate, cust.preferredLanguage) : '',
              balance: formatPaise(bal),
            });
            const url = channel === 'whatsapp' ? buildWhatsAppLink(cust.phone ?? '', msg) : buildSmsLink(cust.phone ?? '', msg);
            logMessageSent({ customerId: cust.id, orderId: selectedOrder.id, templateKey: key, channel });
            window.open(url, '_blank', 'noopener,noreferrer');
          }}
          onCreateStatusLink={async () => {
            const token = generateStatusLinkToken();
            const hash = await sha256Hex(token);
            const expiresAt = addDaysYmd(todayYmd(), 30) + 'T23:59:59.000Z';
            addStatusLink({
              id: uid('lnk'),
              orderId: selectedOrder.id,
              customerId: selectedOrder.customerId,
              tokenHash: hash,
              tokenPreview: token.slice(-6),
              createdAt: new Date().toISOString(),
              expiresAt,
              accessCount: 0,
            });
            const url = `${window.location.origin}/?status=${token}`;
            await navigator.clipboard?.writeText(url).catch(() => {});
            showToast('Status link copied (expiring & revocable)');
          }}
          onRevokeStatusLink={revokeStatusLink}
        />
      )}

      {/* Print Slip / Tag / Bill Modal */}
      <PrintModal
        open={Boolean(printState)}
        onClose={() => setPrintState(null)}
        mode={printState?.mode ?? 'slip'}
        order={printState?.order}
      />
    </div>
  );
}

function NewOrderModal({
  open,
  preselectedCustomerId,
  onClose,
  onCreate,
  onAddPhoto,
}: {
  open: boolean;
  preselectedCustomerId?: string | null;
  onClose: () => void;
  onCreate: (
    order: Order,
    opts: { initialChargePaise: number; advancePaise: number; advanceMode: PaymentMode; priceOverrideNote?: string }
  ) => void;
  onAddPhoto: (p: { id: string; dataUrl: string; kind: 'custody' | 'design'; sha256: string; createdAt: string }) => void;
}) {
  const { state, showToast } = useApp();
  const tr = t(state.locale);
  const today = todayYmd();

  const [customerId, setCustomerId] = useState(
    preselectedCustomerId || state.customers.find((c) => !c.deletedAt)?.id || ''
  );
  const [garmentTemplateId, setGarmentTemplateId] = useState(state.garmentTemplates[0]?.id ?? 'tpl_blouse');
  const [quantity, setQuantity] = useState(1);
  const [lining, setLining] = useState(true);
  const [embroideryWork, setEmbroideryWork] = useState('');
  const [neckline, setNeckline] = useState('');
  const [sleeve, setSleeve] = useState('');
  const [designDescription, setDesignDescription] = useState('');
  const [urgency, setUrgency] = useState<Urgency>('normal');
  const [workerId, setWorkerId] = useState(state.workers[0]?.id ?? '');
  const [custodyDesc, setCustodyDesc] = useState('Main saree/cloth piece');
  const [custodyQty, setCustodyQty] = useState(1);
  const [custodyPhotoId, setCustodyPhotoId] = useState<string | undefined>();
  const [faceWarning, setFaceWarning] = useState<string | null>(null);
  const [priceOverrideRupees, setPriceOverrideRupees] = useState('');
  const [priceOverrideReason, setPriceOverrideReason] = useState('');
  const [advanceRupees, setAdvanceRupees] = useState('');
  const [advanceMode, setAdvanceMode] = useState<PaymentMode>('upi');
  const [dateOverrideReason, setDateOverrideReason] = useState('');
  const [waitingForCloth, setWaitingForCloth] = useState(false);

  const activeTemplate = state.garmentTemplates.find((g) => g.id === garmentTemplateId) ?? state.garmentTemplates[0];
  const latestPriceList = [...state.priceLists].sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom))[0];
  const priceRow = latestPriceList?.items.find((i) => i.garmentTemplateId === garmentTemplateId);

  const baseUnitPaise = priceRow?.basePricePaise ?? 0;
  const effectiveUnitPaise = priceOverrideRupees.trim() ? rupeesToPaise(priceOverrideRupees) : baseUnitPaise;
  const extraPaise =
    (lining ? priceRow?.liningChargePaise ?? 0 : 0) +
    (embroideryWork.trim() ? priceRow?.embroideryChargePaise ?? 0 : 0) +
    (urgency === 'express' ? priceRow?.expressChargePaise ?? 0 : 0);

  const suggestion = useMemo(
    () =>
      suggestDeliveryDate({
        startYmd: today,
        piecesNeeded: quantity,
        minLeadDays: urgency === 'express' ? 1 : activeTemplate?.defaultLeadDays ?? 4,
        orders: state.orders,
        stages: state.stages,
        garmentTemplates: state.garmentTemplates,
        defaultDailyCapacity: state.settings.defaultDailyCapacity,
        festivals: state.festivals,
      }),
    [today, quantity, urgency, activeTemplate, state.orders, state.stages, state.garmentTemplates, state.settings.defaultDailyCapacity, state.festivals]
  );

  const [deliveryDate, setDeliveryDate] = useState(suggestion.suggestedDate);
  const selectedDayWorkload = useMemo(
    () =>
      computeDayWorkload({
        dateYmd: deliveryDate,
        orders: state.orders,
        stages: state.stages,
        garmentTemplates: state.garmentTemplates,
        defaultDailyCapacity: state.settings.defaultDailyCapacity,
        festivals: state.festivals,
      }),
    [deliveryDate, state.orders, state.stages, state.garmentTemplates, state.settings.defaultDailyCapacity, state.festivals]
  );

  const willOverload = selectedDayWorkload.committedPieces + quantity > selectedDayWorkload.capacity;
  const latestMeas = state.measurements
    .filter((m) => m.customerId === customerId && m.garmentTemplateId === garmentTemplateId)
    .sort((a, b) => b.version - a.version)[0];

  const handlePhotoUpload = async (file: File) => {
    try {
      const stripped = await stripImageMetadata(
        file,
        APP_CONFIG.maxPhotoDimensionPx,
        APP_CONFIG.photoJpegQuality
      );
      const faceCheck = await checkImageForFaces(stripped.dataUrl);
      if (faceCheck.possibleFaceDetected) {
        setFaceWarning(state.locale === 'ta' ? faceCheck.messageTa : faceCheck.messageEn);
      } else {
        setFaceWarning(null);
      }
      const id = uid('ph');
      onAddPhoto({
        id,
        dataUrl: stripped.dataUrl,
        kind: 'custody',
        sha256: stripped.sha256,
        createdAt: new Date().toISOString(),
      });
      setCustodyPhotoId(id);
      showToast('Photo saved (EXIF metadata stripped)');
    } catch {
      showToast('Could not process photo');
    }
  };

  const handleCreate = () => {
    if (!customerId || !activeTemplate) return;
    if (willOverload && !dateOverrideReason.trim()) {
      showToast('Please enter a short override reason for an overloaded day.');
      return;
    }
    const seq = 1001 + state.orders.length;
    const tagSeq = 101 + state.orders.length;
    const orderNumber = `TK-${seq}`;
    const tagNumber = `T-${tagSeq}`;
    const now = new Date().toISOString();
    const totalPaise = effectiveUnitPaise * quantity + extraPaise;
    const advPaise = advanceRupees.trim() ? Math.min(totalPaise, rupeesToPaise(advanceRupees)) : 0;

    const order: Order = {
      id: uid('ord'),
      orderNumber,
      tagNumber,
      customerId,
      garments: [
        {
          id: uid('gi'),
          garmentTemplateId,
          quantity,
          designDescription: sanitizeText(designDescription, 240) || 'Standard finish',
          neckline: neckline || undefined,
          sleeve: sleeve || undefined,
          lining,
          embroideryWork: sanitizeText(embroideryWork, 120) || undefined,
          referencePhotoIds: [],
          measurementProfileId: latestMeas?.id,
          unitPricePaise: effectiveUnitPaise,
          priceListId: latestPriceList?.id,
          priceOverrideReason: priceOverrideReason.trim() || undefined,
          extraChargesPaise: extraPaise,
          extraChargeNote: [lining ? 'Lining' : '', embroideryWork ? 'Work' : '', urgency === 'express' ? 'Express' : ''].filter(Boolean).join(' + ') || undefined,
          assignedWorkerId: workerId || undefined,
        },
      ],
      custodyItems: waitingForCloth
        ? []
        : [
            {
              id: uid('cus'),
              tagNumber: `${tagNumber}-A`,
              itemType: 'cloth',
              description: sanitizeText(custodyDesc, 160) || 'Fabric piece',
              quantity: custodyQty,
              unitLabel: 'set',
              photoId: custodyPhotoId,
              receivedAt: now,
              receivedBy: state.currentActor,
            },
          ],
      stageId: 'received',
      stageHistory: [{ id: uid('sh'), stageId: 'received', changedBy: state.currentActor, changedAt: now }],
      urgency,
      trialDate: addDaysYmd(deliveryDate, -2),
      deliveryDate,
      suggestedDate: suggestion.suggestedDate,
      dateOverrideReason: willOverload ? sanitizeText(dateOverrideReason, 160) : undefined,
      discountPaise: 0,
      assignedWorkerId: workerId || undefined,
      waitingForCloth,
      createdBy: state.currentActor,
      createdAt: now,
      updatedAt: now,
    };

    onCreate(order, {
      initialChargePaise: totalPaise,
      advancePaise: advPaise,
      advanceMode,
      priceOverrideNote: priceOverrideRupees.trim()
        ? `Override ₹${priceOverrideRupees} (was ${formatPaise(baseUnitPaise)}): ${priceOverrideReason}`
        : undefined,
    });
  };

  return (
    <Modal open={open} onClose={onClose} title={tr.actions.newOrder} wide>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Field
          label={tr.orders.customer}
          hint={latestMeas ? `Prefilled latest profile: v${latestMeas.version} (${latestMeas.unit})` : 'No saved measurement yet'}
        >
          <select className={inputClass} value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
            {state.customers.filter((c) => !c.deletedAt).map((c) => (
              <option key={c.id} value={c.id}>
                {c.nameEn} / {c.nameTa} {c.phone ? `(${c.phone})` : ''}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Garment Type">
          <select className={inputClass} value={garmentTemplateId} onChange={(e) => setGarmentTemplateId(e.target.value)}>
            {state.garmentTemplates.map((g) => (
              <option key={g.id} value={g.id}>{g.nameEn} / {g.nameTa}</option>
            ))}
          </select>
        </Field>
        <Field label="Quantity">
          <input type="number" min={1} max={50} className={`${inputClass} tabular-nums`} value={quantity} onChange={(e) => setQuantity(Math.max(1, Number(e.target.value) || 1))} />
        </Field>
        <Field label={tr.orders.worker}>
          <select className={inputClass} value={workerId} onChange={(e) => setWorkerId(e.target.value)}>
            {state.workers.filter((w) => w.active).map((w) => (
              <option key={w.id} value={w.id}>{state.locale === 'ta' ? w.nameTa : w.name}</option>
            ))}
          </select>
        </Field>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Field label="Neckline">
          <select className={inputClass} value={neckline} onChange={(e) => setNeckline(e.target.value)}>
            <option value="">Choose...</option>
            {activeTemplate?.necklineOptions.map((n) => (
              <option key={n.en} value={n.en}>{n.en} / {n.ta}</option>
            ))}
          </select>
        </Field>
        <Field label="Sleeve">
          <select className={inputClass} value={sleeve} onChange={(e) => setSleeve(e.target.value)}>
            <option value="">Choose...</option>
            {activeTemplate?.sleeveOptions.map((s) => (
              <option key={s.en} value={s.en}>{s.en} / {s.ta}</option>
            ))}
          </select>
        </Field>
        <Field label={tr.orders.urgency}>
          <select className={inputClass} value={urgency} onChange={(e) => setUrgency(e.target.value as Urgency)}>
            <option value="normal">Normal</option>
            <option value="urgent">Urgent</option>
            <option value="express">Express (+charge)</option>
          </select>
        </Field>
      </div>

      <div className="flex flex-wrap items-center gap-4">
        <label className="flex items-center gap-2 text-sm font-medium cursor-pointer">
          <input type="checkbox" checked={lining} onChange={(e) => setLining(e.target.checked)} className="w-5 h-5 accent-zari" />
          Lining included
        </label>
        <label className="flex items-center gap-2 text-sm font-medium cursor-pointer">
          <input type="checkbox" checked={waitingForCloth} onChange={(e) => setWaitingForCloth(e.target.checked)} className="w-5 h-5 accent-gold" />
          Waiting for cloth
        </label>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Field label="Design description">
          <input className={inputClass} value={designDescription} onChange={(e) => setDesignDescription(e.target.value)} placeholder="Piping, dori tassel, etc." />
        </Field>
        <Field label="Embroidery / Aari work (optional)">
          <input className={inputClass} value={embroideryWork} onChange={(e) => setEmbroideryWork(e.target.value)} placeholder="Leaves blank if none" />
        </Field>
      </div>

      {/* Custody item quick log */}
      {!waitingForCloth && (
        <div className="rounded-xl bg-parchment border border-hairline p-3 space-y-2.5">
          <div className="text-sm font-semibold text-ink">{tr.orders.custodyLog}</div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input className={`${inputClass} sm:col-span-2`} value={custodyDesc} onChange={(e) => setCustodyDesc(e.target.value)} placeholder="Cloth description & color" />
            <div className="flex gap-2">
              <input type="number" min={1} className={`${inputClass} tabular-nums`} value={custodyQty} onChange={(e) => setCustodyQty(Math.max(1, Number(e.target.value) || 1))} />
              <label className="min-h-[48px] px-3 rounded-xl bg-card border border-hairline flex items-center justify-center cursor-pointer shrink-0 hover:border-zari">
                <Camera className="w-5 h-5 text-zari" />
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handlePhotoUpload(f);
                  }}
                />
              </label>
            </div>
          </div>
          {faceWarning && (
            <div className="text-xs bg-gold-soft border border-gold/40 text-ink p-2 rounded-lg flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-gold shrink-0" />
              <span>{faceWarning}</span>
            </div>
          )}
          {custodyPhotoId && <div className="text-xs text-sage font-medium">✓ Photo attached (metadata stripped for privacy)</div>}
        </div>
      )}

      {/* Delivery date & capacity warning */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Field
          label={tr.orders.deliveryDate}
          hint={`${tr.orders.dateSuggestion}: ${formatShortDate(suggestion.suggestedDate)} (${suggestion.freeCapacityOnDate} free)`}
        >
          <input type="date" className={inputClass} value={deliveryDate} onChange={(e) => setDeliveryDate(e.target.value)} />
        </Field>
        <div className="flex items-end">
          <Button variant="secondary" className="w-full" onClick={() => setDeliveryDate(suggestion.suggestedDate)}>
            Use Suggested: {formatShortDate(suggestion.suggestedDate)}
          </Button>
        </div>
      </div>

      {willOverload && (
        <div className="rounded-xl bg-red-50 border border-red-200 p-3 space-y-2">
          <div className="text-xs font-semibold text-red-800 flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4" />
            {tr.orders.capacityWarning} ({selectedDayWorkload.committedPieces}/{selectedDayWorkload.capacity} booked)
          </div>
          <input
            className={inputClass}
            value={dateOverrideReason}
            onChange={(e) => setDateOverrideReason(e.target.value)}
            placeholder="Reason e.g. Wedding emergency, extra evening shift"
          />
        </div>
      )}

      {/* Price & Advance */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-hairline">
        <Field label={`Unit (List ${formatPaise(baseUnitPaise)})`}>
          <input type="number" className={`${inputClass} tabular-nums`} value={priceOverrideRupees} onChange={(e) => setPriceOverrideRupees(e.target.value)} placeholder={String(baseUnitPaise / 100)} />
        </Field>
        <Field label="Override reason">
          <input className={inputClass} value={priceOverrideReason} onChange={(e) => setPriceOverrideReason(e.target.value)} placeholder="Optional" />
        </Field>
        <Field label="Advance (₹)">
          <input type="number" className={`${inputClass} tabular-nums`} value={advanceRupees} onChange={(e) => setAdvanceRupees(e.target.value)} placeholder="0" />
        </Field>
        <Field label="Mode">
          <select className={inputClass} value={advanceMode} onChange={(e) => setAdvanceMode(e.target.value as PaymentMode)}>
            <option value="upi">UPI</option>
            <option value="cash">Cash</option>
            <option value="bank">Bank</option>
            <option value="card">Card</option>
          </select>
        </Field>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-hairline">
        <div className="text-sm font-bold text-ink tabular-nums">
          Order Total: {formatPaise(effectiveUnitPaise * quantity + extraPaise)}
          <span className="text-xs font-normal text-muted ml-2">(Fictional example rate)</span>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={onClose}>{tr.actions.cancel}</Button>
          <Button onClick={handleCreate}>Save Order</Button>
        </div>
      </div>
    </Modal>
  );
}

function OrderDetailModal({
  order,
  onClose,
  onAdvanceStage,
  onUpdateOrder,
  onRecordPayment,
  onDelete,
  onPrint,
  onCreateAlteration,
  onSendTemplate,
  onCreateStatusLink,
  onRevokeStatusLink,
}: {
  order: Order;
  onClose: () => void;
  onAdvanceStage: (stageId: string, note?: string) => void;
  onUpdateOrder: (order: Order) => void;
  onRecordPayment: (amountPaise: number, mode: PaymentMode, type: 'part_payment' | 'balance' | 'waiver' | 'refund', note: string) => void;
  onDelete: () => void;
  onPrint: (mode: PrintDocMode) => void;
  onCreateAlteration: () => void;
  onSendTemplate: (key: 'order_confirmation' | 'ready_pickup' | 'balance_due' | 'delay_notice' | 'waiting_cloth', channel: 'whatsapp' | 'sms') => void;
  onCreateStatusLink: () => void;
  onRevokeStatusLink: (id: string) => void;
}) {
  const { state } = useApp();
  const tr = t(state.locale);
  const cust = state.customers.find((c) => c.id === order.customerId);
  const summary = getOrderBalanceSummary(order.id, state.ledger);
  const [payAmount, setPayAmount] = useState(summary.balanceDuePaise > 0 ? String(summary.balanceDuePaise / 100) : '');
  const [payMode, setPayMode] = useState<PaymentMode>('upi');
  const [showDeliver, setShowDeliver] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [drawing, setDrawing] = useState(false);
  const [hasSig, setHasSig] = useState(false);

  const activeLinks = state.statusLinks.filter((l) => l.orderId === order.id && !l.revokedAt);

  const handleToggleCustodyReturned = (item: CustodyItem) => {
    const now = new Date().toISOString();
    onUpdateOrder({
      ...order,
      custodyItems: order.custodyItems.map((c) =>
        c.id === item.id
          ? { ...c, returnedAt: c.returnedAt ? undefined : now, returnedBy: c.returnedAt ? undefined : state.currentActor }
          : c
      ),
    });
  };

  const handleCompleteDelivery = () => {
    const now = new Date().toISOString();
    const collectedPaise = payAmount.trim() ? rupeesToPaise(payAmount) : 0;
    if (collectedPaise > 0) {
      onRecordPayment(collectedPaise, payMode, 'balance', `Final balance on handover (${order.orderNumber})`);
    }
    const sigUrl = hasSig && canvasRef.current ? canvasRef.current.toDataURL('image/png') : undefined;
    onUpdateOrder({
      ...order,
      stageId: 'delivered',
      stageHistory: [...order.stageHistory, { id: uid('sh'), stageId: 'delivered', changedBy: state.currentActor, changedAt: now, note: 'Handed over to customer' }],
      custodyItems: order.custodyItems.map((c) => ({ ...c, returnedAt: c.returnedAt ?? now, returnedBy: c.returnedBy ?? state.currentActor })),
      delivery: {
        deliveredAt: now,
        handedOverBy: state.currentActor,
        itemsReturnedIds: order.custodyItems.map((c) => c.id),
        balanceCollectedPaise: collectedPaise,
        acknowledgementType: sigUrl ? 'signature' : 'tap',
        signatureDataUrl: sigUrl,
        acknowledgedByName: cust?.nameEn ?? 'Customer',
      },
    });
    setShowDeliver(false);
  };

  return (
    <Modal open={true} onClose={onClose} title={`${order.orderNumber} · Tag ${order.tagNumber}`} wide>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="font-bold text-lg text-ink">{cust?.nameEn} / <span className="font-tamil">{cust?.nameTa}</span></div>
          <div className="text-xs text-muted tabular-nums">
            {cust?.phone || 'No phone'} · Delivery: <strong>{formatShortDate(order.deliveryDate, state.locale)}</strong>
            {order.trialDate && ` · Trial: ${formatShortDate(order.trialDate, state.locale)}`}
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Button size="sm" variant="secondary" onClick={() => onPrint('slip')}><Printer className="w-3.5 h-3.5" /> Slip</Button>
          <Button size="sm" variant="secondary" onClick={() => onPrint('tag')}>Tag</Button>
          <Button size="sm" variant="secondary" onClick={() => onPrint('bill')}>Bill</Button>
          <Button size="sm" variant="secondary" onClick={onCreateAlteration}><RotateCcw className="w-3.5 h-3.5" /> Alter</Button>
          <Button size="sm" variant="ghost" onClick={onDelete}><Trash2 className="w-4 h-4 text-red-700" /></Button>
        </div>
      </div>

      {/* One-tap Stage Buttons */}
      <div className="space-y-2">
        <div className="text-xs font-semibold text-muted uppercase tracking-wide">One-tap Stage Progress</div>
        <div className="flex flex-wrap gap-1.5">
          {state.stages
            .slice()
            .sort((a, b) => a.order - b.order)
            .map((st) => {
              const active = order.stageId === st.id;
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => onAdvanceStage(st.id)}
                  style={active ? { backgroundColor: st.color, borderColor: st.color, color: '#fff' } : undefined}
                  className={`px-3 min-h-[42px] rounded-xl text-xs font-semibold border transition ${
                    active ? 'shadow-soft' : 'bg-card border-hairline text-ink hover:border-zari/40'
                  }`}
                >
                  {state.locale === 'ta' ? st.nameTa : st.nameEn}
                </button>
              );
            })}
        </div>
      </div>

      {/* Money summary + quick receive */}
      <div className="rounded-xl bg-parchment border border-hairline p-3 space-y-2.5">
        <div className="grid grid-cols-3 gap-2 text-center tabular-nums">
          <div>
            <div className="text-xs text-muted">{tr.orders.total}</div>
            <div className="font-bold text-ink">{formatPaise(summary.chargedPaise - summary.discountsAndWaiversPaise)}</div>
          </div>
          <div>
            <div className="text-xs text-muted">{tr.orders.paid}</div>
            <div className="font-bold text-sage">{formatPaise(summary.paidPaise)}</div>
          </div>
          <div>
            <div className="text-xs text-muted">{tr.orders.balance}</div>
            <div className="font-bold text-zari">{formatPaise(summary.balanceDuePaise)}</div>
          </div>
        </div>
        {summary.balanceDuePaise > 0 && (
          <div className="flex flex-wrap gap-2 pt-2 border-t border-hairline">
            <input
              type="number"
              className="flex-1 min-w-[110px] min-h-[44px] px-3 rounded-xl border border-hairline bg-card tabular-nums font-semibold"
              value={payAmount}
              onChange={(e) => setPayAmount(e.target.value)}
              placeholder="Amount ₹"
            />
            <select
              className="min-h-[44px] px-3 rounded-xl border border-hairline bg-card text-sm"
              value={payMode}
              onChange={(e) => setPayMode(e.target.value as PaymentMode)}
            >
              <option value="upi">UPI</option>
              <option value="cash">Cash</option>
              <option value="bank">Bank</option>
              <option value="card">Card</option>
            </select>
            <Button
              size="sm"
              variant="sage"
              onClick={() => {
                if (!payAmount.trim()) return;
                onRecordPayment(rupeesToPaise(payAmount), payMode, 'part_payment', `Received for ${order.orderNumber}`);
                setPayAmount('');
              }}
            >
              Received
            </Button>
          </div>
        )}
      </div>

      {/* Custody Log */}
      <div className="space-y-2">
        <div className="text-sm font-bold text-ink">{tr.orders.custodyLog}</div>
        {order.custodyItems.length === 0 ? (
          <p className="text-xs text-muted">No items received yet.</p>
        ) : (
          <div className="space-y-1.5">
            {order.custodyItems.map((it) => {
              const photo = it.photoId ? state.photos.find((p) => p.id === it.photoId) : undefined;
              return (
                <div key={it.id} className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-card border border-hairline text-sm">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {photo && <img src={photo.dataUrl} alt={it.description} className="w-11 h-11 rounded-lg object-cover border border-hairline shrink-0" />}
                    <div className="min-w-0">
                      <div className="font-medium text-ink truncate">{it.description} ({it.quantity} {it.unitLabel})</div>
                      <div className="text-xs text-muted tabular-nums">Tag {it.tagNumber} {it.returnedAt ? '· Returned' : '· In shop'}</div>
                    </div>
                  </div>
                  <Button size="sm" variant={it.returnedAt ? 'secondary' : 'ghost'} onClick={() => handleToggleCustodyReturned(it)}>
                    {it.returnedAt ? '✓ Returned' : 'Mark Returned'}
                  </Button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Respectful Communication + Status Link */}
      <div className="space-y-2">
        <div className="text-sm font-bold text-ink">Customer Updates (from your own phone)</div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" onClick={() => onSendTemplate('order_confirmation', 'whatsapp')}>
            <MessageCircle className="w-4 h-4 text-sage" /> Confirm WA
          </Button>
          <Button size="sm" variant="secondary" onClick={() => onSendTemplate('ready_pickup', 'whatsapp')}>
            <MessageCircle className="w-4 h-4 text-sage" /> Ready WA
          </Button>
          <Button size="sm" variant="secondary" onClick={() => onSendTemplate('balance_due', 'sms')}>
            Balance SMS
          </Button>
          <Button size="sm" variant="secondary" onClick={onCreateStatusLink}>
            <Link2 className="w-4 h-4" /> Status Link
          </Button>
        </div>
        {activeLinks.map((lnk) => (
          <div key={lnk.id} className="flex items-center justify-between text-xs bg-parchment border border-hairline rounded-lg px-3 py-2">
            <span className="tabular-nums">Active link ...{lnk.tokenPreview} · Expires {formatShortDate(lnk.expiresAt)}</span>
            <button type="button" className="text-red-700 font-semibold" onClick={() => onRevokeStatusLink(lnk.id)}>
              Revoke
            </button>
          </div>
        ))}
      </div>

      {/* Handover / Delivery */}
      {order.stageId !== 'delivered' && (
        <div className="pt-2 border-t border-hairline space-y-2">
          {!showDeliver ? (
            <Button className="w-full" variant="sage" onClick={() => setShowDeliver(true)}>
              <PackageCheck className="w-4 h-4" />
              {tr.actions.deliver}
            </Button>
          ) : (
            <div className="rounded-xl bg-sage-soft/50 border border-sage/30 p-3 space-y-3">
              <div className="text-sm font-bold text-ink">Customer Acknowledgement (tap or sign)</div>
              <canvas
                ref={canvasRef}
                width={420}
                height={110}
                className="w-full h-[110px] bg-white rounded-xl border border-hairline touch-none"
                onPointerDown={(e) => {
                  const ctx = canvasRef.current?.getContext('2d');
                  if (!ctx || !canvasRef.current) return;
                  const rect = canvasRef.current.getBoundingClientRect();
                  ctx.strokeStyle = '#1C1B22';
                  ctx.lineWidth = 2.2;
                  ctx.beginPath();
                  ctx.moveTo(e.clientX - rect.left, e.clientY - rect.top);
                  setDrawing(true);
                  setHasSig(true);
                }}
                onPointerMove={(e) => {
                  if (!drawing || !canvasRef.current) return;
                  const ctx = canvasRef.current.getContext('2d');
                  if (!ctx) return;
                  const rect = canvasRef.current.getBoundingClientRect();
                  ctx.lineTo(e.clientX - rect.left, e.clientY - rect.top);
                  ctx.stroke();
                }}
                onPointerUp={() => setDrawing(false)}
                onPointerLeave={() => setDrawing(false)}
              />
              <div className="flex gap-2 justify-end">
                <Button size="sm" variant="secondary" onClick={() => {
                  const ctx = canvasRef.current?.getContext('2d');
                  if (ctx && canvasRef.current) ctx.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
                  setHasSig(false);
                }}>Clear</Button>
                <Button size="sm" variant="sage" onClick={handleCompleteDelivery}>
                  <CheckCircle2 className="w-4 h-4" /> Confirm Handover
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Visible Stage History */}
      <div className="space-y-1.5 pt-2 border-t border-hairline">
        <div className="text-xs font-semibold text-muted uppercase tracking-wide">{tr.orders.statusHistory}</div>
        <div className="space-y-1">
          {order.stageHistory.slice().reverse().map((h) => {
            const st = state.stages.find((s) => s.id === h.stageId);
            return (
              <div key={h.id} className="text-xs flex justify-between gap-2 text-muted">
                <span>
                  <strong className="text-ink">{state.locale === 'ta' ? st?.nameTa : st?.nameEn ?? h.stageId}</strong> by {h.changedBy}
                  {h.note ? ` — ${h.note}` : ''}
                </span>
                <span className="tabular-nums shrink-0">{formatDateTime(h.changedAt)}</span>
              </div>
            );
          })}
        </div>
      </div>
    </Modal>
  );
}
