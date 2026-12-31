import { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Plus, Truck, UserCog } from 'lucide-react';
import { useApp } from '../state/AppContext';
import { formatPaise, rupeesToPaise } from '../modules/ledger';
import { formatShortDate, todayYmd, uid } from '../lib/utils';
import { Badge, Button, Card, Field, Modal, inputClass } from './ui';

export function WorkersView({ onSelectOrder }: { onSelectOrder: (orderId: string) => void }) {
  const { state, advanceOrderStage, upsertOutsourcedJob, addPieceRate, showToast } = useApp();
  const today = todayYmd();
  const [selectedWorkerId, setSelectedWorkerId] = useState(state.workers[0]?.id ?? '');
  const [showOutsourceModal, setShowOutsourceModal] = useState(false);
  const [vendorName, setVendorName] = useState('');
  const [workType, setWorkType] = useState<'aari' | 'embroidery' | 'fall_pico' | 'dyeing' | 'handwork' | 'other'>('aari');
  const [outOrderId, setOutOrderId] = useState(state.orders[0]?.id ?? '');
  const [outDesc, setOutDesc] = useState('');
  const [outReturn, setOutReturn] = useState(today);
  const [outCostRupees, setOutCostRupees] = useState('');

  const workerOrders = useMemo(() => {
    return state.orders.filter(
      (o) => !o.deletedAt && o.assignedWorkerId === selectedWorkerId && o.stageId !== 'delivered'
    );
  }, [state.orders, selectedWorkerId]);

  const workerPieceTotal = useMemo(() => {
    return state.pieceRates
      .filter((p) => p.workerId === selectedWorkerId)
      .reduce((s, p) => s + p.totalPaise, 0);
  }, [state.pieceRates, selectedWorkerId]);

  const customerMap = useMemo(() => new Map(state.customers.map((c) => [c.id, c])), [state.customers]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-ink">Workers &amp; Outsourced Work</h1>
          <p className="text-xs text-muted">Daily tasks per worker and optional piece-rate entries (shop&apos;s own rates, no payroll claims).</p>
        </div>
        <Button onClick={() => setShowOutsourceModal(true)}>
          <Plus className="w-4 h-4" /> Send to Vendor
        </Button>
      </div>

      {/* Worker tabs */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {state.workers.map((w) => (
          <button
            key={w.id}
            type="button"
            onClick={() => setSelectedWorkerId(w.id)}
            className={`px-4 min-h-[48px] rounded-xl border text-sm font-semibold whitespace-nowrap ${
              selectedWorkerId === w.id ? 'bg-zari text-white border-zari' : 'bg-card border-hairline text-ink'
            }`}
          >
            {state.locale === 'ta' ? w.nameTa : w.name} ({w.role})
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Today's Tasks */}
        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-ink flex items-center gap-2">
              <UserCog className="w-4 h-4 text-zari" />
              Assigned Orders ({workerOrders.length})
            </h2>
            <span className="text-xs font-semibold text-muted tabular-nums">
              Recorded Piece-Rates: {formatPaise(workerPieceTotal)}
            </span>
          </div>
          <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
            {workerOrders.slice(0, 20).map((ord) => {
              const cust = customerMap.get(ord.customerId);
              const worker = state.workers.find((w) => w.id === selectedWorkerId);
              const tplId = ord.garments[0]?.garmentTemplateId ?? 'tpl_blouse';
              const qty = ord.garments.reduce((s, g) => s + g.quantity, 0);
              return (
                <div key={ord.id} className="p-3 rounded-xl bg-parchment border border-hairline space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <button type="button" onClick={() => onSelectOrder(ord.id)} className="text-left">
                      <div className="font-bold text-sm text-ink">{ord.orderNumber} · {cust?.nameEn}</div>
                      <div className="text-xs text-muted">Due {formatShortDate(ord.deliveryDate)} · Stage: {ord.stageId}</div>
                    </button>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        const rate = worker?.pieceRatePerGarmentPaise[tplId] ?? 10000;
                        addPieceRate({
                          id: uid('pr'),
                          workerId: selectedWorkerId,
                          orderId: ord.id,
                          garmentTemplateId: tplId,
                          quantity: qty,
                          ratePaise: rate,
                          totalPaise: rate * qty,
                          workDate: today,
                          createdAt: new Date().toISOString(),
                        });
                      }}
                    >
                      + Piece Entry
                    </Button>
                  </div>
                  <div className="flex gap-1.5 flex-wrap">
                    {['cutting', 'stitching', 'finishing', 'ready'].map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => advanceOrderStage(ord.id, st, 'Worker view tap')}
                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold border min-h-[36px] ${
                          ord.stageId === st ? 'bg-ink text-white border-ink' : 'bg-card border-hairline text-ink'
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </Card>

        {/* Outsourced Work Tracker */}
        <Card className="space-y-3">
          <h2 className="font-bold text-ink flex items-center gap-2">
            <Truck className="w-4 h-4 text-gold" />
            Outsourced Vendor Jobs ({state.outsourcedJobs.length})
          </h2>
          <div className="space-y-2.5">
            {state.outsourcedJobs.map((job) => {
              const ord = state.orders.find((o) => o.id === job.orderId);
              const isOverdue = !job.receivedDate && job.expectedReturnDate < today;
              return (
                <div key={job.id} className={`p-3 rounded-xl border space-y-1.5 ${isOverdue ? 'bg-red-50/60 border-red-200' : 'bg-parchment border-hairline'}`}>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-bold text-sm text-ink">{job.vendorName}</div>
                      <div className="text-xs text-muted">{job.itemDescription} ({ord?.orderNumber})</div>
                    </div>
                    {job.receivedDate ? (
                      <Badge color="#2F6F4E"><CheckCircle2 className="w-3 h-3" /> Returned</Badge>
                    ) : isOverdue ? (
                      <Badge color="#B91C1C"><AlertTriangle className="w-3 h-3" /> Overdue</Badge>
                    ) : (
                      <Badge color="#B47B2B">At vendor</Badge>
                    )}
                  </div>
                  <div className="flex items-center justify-between text-xs text-muted tabular-nums">
                    <span>Expected {formatShortDate(job.expectedReturnDate)} · Cost {formatPaise(job.costPaise)}</span>
                    {!job.receivedDate && (
                      <Button
                        size="sm"
                        variant="sage"
                        onClick={() => {
                          upsertOutsourcedJob({ ...job, receivedDate: today, updatedAt: new Date().toISOString() });
                          showToast('Marked returned from vendor');
                        }}
                      >
                        Mark Received
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      </div>

      <Modal open={showOutsourceModal} onClose={() => setShowOutsourceModal(false)} title="Send Outsourced Job to Vendor">
        <Field label="Order">
          <select className={inputClass} value={outOrderId} onChange={(e) => setOutOrderId(e.target.value)}>
            {state.orders.filter((o) => !o.deletedAt).slice(0, 40).map((o) => (
              <option key={o.id} value={o.id}>{o.orderNumber} (Tag {o.tagNumber})</option>
            ))}
          </select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Vendor Name"><input className={inputClass} value={vendorName} onChange={(e) => setVendorName(e.target.value)} placeholder="e.g. Lakshmi Aari" /></Field>
          <Field label="Work Type">
            <select className={inputClass} value={workType} onChange={(e) => setWorkType(e.target.value as typeof workType)}>
              <option value="aari">Aari Work</option>
              <option value="embroidery">Embroidery</option>
              <option value="fall_pico">Fall &amp; Pico</option>
              <option value="dyeing">Dyeing</option>
              <option value="handwork">Handwork</option>
              <option value="other">Other</option>
            </select>
          </Field>
        </div>
        <Field label="Item description"><input className={inputClass} value={outDesc} onChange={(e) => setOutDesc(e.target.value)} placeholder="Bridal blouse sleeves" /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Expected return"><input type="date" className={inputClass} value={outReturn} onChange={(e) => setOutReturn(e.target.value)} /></Field>
          <Field label="Cost (₹)"><input type="number" className={`${inputClass} tabular-nums`} value={outCostRupees} onChange={(e) => setOutCostRupees(e.target.value)} placeholder="0" /></Field>
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setShowOutsourceModal(false)}>Cancel</Button>
          <Button
            onClick={() => {
              if (!vendorName.trim()) return;
              upsertOutsourcedJob({
                id: uid('out'),
                orderId: outOrderId,
                vendorName: vendorName.trim(),
                workType,
                itemDescription: outDesc.trim() || workType,
                sentDate: today,
                expectedReturnDate: outReturn,
                costPaise: outCostRupees.trim() ? rupeesToPaise(outCostRupees) : 0,
                paidPaise: 0,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
              });
              setShowOutsourceModal(false);
              setVendorName('');
              setOutDesc('');
              setOutCostRupees('');
            }}
          >
            Save Job
          </Button>
        </div>
      </Modal>
    </div>
  );
}
