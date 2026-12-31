import { useMemo } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Clock,
  Package,
  Plus,
  Scissors,
  Sparkles,
  Users,
  Wallet,
} from 'lucide-react';
import { useApp } from '../state/AppContext';
import { t } from '../i18n/translations';
import { computeOutstandingTotalPaise, formatPaise, getOrderBalanceSummary } from '../modules/ledger';
import { findAtRiskFestivalOrders } from '../lib/capacity';
import { formatShortDate, todayYmd } from '../lib/utils';
import { Badge, Button, Card } from './ui';

export function TodayView({
  onOpenNewOrder,
  onOpenNewCustomer,
  onSelectOrder,
  onNavigate,
}: {
  onOpenNewOrder: () => void;
  onOpenNewCustomer: () => void;
  onSelectOrder: (orderId: string) => void;
  onNavigate: (tab: string) => void;
}) {
  const { state, advanceOrderStage } = useApp();
  const tr = t(state.locale);
  const today = todayYmd();

  const activeOrders = useMemo(
    () => state.orders.filter((o) => !o.deletedAt),
    [state.orders]
  );
  const customerMap = useMemo(
    () => new Map(state.customers.map((c) => [c.id, c])),
    [state.customers]
  );
  const stageMap = useMemo(
    () => new Map(state.stages.map((s) => [s.id, s])),
    [state.stages]
  );

  const deliveredStageIds = useMemo(
    () => new Set(state.stages.filter((s) => s.isDelivery).map((s) => s.id)),
    [state.stages]
  );

  const dueToday = activeOrders.filter(
    (o) => o.deliveryDate === today && !deliveredStageIds.has(o.stageId)
  );
  const overdue = activeOrders.filter(
    (o) => o.deliveryDate < today && !deliveredStageIds.has(o.stageId)
  );
  const trialsToday = state.trials.filter(
    (trItem) => trItem.date === today && trItem.status === 'scheduled'
  );
  const waitingCloth = activeOrders.filter((o) => o.waitingForCloth && !deliveredStageIds.has(o.stageId));
  const readyUncollected = activeOrders.filter((o) => o.stageId === 'ready');
  const outstandingTotal = useMemo(() => computeOutstandingTotalPaise(state.ledger), [state.ledger]);

  const activeFestival = state.festivals.find((f) => f.active);
  const festivalRisk = useMemo(() => {
    if (!activeFestival) return null;
    return findAtRiskFestivalOrders({
      festival: activeFestival,
      orders: activeOrders,
      stages: state.stages,
      garmentTemplates: state.garmentTemplates,
      defaultDailyCapacity: state.settings.defaultDailyCapacity,
    });
  }, [activeFestival, activeOrders, state.stages, state.garmentTemplates, state.settings.defaultDailyCapacity]);

  const stageCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const s of state.stages) map[s.id] = 0;
    for (const o of activeOrders) map[o.stageId] = (map[o.stageId] ?? 0) + 1;
    return map;
  }, [state.stages, activeOrders]);

  const nextStageOf = (stageId: string) => {
    const ordered = [...state.stages].sort((a, b) => a.order - b.order);
    const idx = ordered.findIndex((s) => s.id === stageId);
    if (idx < 0 || idx >= ordered.length - 1) return undefined;
    const nxt = ordered[idx + 1];
    return nxt.isAlteration ? undefined : nxt;
  };

  return (
    <div className="space-y-5">
      {/* Header + Quick Counter Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-ink">{tr.today.title}</h1>
          <p className="text-sm text-muted">
            {state.locale === 'ta' ? state.settings.shopNameTa : state.settings.shopNameEn} · {formatShortDate(today, state.locale)}
          </p>
        </div>
        <div className="flex gap-2">
          <Button onClick={onOpenNewOrder} className="flex-1 sm:flex-none">
            <Plus className="w-4 h-4" />
            {tr.actions.newOrder}
          </Button>
          <Button variant="secondary" onClick={onOpenNewCustomer} className="flex-1 sm:flex-none">
            <Users className="w-4 h-4" />
            {tr.actions.newCustomer}
          </Button>
        </div>
      </div>

      {/* Festival Peak Alert */}
      {activeFestival && festivalRisk && festivalRisk.overloadedDays.length > 0 && (
        <button
          type="button"
          onClick={() => onNavigate('workload')}
          className="w-full text-left flex items-start gap-3 p-4 rounded-card bg-gold-soft border border-gold/40 hover:border-gold transition"
        >
          <Sparkles className="w-5 h-5 text-gold shrink-0 mt-0.5" />
          <div className="flex-1 min-w-0">
            <div className="font-semibold text-ink text-sm">
              {tr.today.festivalAlert}: {state.locale === 'ta' ? activeFestival.nameTa : activeFestival.nameEn}
            </div>
            <div className="text-xs text-muted mt-0.5">
              {festivalRisk.overloadedDays.length} overloaded day(s) · {festivalRisk.atRiskOrders.length} orders at risk · Cut-off: {formatShortDate(activeFestival.cutoffDate, state.locale)}
            </div>
          </div>
          <span className="text-xs font-semibold text-gold shrink-0">View →</span>
        </button>
      )}

      {/* Key Metric Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="space-y-1">
          <div className="flex items-center gap-2 text-xs text-muted font-medium">
            <Package className="w-4 h-4 text-zari" />
            {tr.today.deliveriesDue}
          </div>
          <div className="text-2xl font-bold tabular-nums text-ink">{dueToday.length}</div>
        </Card>
        <Card className="space-y-1">
          <div className="flex items-center gap-2 text-xs text-muted font-medium">
            <Clock className="w-4 h-4 text-red-700" />
            {tr.today.overdue}
          </div>
          <div className="text-2xl font-bold tabular-nums text-red-700">{overdue.length}</div>
        </Card>
        <Card className="space-y-1">
          <div className="flex items-center gap-2 text-xs text-muted font-medium">
            <CalendarClock className="w-4 h-4 text-blue-700" />
            {tr.today.trialsToday}
          </div>
          <div className="text-2xl font-bold tabular-nums text-ink">{trialsToday.length}</div>
        </Card>
        <Card className="space-y-1">
          <div className="flex items-center gap-2 text-xs text-muted font-medium">
            <Wallet className="w-4 h-4 text-sage" />
            {tr.today.balancesDue}
          </div>
          <div className="text-2xl font-bold tabular-nums text-ink">{formatPaise(outstandingTotal)}</div>
        </Card>
      </div>

      {/* Orders by Stage */}
      <Card>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-base font-bold text-ink">{tr.today.stageBoard}</h2>
          <button
            type="button"
            onClick={() => onNavigate('orders')}
            className="text-xs font-semibold text-zari hover:underline"
          >
            All Orders ({activeOrders.length}) →
          </button>
        </div>
        <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-9 gap-2">
          {state.stages
            .slice()
            .sort((a, b) => a.order - b.order)
            .map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => onNavigate('orders')}
                className="rounded-xl p-2.5 text-center border border-hairline bg-parchment hover:border-zari/40 transition"
              >
                <div className="text-xl font-bold tabular-nums" style={{ color: st.color }}>
                  {stageCounts[st.id] ?? 0}
                </div>
                <div className="text-[11px] font-medium text-ink truncate mt-0.5">
                  {state.locale === 'ta' ? st.nameTa : st.nameEn}
                </div>
              </button>
            ))}
        </div>
      </Card>

      {/* Two-Column Action Queues */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Deliveries & Overdue */}
        <Card className="space-y-3">
          <h2 className="text-base font-bold text-ink flex items-center gap-2">
            <Scissors className="w-4 h-4 text-zari" />
            {tr.today.deliveriesDue} &amp; {tr.today.overdue}
          </h2>
          {[...overdue.slice(0, 4), ...dueToday.slice(0, 6)].length === 0 ? (
            <p className="text-sm text-muted py-3">{tr.today.noItems}</p>
          ) : (
            <div className="space-y-2">
              {[...overdue.slice(0, 4), ...dueToday.slice(0, 6)].map((ord) => {
                const cust = customerMap.get(ord.customerId);
                const stage = stageMap.get(ord.stageId);
                const nxt = nextStageOf(ord.stageId);
                const bal = getOrderBalanceSummary(ord.id, state.ledger).balanceDuePaise;
                const isOverdue = ord.deliveryDate < today;
                return (
                  <div
                    key={ord.id}
                    className="flex items-center justify-between gap-2 p-3 rounded-xl bg-parchment border border-hairline"
                  >
                    <button
                      type="button"
                      onClick={() => onSelectOrder(ord.id)}
                      className="text-left flex-1 min-w-0"
                    >
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-sm text-ink tabular-nums">{ord.orderNumber}</span>
                        <Badge color={stage?.color}>
                          {state.locale === 'ta' ? stage?.nameTa : stage?.nameEn}
                        </Badge>
                        {isOverdue && (
                          <Badge color="#B91C1C">
                            <AlertTriangle className="w-3 h-3" /> {formatShortDate(ord.deliveryDate, state.locale)}
                          </Badge>
                        )}
                      </div>
                      <div className="text-sm text-ink truncate mt-0.5">
                        {state.locale === 'ta' ? cust?.nameTa : cust?.nameEn} · <span className="text-muted text-xs">Tag {ord.tagNumber}</span>
                      </div>
                      {bal > 0 && (
                        <div className="text-xs text-muted tabular-nums">
                          {tr.orders.balance}: {formatPaise(bal)}
                        </div>
                      )}
                    </button>
                    {nxt && (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => advanceOrderStage(ord.id, nxt.id, 'Quick counter update')}
                      >
                        → {state.locale === 'ta' ? nxt.nameTa : nxt.nameEn}
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        {/* Ready, Trials & Waiting for Cloth */}
        <div className="space-y-4">
          <Card className="space-y-2.5">
            <h2 className="text-base font-bold text-ink flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-sage" />
              {tr.today.readyUncollected} ({readyUncollected.length})
            </h2>
            {readyUncollected.slice(0, 4).map((ord) => {
              const cust = customerMap.get(ord.customerId);
              return (
                <button
                  key={ord.id}
                  type="button"
                  onClick={() => onSelectOrder(ord.id)}
                  className="w-full flex items-center justify-between p-2.5 rounded-xl bg-sage-soft/60 border border-sage/25 text-left"
                >
                  <div>
                    <div className="text-sm font-semibold text-ink">
                      {ord.orderNumber} · {state.locale === 'ta' ? cust?.nameTa : cust?.nameEn}
                    </div>
                    <div className="text-xs text-muted">Tag {ord.tagNumber} · Due {formatShortDate(ord.deliveryDate, state.locale)}</div>
                  </div>
                  <span className="text-xs font-semibold text-sage">Open →</span>
                </button>
              );
            })}
            {readyUncollected.length === 0 && (
              <p className="text-sm text-muted">{tr.today.noItems}</p>
            )}
          </Card>

          <Card className="space-y-2.5">
            <h2 className="text-base font-bold text-ink flex items-center gap-2">
              <CalendarClock className="w-4 h-4 text-blue-700" />
              {tr.today.trialsToday} ({trialsToday.length}) &amp; {tr.today.waitingCloth} ({waitingCloth.length})
            </h2>
            {trialsToday.slice(0, 3).map((trItem) => {
              const cust = customerMap.get(trItem.customerId);
              return (
                <button
                  key={trItem.id}
                  type="button"
                  onClick={() => onSelectOrder(trItem.orderId)}
                  className="w-full flex items-center justify-between p-2.5 rounded-xl bg-parchment border border-hairline text-left"
                >
                  <span className="text-sm font-medium text-ink">
                    {trItem.slot} — {state.locale === 'ta' ? cust?.nameTa : cust?.nameEn}
                  </span>
                  <Badge color="#2E6699">Trial</Badge>
                </button>
              );
            })}
            {waitingCloth.slice(0, 2).map((ord) => {
              const cust = customerMap.get(ord.customerId);
              return (
                <button
                  key={ord.id}
                  type="button"
                  onClick={() => onSelectOrder(ord.id)}
                  className="w-full flex items-center justify-between p-2.5 rounded-xl bg-gold-soft/70 border border-gold/25 text-left"
                >
                  <span className="text-sm font-medium text-ink">
                    {ord.orderNumber} — {state.locale === 'ta' ? cust?.nameTa : cust?.nameEn}
                  </span>
                  <Badge color="#B47B2B">Cloth?</Badge>
                </button>
              );
            })}
          </Card>
        </div>
      </div>
    </div>
  );
}
