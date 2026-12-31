import { useMemo, useState } from 'react';
import { AlertTriangle, Calendar, Download, MessageCircle, Plus, Sparkles } from 'lucide-react';
import { useApp } from '../state/AppContext';
import { computeWorkloadRange, findAtRiskFestivalOrders, hasTrialSlotConflict } from '../lib/capacity';
import { generateIcsFeed } from '../lib/ical';
import { buildWhatsAppLink, renderTemplate } from '../modules/reminders';
import { downloadTextFile, formatShortDate, todayYmd, uid } from '../lib/utils';
import { Badge, Button, Card, Field, Modal, inputClass } from './ui';

export function WorkloadView({ onSelectOrder }: { onSelectOrder: (orderId: string) => void }) {
  const { state, upsertTrial, upsertFestival, logMessageSent, showToast } = useApp();
  const today = todayYmd();
  const [days, setDays] = useState(14);
  const [showTrialModal, setShowTrialModal] = useState(false);
  const [trialOrderId, setTrialOrderId] = useState(state.orders[0]?.id ?? '');
  const [trialDate, setTrialDate] = useState(today);
  const [trialSlot, setTrialSlot] = useState('16:00');
  const [trialNotes, setTrialNotes] = useState('');

  const workload = useMemo(
    () =>
      computeWorkloadRange({
        startYmd: today,
        days,
        orders: state.orders,
        stages: state.stages,
        garmentTemplates: state.garmentTemplates,
        defaultDailyCapacity: state.settings.defaultDailyCapacity,
        festivals: state.festivals,
      }),
    [today, days, state.orders, state.stages, state.garmentTemplates, state.settings.defaultDailyCapacity, state.festivals]
  );

  const activeFestival = state.festivals.find((f) => f.active);
  const festivalRisk = useMemo(() => {
    if (!activeFestival) return null;
    return findAtRiskFestivalOrders({
      festival: activeFestival,
      orders: state.orders,
      stages: state.stages,
      garmentTemplates: state.garmentTemplates,
      defaultDailyCapacity: state.settings.defaultDailyCapacity,
    });
  }, [activeFestival, state.orders, state.stages, state.garmentTemplates, state.settings.defaultDailyCapacity]);

  const customerMap = useMemo(() => new Map(state.customers.map((c) => [c.id, c])), [state.customers]);

  const handleExportIcs = () => {
    const ics = generateIcsFeed({
      shopName: state.settings.shopNameEn,
      trials: state.trials,
      orders: state.orders,
      customers: state.customers,
    });
    downloadTextFile('thaiyal-schedule.ics', ics, 'text/calendar;charset=utf-8');
    showToast('iCalendar (.ics) feed exported');
  };

  const handleAddTrial = () => {
    const ord = state.orders.find((o) => o.id === trialOrderId);
    if (!ord) return;
    if (hasTrialSlotConflict(state.trials, { date: trialDate, slot: trialSlot, durationMinutes: 30 })) {
      showToast('That trial slot overlaps an existing appointment — pick another time.');
      return;
    }
    upsertTrial({
      id: uid('tr'),
      orderId: ord.id,
      customerId: ord.customerId,
      date: trialDate,
      slot: trialSlot,
      durationMinutes: 30,
      notes: trialNotes.trim() || undefined,
      status: 'scheduled',
      createdAt: new Date().toISOString(),
    });
    setShowTrialModal(false);
    setTrialNotes('');
    showToast('Trial slot scheduled');
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-ink">Workload &amp; Calendar</h1>
          <p className="text-xs text-muted">Daily capacity: {state.settings.defaultDailyCapacity} pieces/day (editable in Settings)</p>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={handleExportIcs}>
            <Download className="w-4 h-4" /> .ics Feed
          </Button>
          <Button onClick={() => setShowTrialModal(true)}>
            <Plus className="w-4 h-4" /> Trial Slot
          </Button>
        </div>
      </div>

      {/* Festival Peak Mode Card */}
      {activeFestival && festivalRisk && (
        <Card className="bg-gold-soft/55 border-gold/40 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-2 font-bold text-ink">
                <Sparkles className="w-4 h-4 text-gold" />
                {state.locale === 'ta' ? activeFestival.nameTa : activeFestival.nameEn}
              </div>
              <div className="text-xs text-muted mt-0.5">
                {formatShortDate(activeFestival.startDate)} – {formatShortDate(activeFestival.endDate)} · Cut-off: <strong>{formatShortDate(activeFestival.cutoffDate)}</strong> · Cap override: {activeFestival.dailyCapacityOverride ?? state.settings.defaultDailyCapacity}/day
              </div>
            </div>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => upsertFestival({ ...activeFestival, active: !activeFestival.active })}
            >
              Turn Off Peak Mode
            </Button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {festivalRisk.atRiskOrders.slice(0, 6).map((ord) => {
              const cust = customerMap.get(ord.customerId);
              return (
                <div key={ord.id} className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-card border border-hairline text-xs">
                  <button type="button" onClick={() => onSelectOrder(ord.id)} className="text-left min-w-0">
                    <div className="font-semibold text-ink truncate">{ord.orderNumber} · {cust?.nameEn}</div>
                    <div className="text-muted">Due {formatShortDate(ord.deliveryDate)}</div>
                  </button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      const tpl = state.messageTemplates.find((m) => m.key === 'delay_notice');
                      if (!cust || !tpl || cust.optedOutMessages) return;
                      const msg = renderTemplate(tpl, cust.preferredLanguage, {
                        customerName: cust.preferredLanguage === 'ta' ? cust.nameTa : cust.nameEn,
                        shopName: state.settings.shopNameEn,
                        orderNumber: ord.orderNumber,
                        newDate: formatShortDate(activeFestival.endDate),
                        reason: 'festival peak rush',
                      });
                      logMessageSent({ customerId: cust.id, orderId: ord.id, templateKey: 'delay_notice', channel: 'whatsapp' });
                      window.open(buildWhatsAppLink(cust.phone ?? '', msg), '_blank', 'noopener,noreferrer');
                    }}
                  >
                    <MessageCircle className="w-3.5 h-3.5 text-sage" /> Early Note
                  </Button>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      {/* Workload Grid */}
      <div className="flex items-center justify-between">
        <h2 className="font-bold text-ink flex items-center gap-2"><Calendar className="w-4 h-4 text-zari" /> Next {days} Days</h2>
        <div className="flex gap-1.5">
          {[7, 14, 21].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setDays(d)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold border ${days === d ? 'bg-zari text-white border-zari' : 'bg-card border-hairline'}`}
            >
              {d}d
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
        {workload.map((day) => {
          const pct = Math.min(100, Math.round((day.committedPieces / Math.max(1, day.capacity)) * 100));
          return (
            <Card key={day.date} className={`space-y-2 ${day.overloaded ? 'border-red-300 bg-red-50/40' : day.festival ? 'border-gold/40' : ''}`}>
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-sm text-ink">{formatShortDate(day.date, state.locale)}</span>
                {day.overloaded ? (
                  <Badge color="#B91C1C"><AlertTriangle className="w-3 h-3" /> +{day.overloadAmount} over</Badge>
                ) : (
                  <Badge color="#2F6F4E">{day.freeCapacity} free</Badge>
                )}
              </div>
              <div className="w-full h-2.5 bg-hairline rounded-full overflow-hidden">
                <div
                  className="h-full rounded-full transition-all"
                  style={{ width: `${pct}%`, backgroundColor: day.overloaded ? '#B91C1C' : pct > 80 ? '#B47B2B' : '#2F6F4E' }}
                />
              </div>
              <div className="flex justify-between text-xs text-muted tabular-nums">
                <span>{day.committedPieces} / {day.capacity} pcs</span>
                <span>{day.orderIds.length} orders</span>
              </div>
              {day.festival && <div className="text-[11px] font-semibold text-gold">{day.festival.nameEn}</div>}
            </Card>
          );
        })}
      </div>

      {/* Upcoming Trials */}
      <Card className="space-y-2.5">
        <h2 className="font-bold text-ink">Scheduled Trial Slots ({state.trials.filter((x) => x.status === 'scheduled').length})</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
          {state.trials
            .filter((x) => x.status === 'scheduled')
            .sort((a, b) => a.date.localeCompare(b.date) || a.slot.localeCompare(b.slot))
            .slice(0, 12)
            .map((trItem) => {
              const cust = customerMap.get(trItem.customerId);
              const ord = state.orders.find((o) => o.id === trItem.orderId);
              return (
                <div key={trItem.id} className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-parchment border border-hairline text-sm">
                  <button type="button" onClick={() => ord && onSelectOrder(ord.id)} className="text-left">
                    <div className="font-semibold text-ink tabular-nums">{formatShortDate(trItem.date)} · {trItem.slot}</div>
                    <div className="text-xs text-muted">{ord?.orderNumber} — {cust?.nameEn}</div>
                  </button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => upsertTrial({ ...trItem, status: 'completed' })}
                  >
                    Done
                  </Button>
                </div>
              );
            })}
        </div>
      </Card>

      <Modal open={showTrialModal} onClose={() => setShowTrialModal(false)} title="Schedule Trial Appointment">
        <Field label="Order">
          <select className={inputClass} value={trialOrderId} onChange={(e) => setTrialOrderId(e.target.value)}>
            {state.orders.filter((o) => !o.deletedAt && o.stageId !== 'delivered').slice(0, 50).map((o) => (
              <option key={o.id} value={o.id}>{o.orderNumber} — {customerMap.get(o.customerId)?.nameEn}</option>
            ))}
          </select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Date"><input type="date" className={inputClass} value={trialDate} onChange={(e) => setTrialDate(e.target.value)} /></Field>
          <Field label="Slot"><input type="time" className={inputClass} value={trialSlot} onChange={(e) => setTrialSlot(e.target.value)} /></Field>
        </div>
        <Field label="Notes"><input className={inputClass} value={trialNotes} onChange={(e) => setTrialNotes(e.target.value)} placeholder="Check shoulder & neck fit" /></Field>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setShowTrialModal(false)}>Cancel</Button>
          <Button onClick={handleAddTrial}>Save Slot</Button>
        </div>
      </Modal>
    </div>
  );
}
