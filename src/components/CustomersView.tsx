import { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Copy,
  Mic,
  Plus,
  Printer,
  Ruler,
  Search,
  Trash2,
  Users,
} from 'lucide-react';
import { useApp } from '../state/AppContext';
import { t } from '../i18n/translations';
import { matchesTamilSearch } from '../lib/tamil';
import { compareMeasurementProfiles, formatShortDate, sanitizeText, uid } from '../lib/utils';
import type { Customer, CustomerGroup, MeasurementProfile, MeasurementUnit } from '../types/domain';
import { Badge, Button, Card, Field, Modal, inputClass } from './ui';
import { VoiceEntryModal } from './VoiceEntryModal';
import { PrintModal } from './PrintModal';

export function CustomersView({
  openNewTrigger,
  onClearNewTrigger,
  onStartOrderForCustomer,
}: {
  openNewTrigger?: boolean;
  onClearNewTrigger?: () => void;
  onStartOrderForCustomer?: (customerId: string) => void;
}) {
  const { state, upsertCustomer, softDeleteCustomer, addMeasurementProfile } = useApp();
  const tr = t(state.locale);
  const [query, setQuery] = useState('');
  const [groupFilter, setGroupFilter] = useState<'all' | CustomerGroup>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editing, setEditing] = useState<Customer | null>(null);
  const [showNew, setShowNew] = useState(Boolean(openNewTrigger));

  // Measurement creation & comparison state
  const [measModalOpen, setMeasModalOpen] = useState(false);
  const [measTemplateId, setMeasTemplateId] = useState(state.garmentTemplates[0]?.id ?? 'tpl_blouse');
  const [measUnit, setMeasUnit] = useState<MeasurementUnit>(state.settings.defaultUnit);
  const [measValues, setMeasValues] = useState<Record<string, string>>({});
  const [measNote, setMeasNote] = useState('');
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [compareIds, setCompareIds] = useState<[string, string] | null>(null);
  const [printMeas, setPrintMeas] = useState<MeasurementProfile | null>(null);

  const visibleCustomers = useMemo(() => {
    return state.customers
      .filter((c) => !c.deletedAt)
      .filter((c) => (groupFilter === 'all' ? true : c.groups.includes(groupFilter)))
      .filter((c) =>
        matchesTamilSearch(query, [c.nameEn, c.nameTa, c.phone, c.area])
      );
  }, [state.customers, query, groupFilter]);

  const selectedCustomer = state.customers.find((c) => c.id === selectedId && !c.deletedAt) ?? null;

  const customerProfiles = useMemo(() => {
    if (!selectedCustomer) return [];
    return state.measurements
      .filter((m) => m.customerId === selectedCustomer.id)
      .sort((a, b) => b.version - a.version || b.takenAt.localeCompare(a.takenAt));
  }, [state.measurements, selectedCustomer]);

  const familyMembers = useMemo(() => {
    if (!selectedCustomer?.familyGroupId) return [];
    return state.customers.filter(
      (c) =>
        !c.deletedAt &&
        c.id !== selectedCustomer.id &&
        c.familyGroupId === selectedCustomer.familyGroupId
    );
  }, [state.customers, selectedCustomer]);

  const activeTemplate =
    state.garmentTemplates.find((g) => g.id === measTemplateId) ?? state.garmentTemplates[0];

  const openMeasurementEntry = (copyFrom?: MeasurementProfile) => {
    const tplId = copyFrom?.garmentTemplateId ?? state.garmentTemplates[0]?.id ?? 'tpl_blouse';
    setMeasTemplateId(tplId);
    setMeasUnit(copyFrom?.unit ?? state.settings.defaultUnit);
    const nextVals: Record<string, string> = {};
    if (copyFrom) {
      for (const [k, v] of Object.entries(copyFrom.values)) {
        nextVals[k] = String(v.value);
      }
    }
    setMeasValues(nextVals);
    setMeasNote(copyFrom ? `Copied from v${copyFrom.version}` : '');
    setMeasModalOpen(true);
  };

  const handleSaveMeasurement = () => {
    if (!selectedCustomer || !activeTemplate) return;
    const prior = state.measurements.filter(
      (m) => m.customerId === selectedCustomer.id && m.garmentTemplateId === activeTemplate.id
    );
    const maxVersion = prior.reduce((m, p) => Math.max(m, p.version), 0);
    const values: MeasurementProfile['values'] = {};
    for (const f of activeTemplate.fields) {
      const num = Number(measValues[f.id]);
      if (Number.isFinite(num) && num > 0) {
        values[f.id] = { value: num };
      }
    }
    const profile: MeasurementProfile = {
      id: uid('meas'),
      customerId: selectedCustomer.id,
      garmentTemplateId: activeTemplate.id,
      version: maxVersion + 1,
      unit: measUnit,
      values,
      takenBy: state.currentActor,
      takenAt: new Date().toISOString(),
      note: sanitizeText(measNote, 250) || undefined,
      parentProfileId: prior[0]?.id,
      createdAt: new Date().toISOString(),
    };
    addMeasurementProfile(profile);
    setMeasModalOpen(false);
  };

  const isFormOpen = showNew || Boolean(openNewTrigger) || Boolean(editing);

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <h1 className="text-2xl font-bold text-ink">{tr.nav.customers}</h1>
        <Button onClick={() => setShowNew(true)}>
          <Plus className="w-4 h-4" />
          {tr.actions.newCustomer}
        </Button>
      </div>

      {/* Search & Group Filter */}
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            className={`${inputClass} pl-10`}
            placeholder={
              state.locale === 'ta'
                ? 'தமிழ் / Tanglish / எண் தேடுக...'
                : 'Search Tamil, Tanglish (e.g. meena), phone, area...'
            }
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {(['all', 'regular', 'wedding', 'school'] as const).map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => setGroupFilter(g)}
              className={`px-3.5 min-h-[48px] rounded-xl text-sm font-medium border whitespace-nowrap ${
                groupFilter === g
                  ? 'bg-zari text-white border-zari'
                  : 'bg-card text-ink border-hairline'
              }`}
            >
              {g === 'all' ? 'All' : g.charAt(0).toUpperCase() + g.slice(1)}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Customer List */}
        <div className="lg:col-span-5 space-y-2 max-h-[68vh] overflow-y-auto pr-1">
          {visibleCustomers.map((c) => {
            const pCount = state.measurements.filter((m) => m.customerId === c.id).length;
            const active = c.id === selectedCustomer?.id;
            return (
              <Card
                key={c.id}
                onClick={() => setSelectedId(c.id)}
                className={active ? 'border-zari ring-1 ring-zari/30' : ''}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-bold text-ink truncate">
                      {c.nameEn} <span className="font-tamil text-muted font-medium">· {c.nameTa}</span>
                    </div>
                    <div className="text-xs text-muted mt-0.5 tabular-nums">
                      {[c.phone, c.area].filter(Boolean).join(' · ') || 'No phone recorded'}
                    </div>
                  </div>
                  <Badge color="#8B2635">
                    <Ruler className="w-3 h-3" /> {pCount}v
                  </Badge>
                </div>
                <div className="flex gap-1.5 mt-2 flex-wrap">
                  {c.groups.map((g) => (
                    <Badge key={g}>{g}</Badge>
                  ))}
                  {c.familyRelation && <Badge color="#B47B2B">{c.familyRelation}</Badge>}
                  {c.optedOutMessages && <Badge color="#6B665F">Opt-out</Badge>}
                </div>
              </Card>
            );
          })}
          {visibleCustomers.length === 0 && (
            <p className="text-sm text-muted text-center py-8">No matching customers.</p>
          )}
        </div>

        {/* Customer Profile & Versioned Measurements */}
        <div className="lg:col-span-7">
          {!selectedCustomer ? (
            <Card className="py-12 text-center text-muted">
              <Users className="w-8 h-8 mx-auto mb-2 opacity-50" />
              <p className="text-sm">Select a customer to view family links and versioned measurements.</p>
            </Card>
          ) : (
            <Card className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-xl font-bold text-ink">
                    {selectedCustomer.nameEn}
                  </h2>
                  <div className="text-base font-tamil text-muted">{selectedCustomer.nameTa}</div>
                  <div className="text-sm text-muted mt-1 tabular-nums">
                    {[selectedCustomer.phone, selectedCustomer.area, `Lang: ${selectedCustomer.preferredLanguage.toUpperCase()}`]
                      .filter(Boolean)
                      .join(' · ')}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {onStartOrderForCustomer && (
                    <Button size="sm" onClick={() => onStartOrderForCustomer(selectedCustomer.id)}>
                      <Plus className="w-4 h-4" /> Order
                    </Button>
                  )}
                  <Button size="sm" variant="secondary" onClick={() => setEditing(selectedCustomer)}>
                    Edit
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      softDeleteCustomer(selectedCustomer.id);
                      setSelectedId(null);
                    }}
                  >
                    <Trash2 className="w-4 h-4 text-red-700" />
                  </Button>
                </div>
              </div>

              {selectedCustomer.notes && (
                <p className="text-sm bg-parchment rounded-xl p-3 border border-hairline text-ink">
                  {selectedCustomer.notes}
                </p>
              )}

              {familyMembers.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-xs font-semibold text-muted uppercase tracking-wide">
                    {tr.customers.familyLinks}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {familyMembers.map((fm) => (
                      <button
                        key={fm.id}
                        type="button"
                        onClick={() => setSelectedId(fm.id)}
                        className="px-3 py-1.5 rounded-full bg-gold-soft border border-gold/30 text-xs font-semibold text-ink"
                      >
                        {fm.nameEn} ({fm.familyRelation || 'Family'})
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="stitch-divider pt-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-bold text-ink">{tr.customers.measurements}</h3>
                    <p className="text-xs text-muted">{tr.customers.neverOverwritten}</p>
                  </div>
                  <div className="flex gap-2">
                    {customerProfiles.length >= 2 && (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => setCompareIds([customerProfiles[1].id, customerProfiles[0].id])}
                      >
                        <ArrowLeftRight className="w-4 h-4" />
                        {tr.actions.compareVersions}
                      </Button>
                    )}
                    <Button size="sm" onClick={() => openMeasurementEntry()}>
                      <Plus className="w-4 h-4" />
                      {tr.customers.addNewVersion}
                    </Button>
                  </div>
                </div>

                {customerProfiles.length === 0 ? (
                  <p className="text-sm text-muted py-4">No measurements saved yet.</p>
                ) : (
                  <div className="space-y-3">
                    {customerProfiles.map((mp) => {
                      const tpl = state.garmentTemplates.find((g) => g.id === mp.garmentTemplateId);
                      return (
                        <div key={mp.id} className="rounded-xl border border-hairline bg-parchment p-3.5 space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2 flex-wrap">
                              <Badge color="#8B2635">v{mp.version}</Badge>
                              <span className="font-semibold text-sm text-ink">
                                {state.locale === 'ta' ? tpl?.nameTa : tpl?.nameEn}
                              </span>
                              <span className="text-xs text-muted">
                                {formatShortDate(mp.takenAt, state.locale)} · {mp.takenBy} · <strong>{mp.unit}</strong>
                              </span>
                            </div>
                            <div className="flex gap-1.5">
                              <Button size="sm" variant="ghost" onClick={() => openMeasurementEntry(mp)}>
                                <Copy className="w-3.5 h-3.5" /> Copy
                              </Button>
                              <Button size="sm" variant="ghost" onClick={() => setPrintMeas(mp)}>
                                <Printer className="w-3.5 h-3.5" /> Card
                              </Button>
                            </div>
                          </div>
                          <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                            {(tpl?.fields ?? []).map((f) => {
                              const val = mp.values[f.id]?.value;
                              if (val === undefined) return null;
                              return (
                                <div key={f.id} className="bg-card rounded-lg px-2.5 py-2 border border-hairline">
                                  <div className="text-[11px] text-muted truncate">
                                    {state.locale === 'ta' ? f.labelTa : f.labelEn}
                                  </div>
                                  <div className="text-sm font-bold text-ink tabular-nums">
                                    {val} <span className="text-[11px] font-normal text-muted">{mp.unit}</span>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                          {mp.note && <div className="text-xs text-muted italic">{mp.note}</div>}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </Card>
          )}
        </div>
      </div>

      {/* Add / Edit Customer Modal */}
      <CustomerFormModal
        open={isFormOpen}
        customer={editing}
        onClose={() => {
          setShowNew(false);
          setEditing(null);
          onClearNewTrigger?.();
        }}
        onSave={(cust) => {
          upsertCustomer(cust);
          setSelectedId(cust.id);
          setShowNew(false);
          setEditing(null);
          onClearNewTrigger?.();
        }}
      />

      {/* New Measurement Version Modal */}
      <Modal
        open={measModalOpen}
        onClose={() => setMeasModalOpen(false)}
        title={tr.customers.addNewVersion}
        wide
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label="Garment Type">
            <select
              className={inputClass}
              value={measTemplateId}
              onChange={(e) => setMeasTemplateId(e.target.value)}
            >
              {state.garmentTemplates.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.nameEn} / {g.nameTa}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Unit (explicit)">
            <div className="flex gap-2">
              {(['in', 'cm'] as const).map((u) => (
                <button
                  key={u}
                  type="button"
                  onClick={() => setMeasUnit(u)}
                  className={`flex-1 min-h-[48px] rounded-xl border font-semibold ${
                    measUnit === u ? 'bg-zari text-white border-zari' : 'bg-card border-hairline text-ink'
                  }`}
                >
                  {u === 'in' ? 'Inches (in)' : 'Centimetres (cm)'}
                </button>
              ))}
            </div>
          </Field>
        </div>

        <div className="flex gap-2">
          <Button variant="secondary" onClick={() => setVoiceOpen(true)}>
            <Mic className="w-4 h-4" />
            {tr.actions.voiceEntry}
          </Button>
          {customerProfiles[0] && (
            <Button
              variant="ghost"
              onClick={() => {
                const copy: Record<string, string> = {};
                for (const [k, v] of Object.entries(customerProfiles[0].values)) {
                  copy[k] = String(v.value);
                }
                setMeasValues(copy);
              }}
            >
              <Copy className="w-4 h-4" />
              {tr.actions.sameAsLast}
            </Button>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {(activeTemplate?.fields ?? []).map((f) => (
            <Field key={f.id} label={`${state.locale === 'ta' ? f.labelTa : f.labelEn} (${measUnit})`}>
              <input
                type="number"
                inputMode="decimal"
                step="0.25"
                className={`${inputClass} tabular-nums font-semibold`}
                value={measValues[f.id] ?? ''}
                onChange={(e) => setMeasValues((prev) => ({ ...prev, [f.id]: e.target.value }))}
                placeholder="0.0"
              />
            </Field>
          ))}
        </div>

        <Field label="Notes (fit preference, measurer remark)">
          <input
            className={inputClass}
            value={measNote}
            onChange={(e) => setMeasNote(e.target.value)}
            placeholder="e.g. Slightly loose armhole"
          />
        </Field>

        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setMeasModalOpen(false)}>
            {tr.actions.cancel}
          </Button>
          <Button onClick={handleSaveMeasurement}>{tr.actions.save}</Button>
        </div>
      </Modal>

      {/* Voice Entry Modal */}
      {activeTemplate && (
        <VoiceEntryModal
          open={voiceOpen}
          onClose={() => setVoiceOpen(false)}
          fields={activeTemplate.fields}
          onApply={(vals) => {
            setMeasValues((prev) => {
              const next = { ...prev };
              for (const [k, v] of Object.entries(vals)) next[k] = String(v);
              return next;
            });
          }}
        />
      )}

      {/* Side-by-side Neutral Version Compare */}
      {compareIds && (() => {
        const left = state.measurements.find((m) => m.id === compareIds[0]);
        const right = state.measurements.find((m) => m.id === compareIds[1]);
        const tpl = right ? state.garmentTemplates.find((g) => g.id === right.garmentTemplateId) : undefined;
        if (!left || !right || !tpl) return null;
        const rows = compareMeasurementProfiles(left, right, tpl.fields);
        return (
          <Modal
            open={true}
            onClose={() => setCompareIds(null)}
            title={`Compare v${left.version} vs v${right.version}`}
          >
            <p className="text-xs text-muted">{tr.customers.diffInfoOnly}</p>
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-hairline text-left text-xs text-muted">
                  <th className="py-2">Field</th>
                  <th className="py-2 text-right">v{left.version} ({right.unit})</th>
                  <th className="py-2 text-right">v{right.version} ({right.unit})</th>
                  <th className="py-2 text-right">Diff</th>
                </tr>
              </thead>
              <tbody className="tabular-nums">
                {rows.map((r) => (
                  <tr key={r.fieldId} className={`border-b border-hairline/60 ${r.changed ? 'bg-gold-soft/45' : ''}`}>
                    <td className="py-2 font-medium">{state.locale === 'ta' ? r.labelTa : r.labelEn}</td>
                    <td className="py-2 text-right">{r.leftValue ?? '-'}</td>
                    <td className="py-2 text-right font-semibold">{r.rightValue ?? '-'}</td>
                    <td className="py-2 text-right text-muted">
                      {r.delta !== undefined && r.delta !== 0 ? (r.delta > 0 ? `+${r.delta}` : `${r.delta}`) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Modal>
        );
      })()}

      {/* Measurement Card Print Modal */}
      <PrintModal
        open={Boolean(printMeas)}
        onClose={() => setPrintMeas(null)}
        mode="measurement"
        customer={selectedCustomer ?? undefined}
        measurement={printMeas ?? undefined}
      />
    </div>
  );
}

function CustomerFormModal({
  open,
  customer,
  onClose,
  onSave,
}: {
  open: boolean;
  customer: Customer | null;
  onClose: () => void;
  onSave: (c: Customer) => void;
}) {
  const { state } = useApp();
  const tr = t(state.locale);
  const [nameEn, setNameEn] = useState(customer?.nameEn ?? '');
  const [nameTa, setNameTa] = useState(customer?.nameTa ?? '');
  const [phone, setPhone] = useState(customer?.phone ?? '');
  const [area, setArea] = useState(customer?.area ?? '');
  const [lang, setLang] = useState<'ta' | 'en'>(customer?.preferredLanguage ?? state.locale);
  const [groups, setGroups] = useState<CustomerGroup[]>(customer?.groups ?? ['regular']);
  const [familyRelation, setFamilyRelation] = useState(customer?.familyRelation ?? '');
  const [notes, setNotes] = useState(customer?.notes ?? '');
  const [optedOut, setOptedOut] = useState(Boolean(customer?.optedOutMessages));

  const handleSubmit = () => {
    if (!nameEn.trim() && !nameTa.trim()) return;
    const now = new Date().toISOString();
    onSave({
      id: customer?.id ?? uid('cust'),
      nameEn: sanitizeText(nameEn || nameTa, 80),
      nameTa: sanitizeText(nameTa || nameEn, 80),
      phone: phone.replace(/[^\d+]/g, '').slice(0, 14) || undefined,
      area: sanitizeText(area, 80) || undefined,
      preferredLanguage: lang,
      groups: groups.length > 0 ? groups : ['regular'],
      familyGroupId: customer?.familyGroupId,
      familyRelation: sanitizeText(familyRelation, 40) || undefined,
      notes: sanitizeText(notes, 300) || undefined,
      optedOutMessages: optedOut,
      createdAt: customer?.createdAt ?? now,
      updatedAt: now,
    });
  };

  return (
    <Modal open={open} onClose={onClose} title={customer ? 'Edit Customer' : tr.actions.newCustomer}>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Field label={tr.customers.nameEn}>
          <input className={inputClass} value={nameEn} onChange={(e) => setNameEn(e.target.value)} placeholder="e.g. Meenakshi S." />
        </Field>
        <Field label={tr.customers.nameTa}>
          <input className={`${inputClass} font-tamil`} value={nameTa} onChange={(e) => setNameTa(e.target.value)} placeholder="எ.கா. மீனாட்சி எஸ்." />
        </Field>
        <Field label={tr.customers.phone}>
          <input className={inputClass} type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="98XXXXXXXX" />
        </Field>
        <Field label={tr.customers.area}>
          <input className={inputClass} value={area} onChange={(e) => setArea(e.target.value)} placeholder="e.g. Mylapore" />
        </Field>
      </div>
      <Field label={tr.customers.groups}>
        <div className="flex gap-2">
          {(['regular', 'wedding', 'school'] as const).map((g) => (
            <button
              key={g}
              type="button"
              onClick={() =>
                setGroups((prev) =>
                  prev.includes(g) ? prev.filter((x) => x !== g) : [...prev, g]
                )
              }
              className={`px-3.5 min-h-[44px] rounded-xl border text-sm font-medium ${
                groups.includes(g) ? 'bg-zari text-white border-zari' : 'bg-card border-hairline text-ink'
              }`}
            >
              {g}
            </button>
          ))}
        </div>
      </Field>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Field label={tr.customers.language}>
          <select className={inputClass} value={lang} onChange={(e) => setLang(e.target.value as 'ta' | 'en')}>
            <option value="ta">தமிழ் (Tamil)</option>
            <option value="en">English</option>
          </select>
        </Field>
        <Field label="Family relation (optional)">
          <input className={inputClass} value={familyRelation} onChange={(e) => setFamilyRelation(e.target.value)} placeholder="Mother / Daughter" />
        </Field>
      </div>
      <Field label="Notes">
        <input className={inputClass} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Fabric preferences, etc." />
      </Field>
      <label className="flex items-center gap-2.5 text-sm text-ink cursor-pointer">
        <input
          type="checkbox"
          checked={optedOut}
          onChange={(e) => setOptedOut(e.target.checked)}
          className="w-5 h-5 accent-zari"
        />
        Customer opted out of reminder messages
      </label>
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>{tr.actions.cancel}</Button>
        <Button onClick={handleSubmit}>{tr.actions.save}</Button>
      </div>
    </Modal>
  );
}
