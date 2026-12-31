import { useState } from 'react';
import { Printer } from 'lucide-react';
import { useApp } from '../state/AppContext';
import { calculateOrderGrossPaise, formatPaise, getOrderBalanceSummary } from '../modules/ledger';
import { formatShortDate } from '../lib/utils';
import type { Customer, MeasurementProfile, Order } from '../types/domain';
import { Button, Modal } from './ui';

export type PrintDocMode = 'slip' | 'tag' | 'bill' | 'measurement';

export function PrintModal({
  open,
  onClose,
  mode,
  order,
  customer,
  measurement,
}: {
  open: boolean;
  onClose: () => void;
  mode: PrintDocMode;
  order?: Order;
  customer?: Customer;
  measurement?: MeasurementProfile;
}) {
  const { state } = useApp();
  const [paper, setPaper] = useState<'a5' | 'thermal80' | 'thermal58'>(mode === 'tag' ? 'thermal58' : 'thermal80');
  const [printLang, setPrintLang] = useState<'both' | 'ta' | 'en'>('both');

  if (!open) return null;

  const cust = customer ?? state.customers.find((c) => c.id === (order?.customerId ?? measurement?.customerId));
  const summary = order ? getOrderBalanceSummary(order.id, state.ledger) : null;
  const grossPaise = order ? calculateOrderGrossPaise(order) : 0;
  const gstAmountPaise =
    state.settings.gstEnabled && state.settings.gstRatePercent > 0
      ? Math.round((grossPaise * state.settings.gstRatePercent) / 100)
      : 0;
  const tplMap = new Map(state.garmentTemplates.map((g) => [g.id, g]));
  const paperClass =
    paper === 'thermal58' ? 'print-thermal-58 max-w-[240px]' : paper === 'thermal80' ? 'print-thermal-80 max-w-[330px]' : 'max-w-[540px]';

  return (
    <Modal
      open={open}
      onClose={onClose}
      wide
      title={
        mode === 'slip'
          ? 'Order Slip / ஆர்டர் ரசீது'
          : mode === 'tag'
            ? 'Garment Bag Tag / டேக்'
            : mode === 'bill'
              ? 'Simple Bill / எளிய பில்'
              : 'Measurement Card / அளவு அட்டை'
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-2 no-print">
        <div className="flex gap-1.5 flex-wrap">
          {(['a5', 'thermal80', 'thermal58'] as const).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setPaper(p)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold border min-h-[38px] ${
                paper === p ? 'bg-zari text-white border-zari' : 'bg-card border-hairline text-ink'
              }`}
            >
              {p === 'a5' ? 'A4 / A5 PDF' : p === 'thermal80' ? 'Thermal 80mm' : 'Thermal 58mm'}
            </button>
          ))}
        </div>
        <div className="flex gap-1.5">
          {(['both', 'ta', 'en'] as const).map((l) => (
            <button
              key={l}
              type="button"
              onClick={() => setPrintLang(l)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold border min-h-[38px] ${
                printLang === l ? 'bg-ink text-white border-ink' : 'bg-card border-hairline text-ink'
              }`}
            >
              {l === 'both' ? 'தமிழ் + EN' : l === 'ta' ? 'தமிழ்' : 'EN'}
            </button>
          ))}
        </div>
      </div>

      {/* Printable Preview Sheet (uses HarfBuzz browser shaping with bundled Noto Sans Tamil) */}
      <div
        className={`print-sheet mx-auto bg-white text-ink border border-hairline rounded-xl p-5 shadow-soft font-tamil ${paperClass}`}
      >
        <div className="text-center border-b border-dashed border-ink/30 pb-3 mb-3">
          {(printLang === 'both' || printLang === 'ta') && (
            <div className="text-lg font-bold">{state.settings.shopNameTa}</div>
          )}
          {(printLang === 'both' || printLang === 'en') && (
            <div className="text-base font-bold">{state.settings.shopNameEn}</div>
          )}
          <div className="text-xs text-muted mt-0.5">
            {printLang === 'ta' ? state.settings.addressTa : state.settings.addressEn}
          </div>
          <div className="text-xs text-muted">Ph: {state.settings.phone}</div>
          {state.settings.gstEnabled && state.settings.gstNumber && mode === 'bill' && (
            <div className="text-xs font-semibold mt-1">GSTIN: {state.settings.gstNumber}</div>
          )}
        </div>

        {mode === 'tag' && order && (
          <div className="text-center space-y-2 py-2">
            <div className="text-3xl font-extrabold tracking-wider tabular-nums border-2 border-ink rounded-lg py-2">
              {order.tagNumber}
            </div>
            <div className="text-sm font-bold">{order.orderNumber}</div>
            <div className="text-base font-bold">{cust?.nameTa}</div>
            <div className="text-sm">{cust?.nameEn}</div>
            <div className="border-t border-dashed border-ink/30 pt-2 text-xs">
              <div>Due / டெலிவரி: <strong>{formatShortDate(order.deliveryDate)}</strong></div>
              <div>Items / எண்ணிக்கை: <strong>{order.custodyItems.length}</strong></div>
            </div>
          </div>
        )}

        {(mode === 'slip' || mode === 'bill') && order && summary && (
          <div className="space-y-2.5 text-sm">
            <div className="flex justify-between gap-2">
              <div>
                <div className="font-bold">{order.orderNumber}</div>
                <div className="text-xs text-muted">Tag / டேக்: {order.tagNumber}</div>
              </div>
              <div className="text-right text-xs">
                <div>Due: <strong>{formatShortDate(order.deliveryDate)}</strong></div>
                {order.trialDate && <div>Trial: {formatShortDate(order.trialDate)}</div>}
              </div>
            </div>

            <div className="border-t border-b border-dashed border-ink/25 py-2">
              <div className="font-semibold">
                {printLang === 'ta' ? cust?.nameTa : printLang === 'en' ? cust?.nameEn : `${cust?.nameEn} / ${cust?.nameTa}`}
              </div>
              {cust?.phone && <div className="text-xs text-muted">{cust.phone}</div>}
            </div>

            <div className="space-y-1.5">
              {order.garments.map((g) => {
                const tpl = tplMap.get(g.garmentTemplateId);
                return (
                  <div key={g.id} className="flex justify-between gap-2 text-xs">
                    <div>
                      <div className="font-semibold">
                        {g.quantity}× {tpl ? (printLang === 'ta' ? tpl.nameTa : tpl.nameEn) : g.garmentTemplateId}
                      </div>
                      {(g.neckline || g.sleeve) && (
                        <div className="text-muted">{[g.neckline, g.sleeve].filter(Boolean).join(' · ')}</div>
                      )}
                      {g.extraChargeNote && <div className="text-muted">+ {g.extraChargeNote}</div>}
                    </div>
                    <div className="font-semibold tabular-nums">
                      {formatPaise(g.unitPricePaise * g.quantity + g.extraChargesPaise)}
                    </div>
                  </div>
                );
              })}
            </div>

            {order.custodyItems.length > 0 && (
              <div className="border-t border-dashed border-ink/25 pt-2 text-xs">
                <div className="font-semibold mb-1">
                  {printLang === 'ta' ? 'பெற்ற பொருட்கள்:' : 'Items Received / பெற்றவை:'}
                </div>
                {order.custodyItems.map((it) => (
                  <div key={it.id} className="flex justify-between">
                    <span>• {it.description} ({it.quantity} {it.unitLabel})</span>
                    <span className="tabular-nums">{it.tagNumber}</span>
                  </div>
                ))}
              </div>
            )}

            <div className="border-t border-ink/30 pt-2 space-y-1 text-xs tabular-nums">
              {order.discountPaise > 0 && (
                <div className="flex justify-between">
                  <span>Discount / தள்ளுபடி</span>
                  <span>-{formatPaise(order.discountPaise)}</span>
                </div>
              )}
              <div className="flex justify-between font-bold text-sm">
                <span>Subtotal / மொத்தம்</span>
                <span>{formatPaise(grossPaise)}</span>
              </div>
              {mode === 'bill' && state.settings.gstEnabled && (
                <div className="flex justify-between">
                  <span>GST ({state.settings.gstRatePercent}% entered by shop)</span>
                  <span>{formatPaise(gstAmountPaise)}</span>
                </div>
              )}
              <div className="flex justify-between text-sage">
                <span>Paid / செலுத்தியது</span>
                <span>{formatPaise(summary.paidPaise)}</span>
              </div>
              <div className="flex justify-between font-bold text-sm border-t border-dashed border-ink/25 pt-1">
                <span>Balance / நிலுவை</span>
                <span>{formatPaise(summary.balanceDuePaise + (mode === 'bill' ? gstAmountPaise : 0))}</span>
              </div>
            </div>

            {mode === 'bill' && (
              <p className="text-[10px] text-muted border-t border-dashed border-ink/20 pt-2 leading-relaxed">
                Note: Simple bill format only — GST applicability and registration are the shop&apos;s responsibility. Confirm with a Chartered Accountant.
              </p>
            )}
          </div>
        )}

        {mode === 'measurement' && measurement && (
          <div className="space-y-2 text-sm">
            <div className="font-semibold text-center">
              {cust?.nameEn} / {cust?.nameTa}
            </div>
            <div className="text-xs text-center text-muted">
              v{measurement.version} · {formatShortDate(measurement.takenAt)} · {measurement.takenBy} · Unit: {measurement.unit}
            </div>
            <table className="w-full text-xs border-collapse mt-2">
              <tbody>
                {(tplMap.get(measurement.garmentTemplateId)?.fields ?? []).map((f) => (
                  <tr key={f.id} className="border-b border-dashed border-ink/20">
                    <td className="py-1.5 font-medium">{f.labelEn} / {f.labelTa}</td>
                    <td className="py-1.5 text-right font-bold tabular-nums">
                      {measurement.values[f.id]?.value ?? '-'} {measurement.unit}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="text-center text-[11px] text-muted mt-4 pt-2 border-t border-dashed border-ink/20">
          Thank you / நன்றி — Keep this slip for pickup
        </div>
      </div>

      <div className="flex justify-end gap-2 no-print">
        <Button variant="secondary" onClick={onClose}>Close</Button>
        <Button onClick={() => window.print()}>
          <Printer className="w-4 h-4" />
          Print / Save PDF
        </Button>
      </div>
    </Modal>
  );
}
