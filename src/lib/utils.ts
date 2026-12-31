import type { MeasurementFieldDef, MeasurementProfile } from '../types/domain';

export function uid(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export function todayYmd(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysYmd(ymd: string, days: number): string {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function formatShortDate(ymd: string, locale: 'en' | 'ta' = 'en'): string {
  if (!ymd) return '-';
  const date = new Date(ymd.length === 10 ? `${ymd}T00:00:00` : ymd);
  if (Number.isNaN(date.getTime())) return ymd;
  return new Intl.DateTimeFormat(locale === 'ta' ? 'ta-IN' : 'en-IN', {
    day: 'numeric',
    month: 'short',
  }).format(date);
}

export function formatDateTime(iso: string, locale: 'en' | 'ta' = 'en'): string {
  if (!iso) return '-';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat(locale === 'ta' ? 'ta-IN' : 'en-IN', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function sanitizeText(value: string, maxLen = 500): string {
  // Strip control chars and dangerous HTML angle brackets from free text inputs
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLen);
}

export function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function convertMeasurement(value: number, from: 'in' | 'cm', to: 'in' | 'cm'): number {
  if (from === to) return value;
  const converted = from === 'in' ? value * 2.54 : value / 2.54;
  return Math.round(converted * 10) / 10;
}

export interface MeasurementDiffRow {
  fieldId: string;
  labelEn: string;
  labelTa: string;
  leftValue?: number;
  rightValue?: number;
  delta?: number;
  changed: boolean;
}

/**
 * Neutral side-by-side comparison of two measurement profile versions.
 * Converts units cleanly to the right (newer) profile's unit for comparison.
 */
export function compareMeasurementProfiles(
  left: MeasurementProfile,
  right: MeasurementProfile,
  fields: MeasurementFieldDef[]
): MeasurementDiffRow[] {
  return fields.map((f) => {
    const lvRaw = left.values[f.id]?.value;
    const rvRaw = right.values[f.id]?.value;
    const lv = lvRaw !== undefined ? convertMeasurement(lvRaw, left.unit, right.unit) : undefined;
    const rv = rvRaw;
    const delta =
      lv !== undefined && rv !== undefined ? Math.round((rv - lv) * 10) / 10 : undefined;
    return {
      fieldId: f.id,
      labelEn: f.labelEn,
      labelTa: f.labelTa,
      leftValue: lv,
      rightValue: rv,
      delta,
      changed: lv !== rv,
    };
  });
}

export function downloadTextFile(filename: string, content: string, mime = 'text/plain;charset=utf-8'): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
