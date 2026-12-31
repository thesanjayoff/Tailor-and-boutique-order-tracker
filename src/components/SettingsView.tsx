import { useState } from 'react';
import {
  Activity,
  Bot,
  Database,
  Download,
  Lock,
  RefreshCw,
  Shield,
  Trash2,
  Upload,
} from 'lucide-react';
import { useApp } from '../state/AppContext';
import { t } from '../i18n/translations';
import { ROLE_LABELS } from '../lib/rbac';
import { generateSaltBase64, hashPin } from '../lib/crypto';
import { createEncryptedBackup, exportPlainJsonBackup, restoreEncryptedBackup } from '../lib/export';
import { buildDraftMessagePreview, parseRegisterTextToDraftOrders } from '../lib/ai';
import { downloadTextFile, formatDateTime, uid } from '../lib/utils';
import type { Role } from '../types/domain';
import { Badge, Button, Card, Field, inputClass } from './ui';

export function SettingsView() {
  const {
    state,
    setRole,
    updateSettings,
    addPilotMetric,
    replaceFullState,
    resetToDemo,
    wipeEverything,
    showToast,
  } = useApp();
  const tr = t(state.locale);

  const [pinInput, setPinInput] = useState('');
  const [backupPass, setBackupPass] = useState('');
  const [restorePass, setRestorePass] = useState('');
  const [ocrText, setOcrText] = useState('');
  const [ocrDrafts, setOcrDrafts] = useState<ReturnType<typeof parseRegisterTextToDraftOrders>>([]);
  const [aiPreview, setAiPreview] = useState<ReturnType<typeof buildDraftMessagePreview> | null>(null);
  const [pilotNotes, setPilotNotes] = useState('');
  const [pilotSeconds, setPilotSeconds] = useState('58');

  const handleEnablePin = async () => {
    if (pinInput.length < 4) {
      showToast('PIN must be at least 4 digits');
      return;
    }
    const salt = generateSaltBase64(16);
    const pinHash = await hashPin(pinInput, salt);
    updateSettings({ pinEnabled: true, pinSalt: salt, pinHash });
    setPinInput('');
    showToast('App PIN lock enabled');
  };

  const handleEncryptedBackup = async () => {
    try {
      const enc = await createEncryptedBackup(state, backupPass);
      downloadTextFile(`thaiyal-encrypted-backup-${new Date().toISOString().slice(0, 10)}.json`, enc, 'application/json');
      setBackupPass('');
      showToast('Encrypted backup downloaded');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Backup failed');
    }
  };

  const handleRestoreFile = async (file: File) => {
    try {
      const raw = await file.text();
      if (restorePass.trim()) {
        const restored = await restoreEncryptedBackup(raw, restorePass.trim());
        replaceFullState(restored);
      } else {
        const parsed = JSON.parse(raw);
        if (!parsed?.orders || !parsed?.customers) throw new Error('Invalid backup file');
        replaceFullState(parsed);
      }
      setRestorePass('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Restore failed');
    }
  };

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold text-ink">{tr.nav.settings}</h1>

      {/* Shop Identity & Capacity */}
      <Card className="space-y-3">
        <h2 className="font-bold text-ink">Shop Profile &amp; Editable Defaults</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label="Shop Name (English)">
            <input className={inputClass} value={state.settings.shopNameEn} onChange={(e) => updateSettings({ shopNameEn: e.target.value })} />
          </Field>
          <Field label="Shop Name (Tamil)">
            <input className={`${inputClass} font-tamil`} value={state.settings.shopNameTa} onChange={(e) => updateSettings({ shopNameTa: e.target.value })} />
          </Field>
          <Field label="Shop UPI ID (your own VPA)">
            <input className={inputClass} value={state.settings.upiVpa} onChange={(e) => updateSettings({ upiVpa: e.target.value })} placeholder="yourshop@okaxis" />
          </Field>
          <Field label="Default Daily Capacity (pieces/day)">
            <input type="number" min={1} className={`${inputClass} tabular-nums`} value={state.settings.defaultDailyCapacity} onChange={(e) => updateSettings({ defaultDailyCapacity: Math.max(1, Number(e.target.value) || 1) })} />
          </Field>
          <Field label="Quiet Hours Start">
            <input type="time" className={inputClass} value={state.settings.quietHoursStart} onChange={(e) => updateSettings({ quietHoursStart: e.target.value })} />
          </Field>
          <Field label="Quiet Hours End">
            <input type="time" className={inputClass} value={state.settings.quietHoursEnd} onChange={(e) => updateSettings({ quietHoursEnd: e.target.value })} />
          </Field>
        </div>
        <div className="pt-2 border-t border-hairline grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
          <label className="flex items-center gap-2 text-sm font-medium min-h-[48px]">
            <input type="checkbox" checked={state.settings.gstEnabled} onChange={(e) => updateSettings({ gstEnabled: e.target.checked })} className="w-5 h-5 accent-zari" />
            Include optional GST on bills
          </label>
          <Field label="GSTIN (optional, entered by shop)">
            <input className={inputClass} value={state.settings.gstNumber} onChange={(e) => updateSettings({ gstNumber: e.target.value })} placeholder="Leave blank if unregistered" />
          </Field>
          <Field label="GST % (editable — confirm with CA)">
            <input type="number" step="0.5" className={`${inputClass} tabular-nums`} value={state.settings.gstRatePercent} onChange={(e) => updateSettings({ gstRatePercent: Math.max(0, Number(e.target.value) || 0) })} />
          </Field>
        </div>
        <p className="text-xs text-muted">{tr.money.gstDisclaimer}</p>
      </Card>

      {/* Role switcher (for testing RBAC & shop devices) */}
      <Card className="space-y-3">
        <h2 className="font-bold text-ink">Active Device Role &amp; Sync Server</h2>
        <div className="flex flex-wrap gap-2">
          {(['owner', 'cutter', 'tailor', 'helper', 'accountant'] as Role[]).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRole(r)}
              className={`px-3.5 min-h-[44px] rounded-xl text-xs font-semibold border ${
                state.currentRole === r ? 'bg-zari text-white border-zari' : 'bg-card border-hairline text-ink'
              }`}
            >
              {state.locale === 'ta' ? ROLE_LABELS[r].ta : ROLE_LABELS[r].en}
            </button>
          ))}
        </div>
        <Field label="Self-hostable E2EE Sync Server URL (optional)">
          <input className={inputClass} value={state.settings.syncEndpoint} onChange={(e) => updateSettings({ syncEndpoint: e.target.value })} placeholder="http://localhost:8787" />
        </Field>
        <div className="text-xs text-muted">
          Pending sync events queued locally: <strong>{state.syncEvents.length}</strong> · Messaging API adapters (WhatsApp Business / SMS DLT): <strong>OFF by default</strong>.
        </div>
      </Card>

      {/* App Lock & Encrypted Backups */}
      <Card className="space-y-3">
        <h2 className="font-bold text-ink flex items-center gap-2">
          <Lock className="w-4 h-4 text-zari" />
          App Lock &amp; Encrypted Backup / Restore
        </h2>
        <div className="flex flex-wrap gap-2 items-center">
          <input
            type="password"
            inputMode="numeric"
            className="w-44 min-h-[48px] px-3 rounded-xl border border-hairline bg-parchment"
            placeholder="4+ digit PIN"
            value={pinInput}
            onChange={(e) => setPinInput(e.target.value)}
          />
          <Button variant="secondary" onClick={handleEnablePin}>
            {state.settings.pinEnabled ? 'Update PIN' : 'Enable PIN Lock'}
          </Button>
          {state.settings.pinEnabled && (
            <Button variant="ghost" onClick={() => updateSettings({ pinEnabled: false, pinHash: undefined, pinSalt: undefined })}>
              Disable PIN
            </Button>
          )}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-hairline">
          <div className="space-y-2">
            <input type="password" className={inputClass} placeholder="Backup passphrase (min 6 chars)" value={backupPass} onChange={(e) => setBackupPass(e.target.value)} />
            <div className="flex gap-2">
              <Button variant="secondary" className="flex-1" onClick={handleEncryptedBackup}>
                <Download className="w-4 h-4" /> Encrypted Backup
              </Button>
              <Button variant="ghost" onClick={() => exportPlainJsonBackup(state)}>Plain JSON</Button>
            </div>
          </div>
          <div className="space-y-2">
            <input type="password" className={inputClass} placeholder="Passphrase (if encrypted)" value={restorePass} onChange={(e) => setRestorePass(e.target.value)} />
            <label className="w-full inline-flex items-center justify-center gap-2 px-4 min-h-[48px] rounded-xl border border-hairline bg-card text-sm font-medium cursor-pointer hover:bg-parchment">
              <Upload className="w-4 h-4" /> Restore Backup File
              <input
                type="file"
                accept="application/json"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleRestoreFile(f);
                }}
              />
            </label>
          </div>
        </div>
      </Card>

      {/* Optional AI Helper (OFF by default, prompt-injection isolated) */}
      <Card className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-bold text-ink flex items-center gap-2">
            <Bot className="w-4 h-4 text-gold" />
            Optional AI Helpers (OFF by default)
          </h2>
          <Badge color={state.settings.aiEnabled ? '#B47B2B' : '#6B665F'}>
            {state.settings.aiEnabled ? 'Enabled' : 'Off'}
          </Badge>
        </div>
        <p className="text-xs text-muted">
          Treats photos &amp; notebook text as untrusted data. Never writes to ledger or measurements without explicit confirmation. Shows exact payload before sending.
        </p>
        <div className="space-y-2">
          <textarea
            rows={2}
            className={inputClass}
            value={ocrText}
            onChange={(e) => setOcrText(e.target.value)}
            placeholder="Paste paper register lines to test offline draft extraction e.g. Meena, 9800012345, Blouse, 2026-12-30"
          />
          <div className="flex gap-2 flex-wrap">
            <Button size="sm" variant="secondary" onClick={() => setOcrDrafts(parseRegisterTextToDraftOrders(ocrText))}>
              Parse Draft Orders (Local)
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() =>
                setAiPreview(
                  buildDraftMessagePreview({
                    endpoint: state.settings.aiEndpoint,
                    model: state.settings.aiModel,
                    locale: state.locale,
                    purpose: 'Polite delivery delay notice',
                    facts: { orderNumber: 'TK-1042', deliveryDate: 'Next Tuesday', reason: 'Aari work vendor delay' },
                  })
                )
              }
            >
              Preview Outbound AI Payload
            </Button>
          </div>
          {ocrDrafts.length > 0 && (
            <div className="text-xs bg-parchment border border-hairline rounded-xl p-3 space-y-1">
              <div className="font-semibold text-ink">Draft Orders (require confirmation — nothing saved):</div>
              {ocrDrafts.map((d, i) => (
                <div key={i}>{d.customerName} · {d.garmentType} · {d.phone ?? 'No phone'}</div>
              ))}
            </div>
          )}
          {aiPreview && (
            <pre className="text-[11px] bg-ink text-parchment p-3 rounded-xl overflow-x-auto whitespace-pre-wrap">
{`Endpoint: ${aiPreview.endpoint}
Model: ${aiPreview.model}
Warning: ${aiPreview.containsPersonalDataWarning}
---
${aiPreview.userContent}`}
            </pre>
          )}
        </div>
      </Card>

      {/* Pilot & Evaluation Logger */}
      <Card className="space-y-3">
        <h2 className="font-bold text-ink flex items-center gap-2">
          <Activity className="w-4 h-4 text-sage" />
          Evaluation &amp; Pilot Timing Log
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <input type="number" className={`${inputClass} tabular-nums`} value={pilotSeconds} onChange={(e) => setPilotSeconds(e.target.value)} placeholder="Seconds" />
          <input className={inputClass} value={pilotNotes} onChange={(e) => setPilotNotes(e.target.value)} placeholder="Shop code / notes (e.g. Shop-A new order)" />
          <Button
            variant="secondary"
            onClick={() => {
              addPilotMetric({
                id: uid('pm'),
                shopCode: 'DEMO',
                metricType: 'new_order_time',
                appValue: Number(pilotSeconds) || 0,
                unit: 'seconds',
                notes: pilotNotes || 'Counter timing check',
                recordedAt: new Date().toISOString(),
              });
              setPilotNotes('');
            }}
          >
            Log Counter Time
          </Button>
        </div>
        {state.pilotMetrics.length > 0 && (
          <div className="text-xs text-muted">{state.pilotMetrics.length} measurement(s) logged locally.</div>
        )}
      </Card>

      {/* DPDP Privacy Notice & Audit Log */}
      <Card className="space-y-2.5">
        <h2 className="font-bold text-ink flex items-center gap-2">
          <Shield className="w-4 h-4 text-sage" />
          {tr.privacy.title}
        </h2>
        <p className="text-sm text-ink">{tr.privacy.noAds}</p>
        <p className="text-sm text-ink">{tr.privacy.photoPolicy}</p>
        <p className="text-xs text-muted leading-relaxed">{tr.privacy.dpdpSummary}</p>
        <div className="pt-2 border-t border-hairline flex flex-wrap gap-2">
          <Button variant="secondary" onClick={resetToDemo}>
            <RefreshCw className="w-4 h-4" /> Reload Demo Data
          </Button>
          <Button variant="danger" onClick={() => wipeEverything()}>
            <Trash2 className="w-4 h-4" /> Erase All Local Data
          </Button>
        </div>
      </Card>

      <Card className="space-y-2">
        <h2 className="font-bold text-ink flex items-center gap-2">
          <Database className="w-4 h-4 text-muted" />
          Audit Log ({state.auditLogs.length})
        </h2>
        <div className="space-y-1 max-h-56 overflow-y-auto text-xs">
          {state.auditLogs.slice(0, 25).map((a) => (
            <div key={a.id} className="flex justify-between gap-2 py-1 border-b border-hairline/50 text-muted">
              <span><strong className="text-ink">{a.action}</strong> ({a.actorRole}): {a.summary}</span>
              <span className="tabular-nums shrink-0">{formatDateTime(a.timestamp)}</span>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
