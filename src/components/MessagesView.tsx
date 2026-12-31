import { useState } from 'react';
import { Clock, MessageCircle, ShieldCheck } from 'lucide-react';
import { useApp } from '../state/AppContext';
import { buildSmsLink, buildWhatsAppLink, checkReminderAllowed, isWithinQuietHours, renderTemplate } from '../modules/reminders';
import { formatDateTime, formatShortDate } from '../lib/utils';
import { Badge, Button, Card, Field, inputClass } from './ui';

export function MessagesView() {
  const { state, updateMessageTemplate, logMessageSent, showToast } = useApp();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftEn, setDraftEn] = useState('');
  const [draftTa, setDraftTa] = useState('');

  const quietNow = isWithinQuietHours(new Date(), state.settings.quietHoursStart, state.settings.quietHoursEnd);
  const customerMap = new Map(state.customers.map((c) => [c.id, c]));

  const waitingCloth = state.orders.filter((o) => !o.deletedAt && o.waitingForCloth && o.stageId !== 'delivered');
  const readyUncollected = state.orders.filter((o) => !o.deletedAt && o.stageId === 'ready');

  const sendOrderFollowUp = (orderId: string, key: 'waiting_cloth' | 'ready_pickup', channel: 'whatsapp' | 'sms') => {
    const ord = state.orders.find((o) => o.id === orderId);
    const cust = ord ? customerMap.get(ord.customerId) : undefined;
    const tpl = state.messageTemplates.find((m) => m.key === key);
    if (!ord || !cust || !tpl) return;
    const check = checkReminderAllowed({
      customerId: cust.id,
      optedOut: cust.optedOutMessages,
      logs: state.messageLogs,
      policy: {
        quietHoursStart: state.settings.quietHoursStart,
        quietHoursEnd: state.settings.quietHoursEnd,
        dailyCapPerCustomer: state.settings.dailyMessageCap,
        respectOptOut: true,
      },
    });
    if (!check.allowed) {
      showToast(`Blocked by polite reminder policy: ${check.reason}`);
      return;
    }
    const msg = renderTemplate(tpl, cust.preferredLanguage, {
      customerName: cust.preferredLanguage === 'ta' ? cust.nameTa : cust.nameEn,
      shopName: cust.preferredLanguage === 'ta' ? state.settings.shopNameTa : state.settings.shopNameEn,
      orderNumber: ord.orderNumber,
      tagNumber: ord.tagNumber,
      deliveryDate: formatShortDate(ord.deliveryDate, cust.preferredLanguage),
    });
    logMessageSent({ customerId: cust.id, orderId: ord.id, templateKey: key, channel });
    const url = channel === 'whatsapp' ? buildWhatsAppLink(cust.phone ?? '', msg) : buildSmsLink(cust.phone ?? '', msg);
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-ink">Respectful Messaging</h1>
          <p className="text-xs text-muted">
            Sent from your own WhatsApp or SMS via click-to-chat links. Bulk providers are OFF by default.
          </p>
        </div>
        <Badge color={quietNow ? '#B47B2B' : '#2F6F4E'}>
          <Clock className="w-3 h-3" />
          {quietNow ? 'Quiet Hours Active' : `Cap: ${state.settings.dailyMessageCap}/day`}
        </Badge>
      </div>

      {/* Follow-up queues */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="space-y-2.5">
          <h2 className="font-bold text-ink">Waiting for Cloth ({waitingCloth.length})</h2>
          {waitingCloth.slice(0, 8).map((o) => {
            const c = customerMap.get(o.customerId);
            return (
              <div key={o.id} className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-parchment border border-hairline text-sm">
                <div className="min-w-0 truncate">{o.orderNumber} · {c?.nameEn}</div>
                <div className="flex gap-1.5 shrink-0">
                  <Button size="sm" variant="secondary" onClick={() => sendOrderFollowUp(o.id, 'waiting_cloth', 'whatsapp')}>
                    <MessageCircle className="w-3.5 h-3.5 text-sage" /> WA
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => sendOrderFollowUp(o.id, 'waiting_cloth', 'sms')}>SMS</Button>
                </div>
              </div>
            );
          })}
        </Card>

        <Card className="space-y-2.5">
          <h2 className="font-bold text-ink">Ready, Not Collected ({readyUncollected.length})</h2>
          {readyUncollected.slice(0, 8).map((o) => {
            const c = customerMap.get(o.customerId);
            return (
              <div key={o.id} className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-sage-soft/50 border border-sage/25 text-sm">
                <div className="min-w-0 truncate">{o.orderNumber} · {c?.nameEn}</div>
                <div className="flex gap-1.5 shrink-0">
                  <Button size="sm" variant="secondary" onClick={() => sendOrderFollowUp(o.id, 'ready_pickup', 'whatsapp')}>
                    <MessageCircle className="w-3.5 h-3.5 text-sage" /> WA
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => sendOrderFollowUp(o.id, 'ready_pickup', 'sms')}>SMS</Button>
                </div>
              </div>
            );
          })}
        </Card>
      </div>

      {/* Editable Bilingual Templates */}
      <Card className="space-y-3">
        <h2 className="font-bold text-ink">Editable Bilingual Templates (Tamil &amp; English)</h2>
        <div className="space-y-2.5">
          {state.messageTemplates.map((tpl) => {
            const isEditing = editingId === tpl.id;
            return (
              <div key={tpl.id} className="p-3 rounded-xl bg-parchment border border-hairline space-y-2">
                <div className="flex items-center justify-between">
                  <div className="font-semibold text-sm text-ink">{tpl.nameEn} / <span className="font-tamil">{tpl.nameTa}</span></div>
                  {!isEditing ? (
                    <Button size="sm" variant="secondary" onClick={() => { setEditingId(tpl.id); setDraftEn(tpl.bodyEn); setDraftTa(tpl.bodyTa); }}>Edit</Button>
                  ) : (
                    <div className="flex gap-1.5">
                      <Button size="sm" variant="secondary" onClick={() => setEditingId(null)}>Cancel</Button>
                      <Button size="sm" onClick={() => { updateMessageTemplate({ ...tpl, bodyEn: draftEn, bodyTa: draftTa }); setEditingId(null); }}>Save</Button>
                    </div>
                  )}
                </div>
                {isEditing ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    <Field label="English"><textarea rows={3} className={inputClass} value={draftEn} onChange={(e) => setDraftEn(e.target.value)} /></Field>
                    <Field label="தமிழ்"><textarea rows={3} className={`${inputClass} font-tamil`} value={draftTa} onChange={(e) => setDraftTa(e.target.value)} /></Field>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs text-muted">
                    <p>{tpl.bodyEn}</p>
                    <p className="font-tamil">{tpl.bodyTa}</p>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </Card>

      {/* Send log (no message content stored) */}
      <Card className="space-y-2">
        <div className="flex items-center gap-2 text-sm font-bold text-ink">
          <ShieldCheck className="w-4 h-4 text-sage" />
          Privacy-Minimized Send Log (template name &amp; time only — no bodies stored)
        </div>
        {state.messageLogs.length === 0 ? (
          <p className="text-xs text-muted">No messages opened from this device yet.</p>
        ) : (
          <div className="space-y-1 text-xs">
            {state.messageLogs.slice(0, 15).map((l) => (
              <div key={l.id} className="flex justify-between text-muted border-b border-hairline/50 py-1">
                <span><strong>{l.templateKey}</strong> via {l.channel.toUpperCase()} → {customerMap.get(l.customerId)?.nameEn ?? l.customerId}</span>
                <span className="tabular-nums">{formatDateTime(l.sentAt)}</span>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
