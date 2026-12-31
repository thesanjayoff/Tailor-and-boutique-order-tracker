import { useState } from 'react';
import { Mic, MicOff, CheckCircle2, AlertTriangle } from 'lucide-react';
import { useApp } from '../state/AppContext';
import { t } from '../i18n/translations';
import { parseMeasurementSpeech, VOICE_ADAPTERS, type ParsedMeasurementDraft, type VoiceProviderId } from '../lib/voice';
import type { MeasurementFieldDef } from '../types/domain';
import { Button, Field, Modal, inputClass } from './ui';

export function VoiceEntryModal({
  open,
  onClose,
  fields,
  onApply,
}: {
  open: boolean;
  onClose: () => void;
  fields: MeasurementFieldDef[];
  onApply: (values: Record<string, number>) => void;
}) {
  const { state, updateSettings } = useApp();
  const tr = t(state.locale);
  const [provider, setProvider] = useState<VoiceProviderId>(state.settings.voiceProvider || 'offline');
  const [transcript, setTranscript] = useState('');
  const [drafts, setDrafts] = useState<ParsedMeasurementDraft[]>([]);
  const [listening, setListening] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const handleStartSpeech = async () => {
    setNotice(null);
    if (provider === 'offline') {
      const SR = (globalThis as unknown as {
        SpeechRecognition?: new () => {
          lang: string;
          interimResults: boolean;
          onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
          onerror: (e: { error: string }) => void;
          onend: () => void;
          start: () => void;
        };
        webkitSpeechRecognition?: new () => {
          lang: string;
          interimResults: boolean;
          onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
          onerror: (e: { error: string }) => void;
          onend: () => void;
          start: () => void;
        };
      }).SpeechRecognition || (globalThis as unknown as { webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: (e: { error: string }) => void;
        onend: () => void;
        start: () => void;
      } }).webkitSpeechRecognition;

      if (!SR) {
        setNotice(
          state.locale === 'ta'
            ? 'இந்த உலாவியில் மைக்ரோஃபோன் நேரடி அங்கீகாரம் இல்லை. கீழே தட்டச்சு செய்து பிரிக்கவும்.'
            : 'Live browser speech recognition is unavailable here. Type or paste the spoken measurements below and tap Extract.'
        );
        return;
      }
      try {
        const rec = new SR();
        rec.lang = state.locale === 'ta' ? 'ta-IN' : 'en-IN';
        rec.interimResults = false;
        setListening(true);
        rec.onresult = (e) => {
          const text = e.results?.[0]?.[0]?.transcript ?? '';
          setTranscript((prev) => (prev ? `${prev}, ${text}` : text));
          const parsed = parseMeasurementSpeech(text, fields);
          setDrafts(parsed);
        };
        rec.onerror = (err) => {
          setNotice(`Speech error: ${err.error}. You can edit the text directly below.`);
          setListening(false);
        };
        rec.onend = () => setListening(false);
        rec.start();
      } catch {
        setListening(false);
        setNotice('Could not start microphone.');
      }
      return;
    }

    const res = await VOICE_ADAPTERS[provider].transcribe({
      locale: state.locale,
      apiKey: state.settings.voiceApiKey,
      endpoint: state.settings.voiceEndpoint,
      manualFallbackText: transcript,
    });
    if (res.warning) setNotice(res.warning);
    if (res.transcript) {
      setTranscript(res.transcript);
      setDrafts(parseMeasurementSpeech(res.transcript, fields));
    }
  };

  const handleExtract = () => {
    const parsed = parseMeasurementSpeech(transcript, fields);
    setDrafts(parsed);
    if (parsed.length === 0) {
      setNotice(
        state.locale === 'ta'
          ? 'அளவுகள் எதுவும் புரியவில்லை. எ.கா: "மார்பு 36, இடுப்பு 30, நீளம் 14.5"'
          : 'No measurements matched. Try: "chest 36, waist 30, length 14.5"'
      );
    } else {
      setNotice(null);
    }
  };

  const handleConfirmApply = () => {
    const map: Record<string, number> = {};
    for (const d of drafts) map[d.fieldId] = d.value;
    onApply(map);
    setDrafts([]);
    setTranscript('');
    onClose();
  };

  return (
    <Modal open={open} onClose={onClose} title={tr.voice.title}>
      <p className="text-sm text-muted">{tr.voice.subtitle}</p>

      <Field label={tr.voice.provider}>
        <select
          className={inputClass}
          value={provider}
          onChange={(e) => {
            const p = e.target.value as VoiceProviderId;
            setProvider(p);
            updateSettings({ voiceProvider: p });
          }}
        >
          <option value="offline">{VOICE_ADAPTERS.offline.displayName}</option>
          <option value="bhashini">{VOICE_ADAPTERS.bhashini.displayName}</option>
          <option value="sarvam">{VOICE_ADAPTERS.sarvam.displayName}</option>
        </select>
      </Field>

      <div className="flex flex-wrap gap-2">
        <Button onClick={handleStartSpeech} variant={listening ? 'danger' : 'primary'}>
          {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          {listening
            ? state.locale === 'ta' ? 'கேட்கிறது...' : 'Listening...'
            : state.locale === 'ta' ? 'பேசத் தொடங்கு' : 'Speak Now'}
        </Button>
        <Button variant="secondary" onClick={handleExtract}>
          {tr.voice.parse}
        </Button>
        <Button
          variant="ghost"
          onClick={() => {
            const sample =
              state.locale === 'ta'
                ? 'மார்பு 36, இடுப்பு 30, நீளம் 14.5'
                : 'chest 36, waist 30, length 14.5';
            setTranscript(sample);
            setDrafts(parseMeasurementSpeech(sample, fields));
          }}
        >
          {state.locale === 'ta' ? 'மாதிரி' : 'Try Sample'}
        </Button>
      </div>

      <Field label={state.locale === 'ta' ? 'கேட்ட உரை (திருத்தலாம்)' : 'Transcript (editable before confirm)'}>
        <textarea
          rows={3}
          className={`${inputClass} resize-none`}
          value={transcript}
          onChange={(e) => setTranscript(e.target.value)}
          placeholder={state.locale === 'ta' ? 'மார்பு 36, இடுப்பு 30...' : 'chest 36, waist 30, shoulder 14...'}
        />
      </Field>

      {notice && (
        <div className="flex items-start gap-2 p-3 rounded-xl bg-gold-soft border border-gold/30 text-sm text-ink">
          <AlertTriangle className="w-4 h-4 text-gold shrink-0 mt-0.5" />
          <span>{notice}</span>
        </div>
      )}

      {drafts.length > 0 && (
        <div className="bg-card border border-sage/40 rounded-xl p-3 space-y-2.5">
          <div className="flex items-center gap-2 text-sm font-semibold text-sage">
            <CheckCircle2 className="w-4 h-4" />
            <span>{tr.voice.confirmNotice}</span>
          </div>
          <div className="space-y-2">
            {drafts.map((d, idx) => (
              <div key={d.fieldId} className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-medium text-ink">
                    {state.locale === 'ta' ? d.labelTa : d.labelEn}
                  </div>
                  <div className="text-xs text-muted">{d.rawMatch}</div>
                </div>
                <input
                  type="number"
                  step="0.25"
                  className="w-24 min-h-[44px] px-3 rounded-xl border border-hairline text-right font-semibold tabular-nums"
                  value={d.value}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setDrafts((prev) =>
                      prev.map((row, i) => (i === idx ? { ...row, value: v } : row))
                    );
                  }}
                />
              </div>
            ))}
          </div>
          <Button className="w-full" variant="sage" onClick={handleConfirmApply}>
            {tr.voice.applyDraft}
          </Button>
        </div>
      )}
    </Modal>
  );
}
