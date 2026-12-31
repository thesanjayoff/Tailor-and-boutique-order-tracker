/**
 * Voice entry parser & provider adapters (Bhashini, Sarvam AI, Offline Web Speech fallback).
 * Always returns a draft list for explicit user confirmation — never overwrites profiles silently.
 */
import type { Locale, MeasurementFieldDef } from '../types/domain';
import { normalizeSearchKey } from './tamil';

export type VoiceProviderId = 'offline' | 'bhashini' | 'sarvam';

export interface ParsedMeasurementDraft {
  fieldId: string;
  labelEn: string;
  labelTa: string;
  value: number;
  rawMatch: string;
  confidence: 'high' | 'medium';
}

export interface VoiceTranscriptResult {
  provider: VoiceProviderId;
  transcript: string;
  locale: Locale;
  isFallback?: boolean;
  warning?: string;
}

const TAMIL_WORD_NUMBERS: Record<string, string> = {
  'அரை': '.5',
  'கால்': '.25',
  'முக்கால்': '.75',
  'arai': '.5',
  'kaal': '.25',
  'mukaal': '.75',
  'half': '.5',
};

function normalizeSpokenNumbers(text: string): string {
  let out = text.normalize('NFC').toLowerCase();
  for (const [word, decimal] of Object.entries(TAMIL_WORD_NUMBERS)) {
    out = out.replace(new RegExp(`(\\d+)\\s*${word}`, 'gi'), `$1${decimal}`);
  }
  out = out.replace(/(\d+)\s+(?:point|புள்ளி)\s+(\d+)/gi, '$1.$2');
  return out;
}

/**
 * Parse phrases like:
 *  - "chest 36, waist 30, length 14.5"
 *  - "மார்பு 36, இடுப்பு 30, நீளம் 14.5"
 *  - "blouse 34 28" (when keyed) or "shoulder 14 sleeve 6"
 */
export function parseMeasurementSpeech(
  transcript: string,
  fields: MeasurementFieldDef[]
): ParsedMeasurementDraft[] {
  const cleaned = normalizeSpokenNumbers(transcript);
  const results: ParsedMeasurementDraft[] = [];
  const seen = new Set<string>();

  // Split by common spoken delimiters first
  const segments = cleaned.split(/[,;\n]|(?:\band\b)|(?:\bமற்றும்\b)/i).map((s) => s.trim()).filter(Boolean);

  for (const seg of segments) {
    const numMatch = seg.match(/(\d+(?:\.\d{1,2})?)/);
    if (!numMatch) continue;
    const value = Number(numMatch[1]);
    if (!Number.isFinite(value) || value <= 0 || value > 250) continue;

    const labelPart = seg.replace(numMatch[0], ' ').trim();
    const labelNorm = normalizeSearchKey(labelPart);

    let bestField: MeasurementFieldDef | undefined;
    let bestScore = 0;

    for (const f of fields) {
      const keywords = [f.labelEn, f.labelTa, f.id, ...f.aliases];
      for (const kw of keywords) {
        const kwLower = kw.normalize('NFC').toLowerCase();
        const kwNorm = normalizeSearchKey(kw);
        if (labelPart.includes(kwLower) || (kwNorm && labelNorm.includes(kwNorm))) {
          const score = kwLower.length + 2;
          if (score > bestScore) {
            bestScore = score;
            bestField = f;
          }
        }
      }
    }

    if (bestField && !seen.has(bestField.id)) {
      seen.add(bestField.id);
      results.push({
        fieldId: bestField.id,
        labelEn: bestField.labelEn,
        labelTa: bestField.labelTa,
        value,
        rawMatch: seg,
        confidence: bestScore >= 5 ? 'high' : 'medium',
      });
    }
  }

  return results;
}

export interface VoiceProviderAdapter {
  id: VoiceProviderId;
  displayName: string;
  supportsOffline: boolean;
  transcribe(params: {
    locale: Locale;
    apiKey?: string;
    endpoint?: string;
    audioBase64?: string;
    manualFallbackText?: string;
  }): Promise<VoiceTranscriptResult>;
}

export function validateVoiceEndpoint(urlStr: string, allowedHosts: string[]): string {
  let parsed: URL;
  try {
    parsed = new URL(urlStr);
  } catch {
    throw new Error('Invalid voice API endpoint URL');
  }
  if (parsed.protocol !== 'https:') {
    throw new Error('Voice API endpoint must use HTTPS');
  }
  const host = parsed.hostname.toLowerCase();
  const ok = allowedHosts.some((allowed) => host === allowed || host.endsWith(`.${allowed}`));
  if (!ok) {
    throw new Error(`Voice API host "${host}" is not in the allowlist`);
  }
  return parsed.toString();
}

export const VOICE_ADAPTERS: Record<VoiceProviderId, VoiceProviderAdapter> = {
  offline: {
    id: 'offline',
    displayName: 'Offline Browser Speech / Manual Text',
    supportsOffline: true,
    async transcribe({ locale, manualFallbackText }) {
      if (manualFallbackText) {
        return { provider: 'offline', transcript: manualFallbackText, locale };
      }
      return {
        provider: 'offline',
        transcript: '',
        locale,
        warning: 'Use microphone button when browser SpeechRecognition is available, or type/speak into the confirm box.',
      };
    },
  },
  bhashini: {
    id: 'bhashini',
    displayName: 'Bhashini ASR Adapter',
    supportsOffline: false,
    async transcribe({ locale, apiKey, endpoint, audioBase64, manualFallbackText }) {
      if (!apiKey || !endpoint || !audioBase64) {
        return {
          provider: 'bhashini',
          transcript: manualFallbackText ?? '',
          locale,
          isFallback: true,
          warning: 'Bhashini API key/endpoint not configured — fell back to offline mode.',
        };
      }
      const safeUrl = validateVoiceEndpoint(endpoint, ['dhruva-api.bhashini.gov.in', 'meity-auth.ulcacontrib.org']);
      const res = await fetch(safeUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: apiKey,
        },
        body: JSON.stringify({
          pipelineTasks: [
            {
              taskType: 'asr',
              config: {
                language: { sourceLanguage: locale === 'ta' ? 'ta' : 'en' },
                audioFormat: 'wav',
              },
            },
          ],
          inputData: { audio: [{ audioContent: audioBase64 }] },
        }),
      });
      if (!res.ok) {
        throw new Error(`Bhashini ASR error: ${res.status}`);
      }
      const data = await res.json();
      const transcript = data?.pipelineResponse?.[0]?.output?.[0]?.source ?? '';
      return { provider: 'bhashini', transcript, locale };
    },
  },
  sarvam: {
    id: 'sarvam',
    displayName: 'Sarvam AI ASR Adapter',
    supportsOffline: false,
    async transcribe({ locale, apiKey, endpoint, audioBase64, manualFallbackText }) {
      if (!apiKey || !audioBase64) {
        return {
          provider: 'sarvam',
          transcript: manualFallbackText ?? '',
          locale,
          isFallback: true,
          warning: 'Sarvam AI API key not configured — fell back to offline mode.',
        };
      }
      const safeUrl = validateVoiceEndpoint(
        endpoint || 'https://api.sarvam.ai/speech-to-text',
        ['api.sarvam.ai', 'sarvam.ai']
      );
      const res = await fetch(safeUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'api-subscription-key': apiKey,
        },
        body: JSON.stringify({
          language_code: locale === 'ta' ? 'ta-IN' : 'en-IN',
          audio_base64: audioBase64,
        }),
      });
      if (!res.ok) {
        throw new Error(`Sarvam AI ASR error: ${res.status}`);
      }
      const data = await res.json();
      return { provider: 'sarvam', transcript: data?.transcript ?? '', locale };
    },
  },
};
