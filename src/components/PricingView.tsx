import { useMemo, useState } from 'react';
import { Calculator, Plus, Tag } from 'lucide-react';
import { useApp } from '../state/AppContext';
import { formatPaise, rupeesToPaise } from '../modules/ledger';
import { addDaysYmd, todayYmd, uid } from '../lib/utils';
import type { Order, PriceList, Quote } from '../types/domain';
import { Badge, Button, Card, Field, inputClass } from './ui';

export function PricingView({ onConvertedOrder }: { onConvertedOrder: (orderId: string) => void }) {
  const { state, savePriceList, saveQuote, upsertOrder, showToast } = useApp();
  const sortedLists = useMemo(
    () => [...state.priceLists].sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom)),
    [state.priceLists]
  );
  const currentList = sortedLists[0];
  const [quoteCustId, setQuoteCustId] = useState(state.customers[0]?.id ?? '');
  const [quoteTplId, setQuoteTplId] = useState(state.garmentTemplates[0]?.id ?? 'tpl_blouse');
  const [qty, setQty] = useState(1);
  const [lining, setLining] = useState(true);
  const [embroidery, setEmbroidery] = useState(false);
  const [express, setExpress] = useState(false);
  const [discountRupees, setDiscountRupees] = useState('');
  const [newListName, setNewListName] = useState('');
  const [editedRates, setEditedRates] = useState<Record<string, string>>({});

  const tplMap = new Map(state.garmentTemplates.map((g) => [g.id, g]));
  const priceItem = currentList?.items.find((i) => i.garmentTemplateId === quoteTplId);
  const unitPaise =
    (priceItem?.basePricePaise ?? 0) +
    (lining ? priceItem?.liningChargePaise ?? 0 : 0) +
    (embroidery ? priceItem?.embroideryChargePaise ?? 0 : 0) +
    (express ? priceItem?.expressChargePaise ?? 0 : 0);
  const discountPaise = discountRupees.trim() ? rupeesToPaise(discountRupees) : 0;
  const totalPaise = Math.max(0, unitPaise * qty - discountPaise);

  const handleSaveQuote = () => {
    if (!currentList || !quoteCustId) return;
    const q: Quote = {
      id: uid('qt'),
      quoteNumber: `QT-${101 + state.quotes.length}`,
      customerId: quoteCustId,
      priceListId: currentList.id,
      items: [{ garmentTemplateId: quoteTplId, quantity: qty, lining, embroidery, express, unitTotalPaise: unitPaise }],
      discountPaise,
      totalPaise,
      status: 'approved',
      createdAt: new Date().toISOString(),
    };
    saveQuote(q);
    showToast(`Saved quote ${q.quoteNumber}`);
  };

  const handleConvertQuote = (q: Quote) => {
    const now = new Date().toISOString();
    const orderId = uid('ord');
    const orderNum = `TK-${1001 + state.orders.length}`;
    const tagNum = `T-${101 + state.orders.length}`;
    const item = q.items[0];
    const order: Order = {
      id: orderId,
      orderNumber: orderNum,
      tagNumber: tagNum,
      customerId: q.customerId,
      garments: [
        {
          id: uid('gi'),
          garmentTemplateId: item.garmentTemplateId,
          quantity: item.quantity,
          designDescription: `Converted from ${q.quoteNumber}`,
          lining: item.lining,
          embroideryWork: item.embroidery ? 'Embroidery / Work' : undefined,
          referencePhotoIds: [],
          unitPricePaise: item.unitTotalPaise,
          priceListId: q.priceListId,
          extraChargesPaise: 0,
        },
      ],
      custodyItems: [],
      stageId: 'received',
      stageHistory: [{ id: uid('sh'), stageId: 'received', changedBy: state.currentActor, changedAt: now, note: `From ${q.quoteNumber}` }],
      urgency: item.express ? 'express' : 'normal',
      deliveryDate: addDaysYmd(todayYmd(), item.express ? 2 : 5),
      discountPaise: q.discountPaise,
      waitingForCloth: true,
      createdBy: state.currentActor,
      createdAt: now,
      updatedAt: now,
    };
    upsertOrder(order, { initialChargePaise: item.unitTotalPaise * item.quantity });
    saveQuote({ ...q, status: 'converted', convertedOrderId: orderId });
    onConvertedOrder(orderId);
  };

  const handleCreateNewPriceListVersion = () => {
    if (!currentList) return;
    const pl: PriceList = {
      id: uid('pl'),
      name: newListName.trim() || `Shop Rates (${todayYmd()})`,
      effectiveFrom: todayYmd(),
      isFictionalExample: false,
      createdBy: state.currentActor,
      createdAt: new Date().toISOString(),
      items: currentList.items.map((it) => ({
        ...it,
        basePricePaise: editedRates[it.garmentTemplateId]
          ? rupeesToPaise(editedRates[it.garmentTemplateId])
          : it.basePricePaise,
      })),
    };
    savePriceList(pl);
    setNewListName('');
    setEditedRates({});
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-ink">Price Lists &amp; Quote Builder</h1>
        <p className="text-xs text-muted">
          Dated price lists keep historical orders locked to their original rate. Demo prices are clearly fictional examples only.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Quote Builder */}
        <Card className="space-y-3">
          <h2 className="font-bold text-ink flex items-center gap-2">
            <Calculator className="w-4 h-4 text-zari" />
            Customer Quote Builder
          </h2>
          <Field label="Customer">
            <select className={inputClass} value={quoteCustId} onChange={(e) => setQuoteCustId(e.target.value)}>
              {state.customers.filter((c) => !c.deletedAt).map((c) => (
                <option key={c.id} value={c.id}>{c.nameEn} / {c.nameTa}</option>
              ))}
            </select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Garment">
              <select className={inputClass} value={quoteTplId} onChange={(e) => setQuoteTplId(e.target.value)}>
                {state.garmentTemplates.map((g) => <option key={g.id} value={g.id}>{g.nameEn}</option>)}
              </select>
            </Field>
            <Field label="Quantity">
              <input type="number" min={1} className={`${inputClass} tabular-nums`} value={qty} onChange={(e) => setQty(Math.max(1, Number(e.target.value) || 1))} />
            </Field>
          </div>
          <div className="flex flex-wrap gap-4 text-sm">
            <label className="flex items-center gap-2"><input type="checkbox" checked={lining} onChange={(e) => setLining(e.target.checked)} className="w-4 h-4 accent-zari" /> Lining (+{formatPaise(priceItem?.liningChargePaise ?? 0)})</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={embroidery} onChange={(e) => setEmbroidery(e.target.checked)} className="w-4 h-4 accent-zari" /> Embroidery (+{formatPaise(priceItem?.embroideryChargePaise ?? 0)})</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={express} onChange={(e) => setExpress(e.target.checked)} className="w-4 h-4 accent-zari" /> Express (+{formatPaise(priceItem?.expressChargePaise ?? 0)})</label>
          </div>
          <Field label="Discount (₹)">
            <input type="number" className={`${inputClass} tabular-nums`} value={discountRupees} onChange={(e) => setDiscountRupees(e.target.value)} placeholder="0" />
          </Field>
          <div className="flex items-center justify-between pt-2 border-t border-hairline">
            <div>
              <div className="text-xs text-muted">Calculated Quote Total</div>
              <div className="text-2xl font-bold text-zari tabular-nums">{formatPaise(totalPaise)}</div>
            </div>
            <Button onClick={handleSaveQuote}>Save Quote</Button>
          </div>
        </Card>

        {/* Versioned Price List Editor */}
        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-ink flex items-center gap-2">
              <Tag className="w-4 h-4 text-gold" />
              Active Price List
            </h2>
            {currentList?.isFictionalExample && <Badge color="#B47B2B">Fictional Example</Badge>}
          </div>
          <div className="text-xs text-muted">{currentList?.name} · Effective {currentList?.effectiveFrom}</div>
          <div className="space-y-2">
            {currentList?.items.map((it) => {
              const tpl = tplMap.get(it.garmentTemplateId);
              return (
                <div key={it.garmentTemplateId} className="flex items-center justify-between gap-2 text-sm">
                  <span className="font-medium text-ink">{tpl?.nameEn ?? it.garmentTemplateId}</span>
                  <input
                    type="number"
                    className="w-28 min-h-[42px] px-3 rounded-xl border border-hairline bg-parchment text-right tabular-nums font-semibold"
                    placeholder={String(it.basePricePaise / 100)}
                    value={editedRates[it.garmentTemplateId] ?? ''}
                    onChange={(e) => setEditedRates((prev) => ({ ...prev, [it.garmentTemplateId]: e.target.value }))}
                  />
                </div>
              );
            })}
          </div>
          <div className="flex gap-2">
            <input className={inputClass} placeholder="New version name..." value={newListName} onChange={(e) => setNewListName(e.target.value)} />
            <Button variant="secondary" onClick={handleCreateNewPriceListVersion}>
              <Plus className="w-4 h-4" /> New Version
            </Button>
          </div>
          <div className="text-xs text-muted">Version history: {sortedLists.length} list(s) preserved.</div>
        </Card>
      </div>

      {state.quotes.length > 0 && (
        <Card className="space-y-2.5">
          <h2 className="font-bold text-ink">Saved Quotes ({state.quotes.length})</h2>
          <div className="space-y-2">
            {state.quotes.map((q) => {
              const cust = state.customers.find((c) => c.id === q.customerId);
              return (
                <div key={q.id} className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-parchment border border-hairline text-sm">
                  <div>
                    <strong>{q.quoteNumber}</strong> · {cust?.nameEn} · <span className="tabular-nums font-semibold">{formatPaise(q.totalPaise)}</span>
                  </div>
                  {q.status === 'converted' ? (
                    <Badge color="#2F6F4E">Converted</Badge>
                  ) : (
                    <Button size="sm" onClick={() => handleConvertQuote(q)}>Convert to Order</Button>
                  )}
                </div>
              );
            })}
          </div>
        </Card>
      )}
    </div>
  );
}
