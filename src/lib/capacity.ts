/**
 * Shop capacity model, workload calendar calculation, festival peak warnings,
 * smart delivery date suggestion, and trial slot conflict avoidance.
 */
import type {
  FestivalPeriod,
  GarmentTemplate,
  Order,
  StageConfig,
  TrialAppointment,
} from '../types/domain';
import { addDaysYmd } from './utils';

export interface DayWorkload {
  date: string;
  committedPieces: number;
  capacity: number;
  freeCapacity: number;
  overloaded: boolean;
  overloadAmount: number;
  orderIds: string[];
  byGarment: Record<string, { committed: number; capacity: number; overloaded: boolean }>;
  festival?: FestivalPeriod;
}

export function getActiveFestivalForDate(
  dateYmd: string,
  festivals: FestivalPeriod[]
): FestivalPeriod | undefined {
  return festivals.find(
    (f) => f.active && dateYmd >= f.startDate && dateYmd <= f.endDate
  );
}

export function getEffectiveDailyCapacity(
  dateYmd: string,
  defaultDailyCapacity: number,
  festivals: FestivalPeriod[]
): number {
  const fest = getActiveFestivalForDate(dateYmd, festivals);
  if (fest?.dailyCapacityOverride && fest.dailyCapacityOverride > 0) {
    return fest.dailyCapacityOverride;
  }
  return Math.max(1, defaultDailyCapacity);
}

export function isOrderActiveForWorkload(order: Order, stages: StageConfig[]): boolean {
  if (order.deletedAt) return false;
  const stage = stages.find((s) => s.id === order.stageId);
  return !stage?.isDelivery;
}

export function computeDayWorkload(params: {
  dateYmd: string;
  orders: Order[];
  stages: StageConfig[];
  garmentTemplates: GarmentTemplate[];
  defaultDailyCapacity: number;
  festivals: FestivalPeriod[];
}): DayWorkload {
  const { dateYmd, orders, stages, garmentTemplates, defaultDailyCapacity, festivals } = params;
  const templateMap = new Map(garmentTemplates.map((t) => [t.id, t]));
  const matching = orders.filter(
    (o) => !o.deletedAt && o.deliveryDate === dateYmd && isOrderActiveForWorkload(o, stages)
  );
  const byGarment: Record<string, { committed: number; capacity: number; overloaded: boolean }> = {};
  let committedPieces = 0;

  for (const order of matching) {
    for (const g of order.garments) {
      committedPieces += g.quantity;
      const tpl = templateMap.get(g.garmentTemplateId);
      const cap = tpl?.dailyCapacity ?? defaultDailyCapacity;
      if (!byGarment[g.garmentTemplateId]) {
        byGarment[g.garmentTemplateId] = { committed: 0, capacity: cap, overloaded: false };
      }
      byGarment[g.garmentTemplateId].committed += g.quantity;
      byGarment[g.garmentTemplateId].overloaded = byGarment[g.garmentTemplateId].committed > cap;
    }
  }

  const capacity = getEffectiveDailyCapacity(dateYmd, defaultDailyCapacity, festivals);
  const freeCapacity = Math.max(0, capacity - committedPieces);
  const overloadAmount = Math.max(0, committedPieces - capacity);

  return {
    date: dateYmd,
    committedPieces,
    capacity,
    freeCapacity,
    overloaded: committedPieces > capacity,
    overloadAmount,
    orderIds: matching.map((o) => o.id),
    byGarment,
    festival: getActiveFestivalForDate(dateYmd, festivals),
  };
}

export function computeWorkloadRange(params: {
  startYmd: string;
  days: number;
  orders: Order[];
  stages: StageConfig[];
  garmentTemplates: GarmentTemplate[];
  defaultDailyCapacity: number;
  festivals: FestivalPeriod[];
}): DayWorkload[] {
  const list: DayWorkload[] = [];
  for (let i = 0; i < params.days; i++) {
    list.push(
      computeDayWorkload({
        dateYmd: addDaysYmd(params.startYmd, i),
        orders: params.orders,
        stages: params.stages,
        garmentTemplates: params.garmentTemplates,
        defaultDailyCapacity: params.defaultDailyCapacity,
        festivals: params.festivals,
      })
    );
  }
  return list;
}

/**
 * Find the earliest delivery date starting from `startYmd + minLeadDays`
 * that can fit `piecesNeeded` without exceeding overall daily capacity.
 */
export function suggestDeliveryDate(params: {
  startYmd: string;
  piecesNeeded: number;
  minLeadDays: number;
  orders: Order[];
  stages: StageConfig[];
  garmentTemplates: GarmentTemplate[];
  defaultDailyCapacity: number;
  festivals: FestivalPeriod[];
  maxLookaheadDays?: number;
}): { suggestedDate: string; freeCapacityOnDate: number; hitFestivalCutoff?: FestivalPeriod } {
  const maxDays = params.maxLookaheadDays ?? 45;
  const needed = Math.max(1, params.piecesNeeded);
  const earliest = addDaysYmd(params.startYmd, Math.max(1, params.minLeadDays));
  const hitFestivalCutoff = params.festivals.find(
    (f) => f.active && params.startYmd > f.cutoffDate && earliest <= f.endDate
  );

  for (let offset = 0; offset < maxDays; offset++) {
    const candidate = addDaysYmd(earliest, offset);
    const wl = computeDayWorkload({
      dateYmd: candidate,
      orders: params.orders,
      stages: params.stages,
      garmentTemplates: params.garmentTemplates,
      defaultDailyCapacity: params.defaultDailyCapacity,
      festivals: params.festivals,
    });
    if (wl.committedPieces + needed <= wl.capacity) {
      return {
        suggestedDate: candidate,
        freeCapacityOnDate: wl.capacity - wl.committedPieces,
        hitFestivalCutoff,
      };
    }
  }

  return {
    suggestedDate: addDaysYmd(earliest, maxDays),
    freeCapacityOnDate: 0,
    hitFestivalCutoff,
  };
}

export function findAtRiskFestivalOrders(params: {
  festival: FestivalPeriod;
  orders: Order[];
  stages: StageConfig[];
  garmentTemplates: GarmentTemplate[];
  defaultDailyCapacity: number;
}): {
  overloadedDays: DayWorkload[];
  atRiskOrders: Order[];
} {
  const { festival, orders, stages, garmentTemplates, defaultDailyCapacity } = params;
  const overloadedDays: DayWorkload[] = [];
  const riskIds = new Set<string>();

  let cur = festival.startDate;
  let guard = 0;
  while (cur <= festival.endDate && guard < 120) {
    const wl = computeDayWorkload({
      dateYmd: cur,
      orders,
      stages,
      garmentTemplates,
      defaultDailyCapacity,
      festivals: [festival],
    });
    if (wl.overloaded) {
      overloadedDays.push(wl);
      for (const oid of wl.orderIds) riskIds.add(oid);
    }
    cur = addDaysYmd(cur, 1);
    guard++;
  }

  const atRiskOrders = orders
    .filter((o) => riskIds.has(o.id) && !o.deletedAt)
    .sort((a, b) => a.deliveryDate.localeCompare(b.deliveryDate));

  return { overloadedDays, atRiskOrders };
}

export function hasTrialSlotConflict(
  existing: TrialAppointment[],
  candidate: { date: string; slot: string; durationMinutes: number; ignoreId?: string }
): boolean {
  const toMinutes = (hhmm: string) => {
    const [h, m] = hhmm.split(':').map(Number);
    return h * 60 + m;
  };
  const cStart = toMinutes(candidate.slot);
  const cEnd = cStart + (candidate.durationMinutes || 30);

  return existing.some((t) => {
    if (t.status === 'cancelled' || t.id === candidate.ignoreId || t.date !== candidate.date) {
      return false;
    }
    const tStart = toMinutes(t.slot);
    const tEnd = tStart + (t.durationMinutes || 30);
    return cStart < tEnd && cEnd > tStart;
  });
}
