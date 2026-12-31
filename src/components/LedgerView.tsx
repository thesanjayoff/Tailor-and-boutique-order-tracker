import { useEffect, useMemo, useState } from 'react';
import { MessageCircle, QrCode, RotateCcw, Wallet } from 'lucide-react';
import { useApp } from '../state/AppContext';
import { t } from '../i18n/translations';
import {
  computeDailyCashBook,
  computeOutstandingTotalPaise,
  formatPaise,
  getCustomerStatement,
  getOrderBalanceSummary,
  rupeesToPaise,
} from '../modules/ledger';
import { buildWhatsAppLink, renderTemplate } from '../modules/reminders';
import { generateUpiQrDataUrl } from '../lib/upi';
import { formatDateTime, formatShortDate, todayYmd } from '../lib/utils';
import type { PaymentMode } from '../types/domain';
import { Badge, Button, Card, Field, Modal, inputClass } from './ui';

export function LedgerView() {
  const { state, recordLedgerEntry, reverseLedgerEntry, logMessageSent, showToast } = useApp();
  const tr = t(state.locale);
  const today = todayYmd();
  const [cashDate, setCashDate] = useState(today);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [upiQrUrl, setUpiQrUrl] = useState<string | null>(null);
  const [upiOrderId, setUpiOrderId] = useState<string | null>(null);
  const [reversalTarget, setReversalTarget] = useState<string | null>(null);
  const [reversalReason, setReversalReason] = useState('');
  const [manualPayOrderId, setManualPayOrderId] = useState<string>('');
  const [manualPayAmount, setManualPayAmount] = useState('');
  const [manualPayMode, setManualPayMode] = useState<PaymentMode>('upi');
  const [manualPayRef, setManualPayRef] = useState('');

  const customerMap = useMemo(() => new Map(state.customers.map((c) => [c.id, c])), [state.customers]);
  const cashBook = useMemo(() => computeDailyCashBook(cashDate, state.ledger), [cashDate, state.ledger]);
  const outstandingTotal = useMemo(() => computeOutstandingTotalPaise(state.ledger), [state.ledger]);

  const monthPrefix = cashDate.slice(0, 7);
  const monthlyCollectedPaise = useMemo(() => {
    return state.ledger
      .filter((e) => e.createdAt.startsWith(monthPrefix) && (e.type === 'advance' || e.type === 'part_payment' || e.type === 'balance'))
      .reduce((s, e) => s + e.amountPaise, 0);
  }, [state.ledger, monthPrefix]);

  const dueOrders = useMemo(() => {
    return state.orders
      .filter((o) => !o.deletedAt)
      .map((o) => ({ order: o, summary: getOrderBalanceSummary(o.id, state.ledger) }))
      .filter((x) => x.summary.balanceDuePaise > 0)
      .sort((a, b) => a.order.deliveryDate.localeCompare(b.order.deliveryDate) || b.summary.balanceDuePaise - a.summary.balanceDuePaise);
  }, [state.orders, state.ledger]);

  const customerStatement = useMemo(() => {
    if (!selectedCustomerId) return null;
    return getCustomerStatement(selectedCustomerId, state.ledger);
  }, [selectedCustomerId, state.ledger]);

  useEffect(() => {
    if (!upiOrderId) {
      setUpiQrUrl(null);
      return;
    }
    const ord = state.orders.find((o) => o.id === upiOrderId);
    if (!ord) return;
    const bal = getOrderBalanceSummary(ord.id, state.ledger).balanceDuePaise;
    generateUpiQrDataUrl({
      vpa: state.settings.upiVpa,
      payeeName: state.settings.upiPayeeName || state.settings.shopNameEn,
      amountPaise: bal > 0 ? bal : undefined,
      note: `Order ${ord.orderNumber}`,
      transactionRef: ord.orderNumber,
    })
      .then(setUpiQrUrl)
      .catch(() => setUpiQrUrl(null));
  }, [upiOrderId, state.orders, state.ledger, state.settings.upiVpa, state.settings.upiPayeeName, state.settings.shopNameEn]);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-ink">{tr.money.title}</h1>
        <p className="text-xs text-muted mt-0.5">{tr.money.ledgerDisclaimer}</p>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="space-y-1">
          <div className="text-xs text-muted font-medium">{tr.money.dailyCashBook}</div>
          <div className="text-2xl font-bold tabular-nums text-sage">{formatPaise(cashBook.netPaise)}</div>
        </Card>
        <Card className="space-y-1">
          <div className="text-xs text-muted font-medium">Month Collections ({monthPrefix})</div>
          <div className="text-2xl font-bold tabular-nums text-ink">{formatPaise(monthlyCollectedPaise)}</div>
        </Card>
        <Card className="space-y-1">
          <div className="text-xs text-muted font-medium">{tr.money.outstanding}</div>
          <div className="text-2xl font-bold tabular-nums text-zari">{formatPaise(outstandingTotal)}</div>
        </Card>
        <Card className="space-y-1">
          <div className="text-xs text-muted font-medium">Open Due Orders</div>
          <div className="text-2xl font-bold tabular-nums text-ink">{dueOrders.length}</div>
        </Card>
      </div>

      {/* Cash Book Mode Breakdown + Quick Entry */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-bold text-ink">{tr.money.dailyCashBook}</h2>
            <input
              type="date"
              className="min-h-[40px] px-3 rounded-xl border border-hairline bg-parchment text-sm"
              value={cashDate}
              onChange={(e) => setCashDate(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 tabular-nums">
            {(['upi', 'cash', 'bank', 'card'] as const).map((m) => (
              <div key={m} className="rounded-xl bg-parchment border border-hairline p-3 text-center">
                <div className="text-xs uppercase text-muted font-semibold">{m}</div>
                <div className="text-base font-bold text-ink mt-0.5">{formatPaise(cashBook.byMode[m])}</div>
              </div>
            ))}
          </div>
          <p className="text-[11px] text-muted">{tr.money.gstDisclaimer}</p>
        </Card>

        <Card className="space-y-3">
          <h2 className="font-bold text-ink flex items-center gap-2">
            <Wallet className="w-4 h-4 text-zari" />
            Record Payment Entry
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <select
              className={inputClass}
              value={manualPayOrderId}
              onChange={(e) => setManualPayOrderId(e.target.value)}
            >
              <option value="">Choose order...</option>
              {dueOrders.slice(0, 40).map(({ order, summary }) => (
                <option key={order.id} value={order.id}>
                  {order.orderNumber} — Due {formatPaise(summary.balanceDuePaise)}
                </option>
              ))}
            </select>
            <input
              type="number"
              className={`${inputClass} tabular-nums`}
              placeholder="Amount in ₹"
              value={manualPayAmount}
              onChange={(e) => setManualPayAmount(e.target.value)}
            />
            <select
              className={inputClass}
              value={manualPayMode}
              onChange={(e) => setManualPayMode(e.target.value as PaymentMode)}
            >
              <option value="upi">UPI</option>
              <option value="cash">Cash</option>
              <option value="bank">Bank Transfer</option>
              <option value="card">Card</option>
            </select>
            <input
              className={inputClass}
              placeholder="Ref # (optional)"
              value={manualPayRef}
              onChange={(e) => setManualPayRef(e.target.value)}
            />
          </div>
          <div className="flex gap-2">
            <Button
              variant="sage"
              className="flex-1"
              onClick={() => {
                const ord = state.orders.find((o) => o.id === manualPayOrderId);
                if (!ord || !manualPayAmount.trim()) return;
                recordLedgerEntry({
                  orderId: ord.id,
                  customerId: ord.customerId,
                  type: 'part_payment',
                  amountPaise: rupeesToPaise(manualPayAmount),
                  paymentMode: manualPayMode,
                  reference: manualPayRef,
                  note: `Counter payment (${ord.orderNumber})`,
                });
                setManualPayAmount('');
                setManualPayRef('');
              }}
            >
              Save Payment
            </Button>
            <Button
              variant="secondary"
              disabled={!manualPayOrderId}
              onClick={() => setUpiOrderId(manualPayOrderId)}
            >
              <QrCode className="w-4 h-4" /> UPI QR
            </Button>
          </div>
        </Card>
      </div>

      {/* Balance Due List (private to shop, polite click-to-chat only) */}
      <Card className="space-y-3">
        <h2 className="font-bold text-ink">{tr.money.balanceDueList}</h2>
        <div className="space-y-2 max-h-[320px] overflow-y-auto pr-1">
          {dueOrders.slice(0, 30).map(({ order, summary }) => {
            const cust = customerMap.get(order.customerId);
            return (
              <div
                key={order.id}
                className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-parchment border border-hairline"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-sm text-ink">
                    {order.orderNumber} · {cust?.nameEn}{' '}
                    <span className="text-muted text-xs">({formatShortDate(order.deliveryDate)})</span>
                  </div>
                  <div className="text-xs text-muted tabular-nums">
                    Due <strong className="text-zari">{formatPaise(summary.balanceDuePaise)}</strong> · Paid {formatPaise(summary.paidPaise)}
                  </div>
                </div>
                <div className="flex gap-1.5">
                  <Button size="sm" variant="secondary" onClick={() => setUpiOrderId(order.id)}>
                    <QrCode className="w-3.5 h-3.5" /> QR
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      const tpl = state.messageTemplates.find((m) => m.key === 'balance_due');
                      if (!cust || !tpl) return;
                      if (cust.optedOutMessages) {
                        showToast('Customer opted out of reminders');
                        return;
                      }
                      const msg = renderTemplate(tpl, cust.preferredLanguage, {
                        customerName: cust.preferredLanguage === 'ta' ? cust.nameTa : cust.nameEn,
                        shopName: cust.preferredLanguage === 'ta' ? state.settings.shopNameTa : state.settings.shopNameEn,
                        orderNumber: order.orderNumber,
                        balance: formatPaise(summary.balanceDuePaise),
                      });
                      logMessageSent({ customerId: cust.id, orderId: order.id, templateKey: 'balance_due', channel: 'whatsapp' });
                      window.open(buildWhatsAppLink(cust.phone ?? '', msg), '_blank', 'noopener,noreferrer');
                    }}
                  >
                    <MessageCircle className="w-3.5 h-3.5 text-sage" /> Polite Note
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      {/* Customer Append-Only Statement + Reversal */}
      <Card className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-bold text-ink">{tr.money.customerStatement}</h2>
          <select
            className="min-h-[44px] px-3 rounded-xl border border-hairline bg-parchment text-sm max-w-[260px]"
            value={selectedCustomerId}
            onChange={(e) => setSelectedCustomerId(e.target.value)}
          >
            <option value="">Select customer...</option>
            {state.customers.filter((c) => !c.deletedAt).map((c) => (
              <option key={c.id} value={c.id}>{c.nameEn} / {c.nameTa}</option>
            ))}
          </select>
        </div>

        {customerStatement && (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-sm bg-parchment p-3 rounded-xl border border-hairline tabular-nums">
              <span>Running Balance: <strong className="text-zari">{formatPaise(customerStatement.totalBalancePaise)}</strong></span>
              <Badge color={customerStatement.reconciles ? '#2F6F4E' : '#B91C1C'}>
                {customerStatement.reconciles ? 'Reconciled' : 'Check Needed'}
              </Badge>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs tabular-nums">
                <thead>
                  <tr className="border-b border-hairline text-left text-muted">
                    <th className="py-2 pr-2">Date</th>
                    <th className="py-2 pr-2">Type</th>
                    <th className="py-2 pr-2">Note</th>
                    <th className="py-2 pr-2 text-right">Delta</th>
                    <th className="py-2 pr-2 text-right">Balance</th>
                    <th className="py-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {customerStatement.lines.map((line) => (
                    <tr key={line.entry.id} className={`border-b border-hairline/60 ${line.reversed ? 'opacity-55 line-through' : ''}`}>
                      <td className="py-2 pr-2 whitespace-nowrap">{formatDateTime(line.entry.createdAt)}</td>
                      <td className="py-2 pr-2 uppercase font-semibold">{line.entry.type}</td>
                      <td className="py-2 pr-2">{line.entry.note}</td>
                      <td className="py-2 pr-2 text-right font-semibold">{line.signedDeltaPaise > 0 ? `+${formatPaise(line.signedDeltaPaise)}` : formatPaise(line.signedDeltaPaise)}</td>
                      <td className="py-2 pr-2 text-right font-bold">{formatPaise(line.runningBalancePaise)}</td>
                      <td className="py-2 text-right">
                        {!line.reversed && line.entry.type !== 'reversal' && (
                          <button
                            type="button"
                            onClick={() => setReversalTarget(line.entry.id)}
                            className="inline-flex items-center gap-1 text-red-700 font-semibold"
                          >
                            <RotateCcw className="w-3 h-3" /> Reverse
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Card>

      {/* UPI QR Modal */}
      <Modal open={Boolean(upiOrderId)} onClose={() => setUpiOrderId(null)} title={tr.money.UPIQrTitle}>
        <div className="text-center space-y-3">
          {upiQrUrl ? (
            <img src={upiQrUrl} alt="Shop UPI QR Code" className="mx-auto w-56 h-56 rounded-xl border border-hairline bg-white p-2" />
          ) : (
            <p className="text-sm text-muted">Configure a valid UPI ID in Settings to generate QR.</p>
          )}
          <div className="text-sm font-semibold text-ink">{state.settings.upiVpa}</div>
          <p className="text-xs text-muted">{tr.money.iReceived}</p>
          <Button
            variant="sage"
            className="w-full"
            onClick={() => {
              const ord = state.orders.find((o) => o.id === upiOrderId);
              if (!ord) return;
              const bal = getOrderBalanceSummary(ord.id, state.ledger).balanceDuePaise;
              if (bal > 0) {
                recordLedgerEntry({
                  orderId: ord.id,
                  customerId: ord.customerId,
                  type: 'balance',
                  amountPaise: bal,
                  paymentMode: 'upi',
                  note: `Confirmed received via UPI (${ord.orderNumber})`,
                });
              }
              setUpiOrderId(null);
            }}
          >
            Received — Record in Ledger
          </Button>
        </div>
      </Modal>

      {/* Reversal Reason Modal */}
      <Modal open={Boolean(reversalTarget)} onClose={() => setReversalTarget(null)} title={tr.money.reverseEntry}>
        <p className="text-xs text-muted">Original entry stays visible forever; a reversing entry cancels its effect.</p>
        <Field label="Reason for reversal">
          <input className={inputClass} value={reversalReason} onChange={(e) => setReversalReason(e.target.value)} placeholder="e.g. Entered wrong payment mode / duplicate tap" />
        </Field>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setReversalTarget(null)}>Cancel</Button>
          <Button
            variant="danger"
            onClick={() => {
              if (!reversalTarget || !reversalReason.trim()) return;
              reverseLedgerEntry(reversalTarget, reversalReason.trim());
              setReversalReason('');
              setReversalTarget(null);
            }}
          >
            Add Reversing Entry
          </Button>
        </div>
      </Modal>
    </div>
  );
}
